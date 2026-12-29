# School results register and reports

## Current scope

The school administration page now has a collapsible menu: Overview, Members & invitations, Enrolment form, and Results & reports. The same screen is used on web and mobile, with a stacked menu on smaller screens.

This change has not been deployed remotely. Fresh Quiks Children, Quiks Teens and Quiks Advance web-hosting exports were generated on 2 September 2026, including the classroom/portal integration. See `hosting-test-guide.md` for testing instructions; the updated backend must also be deployed.

## Data flow and storage

- Student submissions remain in Classroom until the class teacher reviews the activity and explicitly selects **Submit results to school portal**. The teacher publication transaction copies only finalized results into the school-scoped register. Activities with written responses cannot be published while any submission still awaits teacher marking.
- The register lives in `schoolResults` in the existing persistent `CLASSROOM_STORE_PATH` database file, alongside `schoolReports`. This is a central server-side JSON store, not a newly provisioned managed SQL database. It inherits the existing single-server/persistent-disk capacity and backup limitations.
- Each result is keyed by submission ID and includes school, school membership, class, subject, activity type, variant, attempt, learner submission time, teacher publication time and original mark. Re-publishing an activity updates its existing result snapshots and adds newly completed attempts without creating duplicate rows.
- A student's personal-profile practice sessions or non-school classroom activity are not silently included. Select the school's labelled profile and use a school-linked class.
- Deleting an activity or class does not erase its captured school-result snapshots or saved reports. School record retention/deletion must be handled explicitly; deleting the source activity is not a data-erasure mechanism.
- Draft/approved reports contain frozen result snapshots, comments, optional reasoned adjustments, revision numbers, action history and email state. Adjustments change the report only, not the original classroom mark. Concurrent stale edits are rejected.

## Administrator workflow

1. Open School Control, manage the school, then select Results & reports.
2. Filter by student, class, subject, test/assignment, variant and optional dates. Choose latest attempts or every attempt. Apply filters to refresh. The register shows 50 result rows per page.
3. Choose a student and apply the filters, enter a report title (for example First Term 2026), and create a draft. Each report uses the latest submitted attempt for each included activity within those filters, regardless of the register's all-attempts view.
4. Review every included mark. Add comments and, where needed, a corrected percentage with a mandatory reason. Save changes. The average is an explicitly labelled **unweighted mean**, not a configured continuous-assessment/examination weighting, class ranking or official term grade. Reports are limited to 250 activities; narrow the date/class range when necessary.
5. Confirm review and approve. Editing an approved but unsent report returns it to draft. Sent/in-flight/uncertain-delivery reports are locked; corrections require a new report.
6. Export CSV for further school processing, or select Send report by email and confirm the displayed recipient. The recipient comes from that student's school enrolment, never an arbitrary address in a request. Current implementation sends one student's report to their enrolled email; guardian distribution, bulk dispatch and configurable term weighting are not implemented.

## Permissions and email

Every results endpoint verifies Firebase identity and school-administration access (including explicitly configured Quiks owners under the existing school-management policy). Teachers and students cannot use admin results endpoints. Class teachers still use Classroom. The school licence must be active with Reports enabled.

Email uses the existing backend `RESEND_API_KEY` and `QUIKS_SCHOOL_EMAIL_FROM`; no additional secret is embedded in the client. The sender domain must be configured in Resend. Review is followed by a separate recipient-confirmation step; exports do not send email.

Administrators set **Results & Reports → Student results setup** to **Any time** (the existing default) or **When released**. Students with an active membership open **Quiks School → My schools → View my results**. In **Any time** mode they see their own latest finalized marks submitted to the portal for each activity, including teacher-entered results, with subject and overall activity averages. These averages are not official weighted term grades. In **When released** mode, finalized marks in the portal stay hidden until an administrator chooses **Release result**, enters the period's start and end dates, and confirms. This releases a snapshot of finalized portal marks for active students in that period. Later uploads and corrections stay hidden in the portal until a further release. Students see only their own released marks and explicitly released report sheets; the server derives their identity from the signed-in account. Neither mode changes when students can view scored activities in Classroom.

Administrators can prepare and approve a report for the term, then choose **Release to student’s app** and confirm. Release does not require email and locks the issued report against editing. In **Any time** mode, reports emailed to the student are also visible once the provider accepts them; emailing is not an in-app release in **When released** mode. Drafts stay private. The student's **Print / Save report** opens the same saved report snapshot and print layout as the school’s report page, including the configured logo, orientation, marks, and additional sections.

The backend persists a send intent and idempotency key before calling the provider. Concurrent duplicate requests are rejected. A successful provider response means **accepted for sending**, not confirmed inbox delivery. A timeout/uncertain response or interrupted send stays locked: check the Resend dashboard and the report's ID/audit trail before deciding on any resend. No automated retry is performed for an uncertain outcome. Explicit provider failures or missing configuration leave the approved report available for retry after correction.

Reference: [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email).

## Deployment and limits

- Deploy the matching backend and frontend changes together when the remaining upgrade is ready. New register fields initialise automatically; **do not reset the classroom database to install this feature**. The previously authorised one-time test-data reset is a separate operation and would clear register data too if run for the first time.
- Keep `CLASSROOM_STORE_PATH` on the configured Render persistent disk. There is no off-site backup added by this feature. Include results and reports in the planned off-site backup and restore-drill work.
- Scores are still supplied by the classroom client. Basic mark/count/time validation is included, but server-side scoring, protected answer delivery and examination-session integrity remain outstanding before high-stakes CBT use. The UI warns administrators to review marks.
- Tests use synthetic local data and a mocked email provider. No real report email has been sent; live Firebase/Render/Resend integration and device/browser visual testing remain deployment checks.

## Verification

```text
node --test backend/classroom-auth.test.mjs backend/classroom-migration.test.mjs backend/school-results.test.mjs
node node_modules/typescript/bin/tsc --noEmit
```

Before release, test creation/submission with a school teacher and student, open the school register as its administrator, edit/approve/export a draft, and send only to a controlled test account. Repeat after refreshing/restarting. Check rejection as a student, teacher, suspended administrator and administrator of another school. Confirm the new menu fits both a narrow phone and desktop viewport.
