# M2.1b v63 recovery-hold decision recorded

The user explicitly approved the hold decision. [ADR-035](../docs/DECISIONS.md) now records that after an uncertain or incomplete database restore boundary, the attempt stays in a durable recovery hold and new issuance or execution is not resumed from restored local state. Restored snapshots, checkpoints and matching receipts cannot establish the latest spend; an independently current authority must confirm committed history before an authorized recovery reconciles the exact attempt.

The decision is grounded in the v49/v50 restore and storage reviews and the v62 stale-restore experiment, where a restored snapshot re-admitted a fenced owner and produced a second valid history at the same generation and revision. It authorizes no storage implementation, schema, API, auth mechanism or operator, and it does not change product code, migrations, dependencies or runtime behavior. M2.1b remains PARTIAL; browser acceptance remains 0/84 normal and 0/9 failure.

Append-only updates: `docs/DECISIONS.md` (+1,863 bytes, prefix hash unchanged `E20B0C3DD40614E9833862EF4F8BF1669E839C2C0AE5DAA41D04B9D2C982D5E4`), `docs/CURRENT_STATUS.md` (+744), `reports/latest-session.md` (+331). No existing content was rewritten.
