import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { testDatabaseUrl } from '../helpers/database.js';

const mode = process.argv[2];
if (
  !mode ||
  ![
    'hold',
    'issue',
    'replace',
    'pause-replace',
    'contend-replace',
    'lost-replace',
    'retry-replace',
    'stale',
    'lost',
    'retry',
    'recover',
    'reclaim',
    'release',
  ].includes(mode)
)
  process.exit(2);

const client = new pg.Client({
  connectionString: testDatabaseUrl(process.env),
  application_name: `authority-${mode}`,
  idle_in_transaction_session_timeout: 5000,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
});
try {
  await client.connect();
  if (mode === 'recover') {
    const [request, approval, attempt] = process.argv.slice(3);
    await client.query('BEGIN READ ONLY');
    const result = await client.query<{ status: number }>(
      `SELECT CASE
         WHEN approval IS DISTINCT FROM $2 OR attempt IS DISTINCT FROM $3 THEN 41
         WHEN owner_id='process-a' AND generation=1 AND revision=1 AND phase='issued' THEN 40
         WHEN owner_id='process-b' AND generation=2 AND revision=2 AND phase='hold' THEN 44
         ELSE 41 END AS status FROM authority_probe WHERE request_id=$1`,
      [request, approval, attempt],
    );
    await client.query('COMMIT');
    // Report only the recorded status. No recovery path returns an issuance success.
    process.exitCode = result.rows[0]?.status ?? 42;
  } else if (mode === 'reclaim' || mode === 'release') {
    // The restarted controller still has its original ownership and revision.
    const result = await client.query(
      `UPDATE authority_probe SET owner_id='process-a', phase=$1, revision=revision+1
       WHERE approval='process-approval' AND attempt='issue' AND request_id='issue-request'
       AND owner_id='process-a' AND generation=1 AND revision=1 AND phase='hold'`,
      [mode === 'reclaim' ? 'issued' : 'released'],
    );
    if (result.rowCount !== 0) throw new Error('Stale operation changed held attempt');
    process.exitCode = 45;
  } else {
    await client.query('BEGIN');
    const attempt = mode === 'hold' ? 'hold' : 'issue';
    const result = ['issue', 'hold', 'lost', 'retry'].includes(mode)
      ? await client.query(
          `INSERT INTO authority_probe (approval, attempt, request_id, owner_id, generation, revision)
             VALUES ('process-approval', $1, $2, 'process-a', 1, 1) ON CONFLICT DO NOTHING`,
          [attempt, `${attempt}-request`],
        )
      : await client.query(
          `UPDATE authority_probe SET owner_id=$1, generation=generation+1, revision=revision+1, phase='hold'
             WHERE approval='process-approval' AND attempt='issue' AND request_id='issue-request'
             AND owner_id='process-a' AND generation=1 AND revision=1 AND phase='issued'`,
          [mode === 'stale' ? 'stale-owner' : 'process-b'],
        );
    const retry = mode === 'retry' || mode === 'retry-replace';
    if (result.rowCount !== (mode === 'stale' || retry ? 0 : 1))
      throw new Error('Unexpected row count');
    // Signal the observer only after the replacement affected exactly one row.
    if (mode === 'pause-replace' || mode === 'contend-replace')
      await client.query("SET LOCAL application_name = 'authority-replaced-uncommitted'");
    if (mode === 'hold' || mode === 'pause-replace') {
      await delay(4500);
      throw new Error('Interruption timed out');
    }
    if (mode === 'contend-replace') {
      // Hold the row lock until the observer releases this replacement.
      await delay(4500);
      await client.query('COMMIT');
      throw new Error('Contender exceeded the expected window');
    }
    const loseAcknowledgement = mode === 'lost' || mode === 'lost-replace';
    if (loseAcknowledgement) client.connection.stream.pause();
    await client.query('COMMIT');
    if (loseAcknowledgement) throw new Error('Unexpected commit acknowledgement');
    if (retry) process.exitCode = 43;
  }
} finally {
  await client.end();
}
