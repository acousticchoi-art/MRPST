# Phase 8-2 journal safety review — 2026-12-01

Read-only production audit: 425 posted entries, 850 lines; every entry has two lines (one asset, one income/expense). Finance audit log currently contains zero rows. Do not infer missing records were deleted or invent historical audit events.

## Verified source findings
- FinanceModule uses mrpst_update_journal_draft both for quick cashbook edits and formal draft edits. The RPC unconditionally sets status=posted and rewrites lines, even for previously submitted/approved/posted entries; no existing/new period closed check or donation/scholarship linkage check. Formal edit-and-submit can fail because submit accepts draft/rejected only.
- mrpst_delete_journal_draft checks donation/scholarship references but has no status or closed-period guard; quick cashbook offers deletion of posted entries.
- mrpst_save_simple_cashbook_entry creates and posts atomically, same actor for all stages. It checks active accounts, balanced two lines and closed period but no asset/income/expense pairing, registered-period existence or idempotency key. This is existing intentional simplified workflow, not necessarily unauthorized accounting.
- mrpst_create_journal and mrpst_post_journal reject closed periods, but not dates outside all periods. Historical 2025-12-17 entry outside registered periods must remain unchanged pending reconciliation.
- RLS blocks ordinary direct edits of posted entries, but SECURITY DEFINER RPCs have broader behavior. No noninternal triggers on journal_entries/journal_lines were found. Direct draft writes also need lifecycle/period invariant review.

## Design to review, not deploy
1. Keep current quick-entry screen and direct posting for simple cashbook transactions, subject to school approval of authority model. Use separate RPC for quick edits and explicit correction/reversal for posted entries, rather than changing the shared draft RPC alone.
2. Formal draft update/delete must require draft/rejected state, preserve status, validate both old/new fiscal periods and linked records, validate rounded amounts and account eligibility, lock entry, and write audit atomically.
3. Quick posted corrections should preserve originals and record reversal/replacement links; avoid destructive removal. Legacy data has no reliable quick-origin marker, so do not auto-classify all old entries as editable quick records.
4. Add durable request UUID and transactional deduplication with canonical payload comparison for create; after a lost response reconcile by request ID instead of blind retry.
5. Verify registered-period policy against historical opening transaction, and coordinate period-close locking with mutation paths. Do not create fiscal periods or alter old entries without school confirmation.
6. Test all RPCs, direct API policies, concurrent edits/close, cashbook/report calculations including reversals, draft submit and retries on isolated database. Decide UI behavior before deployment; preserve current production workflow until tested and approved.

No production writes, policy changes or deployment in 8-2.
