# Phase 8-7 integration audit and release gates — 2026-12-01

Status: investigation complete; implementation and isolated integration tests pending. Review branch is documentation-only. Production remains main 7a5b71c046cce6e80c0de7d764a8cc309ec71c16; deployment dpl_AsZvBnXWWWpujzNhXA5XQRfwvjuA READY; no error/fatal runtime logs in queried 30-minute window.

Read-only baseline: journal_entries 425 (all posted), journal_lines 850, debit=credit=330587691.00 MMK, invalid entries 0, accounts 43, funds 3, budgets/contributions/awards/audit 0. Counts and totals match phase 8-1; no earlier finance digest was recorded for exact row comparison. New baseline MD5 ordered JSON by id: entries 96f3f59d6e22e8967713215e55efdcf5; lines 6e4702feb92265674a2b6cffb0949262. Student/enrollment/grade digests unchanged against earlier baseline.

## Release gates
1. Fix journal lifecycle and linked contribution/disbursement protection, preserve simplified cashbook workflow with approved correction policy. Do not introduce destructive edits to posted journals.
2. Enforce scholarship commitments through all transitions, atomic status reconciliation, canonical numeric amounts and durable idempotency. Verify concurrency and failure recovery.
3. Enforce period and audit policy, align finance read-only controls with server permissions, preserve approved current role assignments. No arbitrary role changes or fiscal periods.
4. Fix report scope, pagination, stale results, inactive account metadata and reversal handling; reconcile results against raw journal lines.
5. Only expand department/project budgets after school confirms actual allocation policy. Do not invent historical classifications.
6. Require isolated database, synthetic mutation tests, backup/restore proof, role matrix, live preview login/report tests, slow mobile connection checks and explicit approval before production. No isolated environment currently verified. No write tests or live finance changes performed during phase 8.

Related findings: phase8-journal-safety-review.md, phase8-budget-scope-review.md, phase8-donation-scholarship-review.md, phase8-financial-report-review.md, phase8-finance-access-review.md. Phase 7 preview remains separate and unmerged.
