# MRPST Website Administrator Operations Manual

- Source reference date: 1 December 2026
- Production version at the time of writing the Korean source: main / 7a5b71c
- Official website: https://mrpst-school.vercel.app
- Intended readers: School Super Administrators, Administrators and staff responsible for individual areas of work
- Status: Draft based on source code and read-only checks of production data. Hands-on verification of the login interface, printing, recovery and mobile network access is still required.

> **Release update (separate from the original manual):** The subsequent Phase 10 production release (730018b) deployed grade-management interface/API permission checks, student portal error messages, certificate watermark and printing conditions, and grade report/CSV safeguards. The references in sections 3 and 8 below to changes not yet deployed describe the original manual's review date. The remaining database security proposals, student account provisioning improvements and finance designs were not deployed in that release. Full database recovery testing remains outstanding.

## 1. Login and daily operations

1. Select a language on the website and go to the administrator login page. Use your individual account.
2. After signing in, check which work modules you are authorized to access. Do not use another person's account.
3. Before entering data, verify the academic year, semester, student, fund and transaction date, as applicable.
4. Press Save once and confirm that the operation has completed. If the connection is interrupted, reload the records and check whether the change was saved before entering it again.
5. Sign out when you finish working. Do not leave passwords or backup files on shared computers.

## 2. Module guide and verification

| Module | Routine tasks | Checks and precautions |
|---|---|---|
| Student Management | Student information, academic status, certificates and status history | Cross-check the student number, name, program and year of study. Confirm the reason for any status change. Do not simply change the status to Graduated without verifying the approval records. |
| Academic Management | Semesters, courses, timetables, enrollments and grades | Select the correct semester and course. Do not treat an unentered score as zero. Review the records after saving. Defer bulk student promotion until completion records and the approval process have been verified. |
| Financial Management | Monthly ledger, annual budgets, donations, scholarships and reports | Match transaction evidence, dates, accounts, funds and amounts. Because of known limitations, avoid modifying or deleting posted journal entries until a separate approval, backup and correction procedure is established. |
| Facilities | Buildings, equipment, vehicles and repairs | Verify asset identification, actual condition and record dates. |
| Library | Books, members, loans and returns | Verify the actual book, member and return date. Activate student account integration only after verification. |
| Meetings | Minutes, participants, follow-up tasks and materials | Check access permissions and personal information. |
| Accounts & Permissions | Account creation, roles, module permissions and activation | Distinguish Super Administrator-only functions from ordinary Administrator functions. Grant the minimum necessary permissions. |
| Website Management | Editing public content | Verify the content in each language and publication status. Do not publish sensitive personal or financial information. |

## 3. Certificates and academic records

Find the relevant student in Student Management and open the required certificate page. Before printing, verify the student's name, number, program, date, certificate type and academic status.

A graduation certificate requires an approved graduation record. At the time of the review, 38 of 185 graduates lacked detailed graduation records, and no graduation numbers had been registered. Do not create records without supporting original evidence. Do not arbitrarily adjust missing scores on transcripts. Issue certificates only after checking actual printing, PDF layout, the official school name and the school seal.

At the time of the original review, the watermark and report improvements existed only in the Phase 7 review branch and were not to be described as production features. See the release update at the beginning of this manual.

## 4. Accounts and permissions

- Maintain two independent Super Administrators. Do not use shared accounts.
- Create staff accounts after confirming actual responsibilities. Deliver strong, unique passwords securely (12 or more characters recommended).
- Review access permissions each semester. Deactivate departing staff accounts after handover. Whether deactivation immediately revokes all existing authentication sessions requires separate verification.
- Before issuing a student account, verify the student's identity, correct student number, confirmed email address and eligibility for account linking. At the time of the review, no student portal accounts were linked, and none of the 47 active students had a registered email address. Defer bulk account creation.
- Do not leave authentication keys, passwords or backup files in public documents or messages.

## 5. Backup and recovery

A Super Administrator downloads the business-data JSON file from the Data Backup tab under Accounts & Permissions. Confirm that processing and verification have completed. Store the file in encrypted storage with restricted access. Back up after work on days with substantial changes, at least once a week, and always before bulk changes. Include the date in the filename.

The backup covers 44 business tables. It does not include a complete database, Auth accounts, passwords, database schema, settings, audit logs or storage files. SHA-256 verifies integrity; it does not encrypt data. The two-pass verification process is neither a transactional snapshot nor a digitally signed backup.

Recovery adds missing rows only in eight permitted tables (up to 1,000 rows per table, subject to request-size limits). It does not overwrite existing rows or provide full recovery of financial and enrollment records. Students with linked authentication accounts are excluded from this recovery process.

Before recovery, obtain a fresh backup, identify missing records, verify the procedure in an isolated test environment and obtain Super Administrator approval. Compare the results after recovery. A full recovery test has not been performed. Never delete or restore production data for testing purposes.

## 6. Incident response

| Situation | First action |
|---|---|
| Login fails | Check connectivity and email address. Read the error message instead of repeatedly attempting to sign in. |
| Pages load slowly | Wait for the response rather than repeatedly opening other modules. Compare Wi-Fi and mobile network access. |
| Connection is interrupted while saving | Reload the records and verify whether the operation was saved. Do not immediately enter the same information again. |
| Records are not visible | Check permissions, semester and date range. Do not interpret a failed query as zero records. |
| Backup fails | Do not use a partial file. Retry when fewer staff are entering data. |
| Incorrect journal entry or grade | Check original evidence and the scope of impact, obtain a fresh backup and seek administrator approval before taking action. |
| Suspected personal data exposure | Stop sharing, notify the Super Administrator and review access permissions and sessions. |
| Deployment incident | Check the current Vercel deployment, recent changes, logs and database status. A deployment rollback and database recovery are separate operations. |

## 7. Maintenance schedule

| Frequency | Responsible person | Tasks |
|---|---|---|
| End of working day | Staff responsible for each area / Super Administrator | Verify saved records; back up on days with substantial changes. |
| Weekly | Super Administrator | Download and securely store backups; check errors. |
| Monthly | Administrator / finance officer | Reconcile ledgers, check missing or incorrect records and review backup storage. |
| Each semester | Academic officer / Super Administrator | Review semesters, enrollments, grades, academic status and account permissions. |
| Each fiscal year | Finance officer / Super Administrator | Reconcile the actual ledger with year-end accounts and review financial period closure. |
| Quarterly | Technical officer / Super Administrator | Practice recovery in an isolated environment once available; review security and performance. |
| Before and after deployments | Technical officer / Super Administrator | Back up data, verify Preview, functionality, permissions and Myanmar mobile network access, obtain approval and review logs. |

## 8. Changes and deployment

The GitHub main branch is the production version. Make changes in a separate review branch and approve production deployment after verifying Preview. Manage database and Edge Function changes separately from web code deployments. Apply changes according to dependencies, actual verification and recoverability, rather than deploying everything at once. Do not use production data for testing. Obtain prior approval for additional costs or server changes.

At the time of the original review, the following remained unapplied: Phase 4 security review, Phase 6 student portal improvements, Phase 7 certificate/grade report improvements, Phase 8 finance design (documentation only) and Phase 9 operations documentation. See the release update at the beginning of this manual for subsequent changes.

Preserve existing working functionality. Confirm school policy decisions before proceeding, including journal approval, posting and correction policies, student account creation and the official school name on certificates.

## 9. Incident and change record template

- Date and time (Myanmar local time):
- Module / task:
- Connection environment (device, Wi-Fi / mobile network):
- Symptoms and error message (exclude personal information):
- Scope of impact:
- Confirmation of whether the data was saved:
- Date of the last successful backup:
- Responsible person and approver:
- Actions taken:
- Verification after action:
- Outstanding issues:

This document is a draft operating procedure. The school must designate responsible personnel and finalize its operating policies. Preparing this document does not implement new features, automated backups, actual recovery or deployment.
