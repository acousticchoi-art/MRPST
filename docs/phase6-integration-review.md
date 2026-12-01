# Phase 6 integration review — 2026-12-01

Preview commit 95111763e5103a63210fb6e47f1733bbd00b9f93: Vercel READY, 5.4s compile, backup regression output passed. Production remains 7a5b71c046cce6e80c0de7d764a8cc309ec71c16.

Executed the reviewed Edge Function's conditional link/library/cleanup block with a mocked Supabase client. Fourteen ordinary response cases behaved as expected: new member, concurrent losing link, link error, verified member, wrong member type, inactive member, wrong member number, unverified number collision, member lookup error, number lookup error, insert error, wrong insert identity, cleanup error reported, audit failure warning. No contact email overwrite or existing library member update was observed. A fifteenth transport-exception case reproduced a remaining linked account without cleanup. This is a release blocker, not a passed recovery test. Mock tests do not exercise Auth, RLS, triggers or network commit ambiguity.

Current-term timetable predicate replay: 599 -> 482 rows, 117 excluded, all 47 active students still have rows; 2,148 historical rows retained. Exceptional cross-department assignments need confirmation. No SQL applied.

Next: design service-role-only transactional student/profile/role/library linkage with explicit authenticated actor authorization, concurrency guard and idempotent reconciliation of ambiguous outcomes; preserve contact data and existing library membership. Auth creation/deletion is external to the transaction and needs a safe compensation/recovery process. Reconcile Phase 4 account lookup guards with service-role internal authorization. Do not deploy pending isolated database/auth integration tests and explicit release approval. No real account created, linked or disabled during this review.
