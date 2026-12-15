export const runId = '0af24d4f-aa30-4657-bfc1-134a9784efbf';
const encoder = new TextEncoder();
const controls = new Set(['request.json', 'completed.json']);

// Only the native session can grant this fixed, already reserved control lease.
// No network, CSP change, hidden picker or personal-profile access is involved.
export class BrowserEvidenceLease {
  constructor(directory, nativeAllocation, stop) {
    if (nativeAllocation?.runId !== runId || nativeAllocation?.version !== 3 ||
        nativeAllocation?.controlBytes !== 2048 || nativeAllocation?.transientBytes !== 2048 ||
        nativeAllocation?.totalMaximum !== 3054596 || typeof stop !== 'function') {
      throw new Error('native-output-reservation-required');
    }
    this.directory = directory;
    this.stop = stop;
    this.stopped = false;
    this.writing = false;
    this.exports = new Set();
  }
  fail(reason) {
    this.stopped = true;
    this.stop(reason);
    throw new Error(reason);
  }
  async signalFailure() {
    // Uses the same pre-reserved control slot and temporary-byte limit; never
    // exports test results or claims success after a writer failure.
    return this.commitControl('completed.json', encoder.encode(JSON.stringify({
      version: 1, runId, sequence: 2147483647, kind: 'operation',
      caseId: 'bridge-handshake', status: 'fail',
    })));
  }
  async writeControl(name, value) {
    if (this.stopped || this.writing || !controls.has(name)) this.fail('control-write-refused');
    const bytes = encoder.encode(JSON.stringify(value));
    if (bytes.length > 2048) this.fail('control-record-size');
    return this.commitControl(name, bytes);
  }
  async commitControl(name, bytes) {
    if (!controls.has(name) || bytes.length > 2048 || this.writing) throw new Error('control-commit-refused');
    this.writing = true;
    let lock, writer;
    try {
      // All controllers use this same exclusive zero-byte lock. The data writer
      // has at most one 2 KiB temporary replacement across cooperating clients.
      const handle = await this.directory.getFileHandle('output-write-lock');
      lock = await handle.createWritable({ mode: 'exclusive' });
      writer = await (await this.directory.getFileHandle(name)).createWritable({ mode: 'exclusive' });
      await writer.write(bytes);
      await writer.close();
      writer = undefined;
      await lock.close();
      lock = undefined;
    } catch (error) {
      const wasStopped = this.stopped;
      this.stopped = true;
      if (!wasStopped) this.stop('control-write-failed');
      // Aborting a temporary writer is not deleting retained evidence. Never
      // commit partial replacement data or replace a retained failure record.
      const failures = [error];
      if (writer) { try { await writer.abort(); } catch (failure) { failures.push(failure); } }
      if (lock) { try { await lock.abort(); } catch (failure) { failures.push(failure); } }
      throw new AggregateError(failures, 'control-write-failed');
    } finally {
      this.writing = false;
    }
  }
  exportText(kind, value) {
    if (this.stopped || !['ordinary', 'mv3-normal', 'mv3-no-rng', 'mv3-no-wasm'].includes(kind) || this.exports.has(kind))
      this.fail('public-export-refused');
    const text = JSON.stringify(value);
    if (encoder.encode(text).length > 262144) this.fail('public-result-size');
    this.exports.add(kind);
    // This is a bounded display, not a file write. The operator must import the
    // exact text through the native session's public-result slot, never Save As.
    return text;
  }
}
