# Phase 9-7 production release plan — 2026-12-01

Planning only; no production deployment authorized or performed. Baseline main 7a5b71c046cce6e80c0de7d764a8cc309ec71c16, last verified production READY. Five review branches compared in 9-6: 26 commits, 24 distinct changed files, no overlapping paths at that time. This is not a successful merge/build test.

## Release A: web-only candidate
Create a separate integration branch from current main after rechecking production SHA. Select phase4 grade UI/API permission alignment only (not draft SQL), phase6 student page error handling only (not Edge function or SQL), phase7 certificate and report changes after verifying official school name and historical report semantics. The academic view RPC exists and authenticated has execute; verify representative JWT behavior and RLS alignment. Review stale report states and actual print layout. Build and deploy preview only. Preview may share production database: read-only tests unless isolated test data/environment is explicitly approved. Check Korean/English/Myanmar, role matrix, login, student/academic/finance screens, CSV and certificate output, backup download, actual Myanmar Wi-Fi/mobile performance. Compare against baseline. Obtain explicit approval before promoting. Keep prior deployment available; web rollback does not revert database changes.

## Release B: security and account changes
Review phase4 lookup service-role compatibility, inactive-account policies, grade RLS, last-super concurrency. Phase6 provisioning needs durable operation reservation, atomic finalization, Edge integration, rejection/retry tests; timetable filtering requires school confirmation of cross-group exceptions. Do not run draft SQL or deploy Edge function until isolated tests and approved migration/rollback plans exist. No additional paid environment without approval.

## Release C: finance
Phase8 contains design documents only. Prioritize journal lifecycle, linked donation/scholarship protection, cap enforcement, idempotency, audit and period checks. Confirm correction policy with school. Implement and test separately, then report fixes and optional budget scope. No invented historical records or allocations.

## Gates for any release
Fresh verified backup and separate recovery plan; compare current counts/digests (historical baseline students 435, enrollments 17162, grades 16483, journals 425, lines 850; legitimate new records must not be treated as errors). Confirm actual backup scope: 44 business tables, limited insert-only restore for 8, not complete DB/Auth recovery. No destructive live testing. Require isolated mutation/restore tests for DB changes, actual browser and mobile checks, explicit school approval, post-release smoke checks and logs. Record deployment SHA and migration versions. Stop on errors, reconcile writes before retry. Existing review branches remain unmerged. Phase9 manual is a Korean draft, translation and practical training pending.

Phase 9 planning complete, not implementation complete. No automated backup, full recovery proof, integrated preview or production rollout claimed.
