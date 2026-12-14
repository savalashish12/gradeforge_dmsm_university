# GradeForge Campus Suite: corrections and module prompts

Your agent made the right call not applying my plan blindly. Your real schema wins. These prompts are written against **your actual state** (Postgres, `is_active`, `calculate_grade`, `Demo@12345`) and tell the agent to read before it writes.

## 1. What I'd correct from your agent's report

1. **Login role tabs caused the "keeps coming back" bug.** Picking the wrong tab returns 403. Remove the tabs. One login form should work for everyone, and the backend returns the role so the app can redirect.
2. **Pending and deactivated are the same state** (`is_active=false`), so the admin can't tell them apart. Add an `approval_status` column (pending, approved, rejected) and keep `is_active` for deactivation.
3. **The agent contradicts itself on the DB cleanup.** One message says 55 users were removed, another says nothing was deleted. Verify with a count query (it's in P0).
4. **The DB password was pasted into chat.** Change it, and never share `.env` lines.
5. **Two alembic heads exist.** Merge them so `upgrade head` works normally.
6. **`InstituteManagement.tsx` was rebuilt "simpler than the older UI".** That is a regression risk. Compare with git history and restore any lost tabs.
7. **The frontend API base is hardcoded** to `127.0.0.1:8000`, and CORS only works on `localhost:5173`. Move both to env vars.
8. **`Course.wing` is nullable.** Make it NOT NULL after verifying there are no nulls.
9. **Junior cutoffs (75/60/50/35):** the cutoffs are your university's policy. Keep what's built and move them into one config constant so a change is a one-line edit.
10. **Seed has only one HOD (CS).** Junior College and Commerce have none, so the approval chains in the new modules would break. P0 adds `hod.jc` and `hod.com`.
11. **Tests and lint were never run** after the grading changes. P0 runs them.

**New role:** add `tp_officer` (created by admin or seed only, never self-registered) for the Training and Placement cell.

## 2. Run order

**P0 Stabilize → P1 Marks → P2 Attendance + QR → P3 Reports and verification → P4 Alerts → P5 T&P → P6 Services portal → P7 Helpdesk → P8 Frontend completion → P9 Release hardening**

Paste the **Shared rules** block first, then one module prompt per session. Don't start the next module until the report block shows green.

## 3. Shared rules (paste at the top of every prompt)

```
CONTEXT
GradeForge at F:\GradeForge (Windows PowerShell, F: only). FastAPI + SQLAlchemy + Alembic on
Postgres; React 18 + TypeScript + Vite + Tailwind. Single university: Dakshin Maharashtra
Shikshan Mandal University. Roles: student, instructor, hod, admin (tp_officer is added in P5).
Wings: junior (annual), ug and pg (semester). Demo password for seeded users: Demo@12345.

RULES
1. Inspect first. Read the real models, routers, services and pages. Use existing names.
   Never rename tables, columns or fields. Never reset or drop the database.
2. Additive Alembic migrations only (autogenerate; server_default on new NOT NULL columns).
   If more than one head exists, merge them first.
3. Keep every existing test green. Add tests for everything new. Run pytest, ruff and
   npm run build after the module. Fix failures. After 2 failed attempts on one problem, stop.
4. Match the existing code style. Write natural, human-style code: clear names, small
   functions, comments only where the reason is not obvious. No filler, no banners.
5. Every query is scoped by institution_id. Every route has a role check. Lists are paginated.
6. Frontend: follow the navigation pattern already used in App.tsx and DashShell. Every data
   screen has skeleton, empty and error states and works on mobile.
7. No secrets in code or logs. .env is never committed. New env vars go in .env.example.
8. Install only inside F:\GradeForge (venv, npm cache in F:\GradeForge\.cache).
9. Record each non-obvious choice as one line in DECISIONS.md.
10. When done print:
    === REPORT BLOCK ===  Done / Files changed / Migrations / Tests (counts) / Open items
    On a blocker print:
    === ERROR BLOCK ===   Step / Exact command / Full traceback / What you tried
```

---

## P0: Stabilize and fix (do this first)

```
MODULE P0: Stabilize the current build. No new features.

1. Login: remove the role tabs from the login UI. One form (email + password). The backend
   returns the user's role and the app redirects to the right dashboard. Keep the optional
   `role` parameter accepted but ignored, so old clients don't break. Error messages must be
   specific: 401 "Bad email or password", 403 "Your account is awaiting admin approval",
   403 "Your account has been deactivated", 403 "Your registration was rejected".
2. Approval state: add users.approval_status (pending | approved | rejected,
   server_default 'approved'). Existing rows become 'approved'. New teacher/HOD registrations
   are 'pending' (and is_active stays true; login blocks on approval_status instead).
   Admin Approvals list = approval_status 'pending'. Deactivation still uses is_active.
   Update the register, login and admin approve/reject code and UI to match.
3. Alembic: run `alembic heads`. If more than one, create a merge revision so a single
   `alembic upgrade head` works. Verify on a fresh Postgres database.
4. Course.wing: confirm no NULLs, backfill any with 'ug', then make it NOT NULL with
   server_default 'ug'.
5. Junior grade cutoffs (75/60/50/35): move into one named constant/config in
   marks_engine.py. Keep the current values. Class names: Distinction, First Class,
   Second Class, Pass, Fail.
6. Config: repair the invalid lines 12 and 13 of the local .env (quote values, no spaces
   around '=', comments start with #). Do not print or commit its contents. Make CORS origins
   an env list that includes http://localhost:5173 and http://127.0.0.1:5173. Replace the
   hardcoded API base in frontend/src/lib/api.ts with VITE_API_URL (default
   http://localhost:8000) and document it in .env.example.
7. Seed: add HODs hod.jc@dmsm.edu (Junior College) and hod.com@dmsm.edu (Commerce) to the
   seed script, idempotently, and assign each HOD's department_id. (Skip any department that
   does not exist in the current data and report it.)
8. DB hygiene (the user explicitly approves this): first back up with
   pg_dump to F:\GradeForge\backups\. Then count users whose email does not end in @dmsm.edu
   and courses that are not one of the 3 DMSM programmes. If any remain, delete them with an
   FK-aware, single-transaction script that rolls back on error, and print the exact row
   counts deleted per table. Keep every @dmsm.edu user and all DMSM courses, subjects and terms.
9. InstituteManagement.tsx: compare with the previous version (git history if present) and
   restore any tab or capability that was lost (target: Programmes, Academic Years, Terms,
   Divisions, Subjects, Teacher Assignments, Student Enrollments, with wing awareness).
10. Run pytest, ruff, npm run build and fix everything. Then run a scripted API smoke test:
    login for each role, attendance create/start/mark, marks summary, upload auto-evaluation,
    notifications.

TESTS: login with correct creds for each role (no role param) returns 200 + role; pending,
rejected and deactivated each return the right 403; approval flow; wing NOT NULL; junior
boundary grades at 34, 35, 49, 50, 59, 60, 74, 75.
DONE WHEN: all tests/lint/build green, single alembic head, student login works from the
browser at http://localhost:5173 after restarting the Vite dev server.
```

---

## P1: Marks, weighted grades, CGPA and result publishing

```
MODULE P1: Weighted grades, CGPA, backlogs, result publish gate.
Build on the existing marks_engine.py (calculate_grade(pct, wing)) and marks API. Inspect first.

UPDATE
- Component setup: enforce that a subject's component weights sum to exactly 100 before marks
  can be published (warn while editing, block at publish).
- Add a publish gate. New table result_publications (institution_id, subject_id, division_id,
  published_by, published_at; unique on subject+division). Students only see marks of
  published subjects. Teachers and HODs see everything. Editing marks after publish requires a
  reason and is written to the existing mark changelog.
- Per-term result: SGPA for ug/pg (credit weighted), overall % + class for junior (already
  wing-aware; reuse it).
- CGPA across all published terms of a programme (ug/pg): credit-weighted. Junior has no CGPA.
- Backlogs: a subject whose published percentage is below the wing's pass mark (35 junior,
  40 ug/pg) counts as a backlog. Expose backlog count and the subject list.

CREATE
- GET /marks/mine/transcript -> {wing, terms:[{term_label, sgpa|overall_pct, result,
  subjects:[{name, credits, pct, grade, points}]}], cgpa|null, backlogs:[...]}.
- GET /marks/class/{division_id}/result-analysis (staff): pass %, topper list, subject-wise
  failure counts, average %.
- Frontend: Gradebook shows the weight total (red until 100), a Publish button per subject
  with a confirm modal, a "published" badge, and the grading scheme label (Junior class vs
  UG/PG grade points) everywhere marks appear. MarksView shows the transcript with CGPA and
  backlog badge. HOD gets a Result Analysis page.

TESTS: weights != 100 blocks publish; student cannot see unpublished subjects; SGPA credit
weighting; CGPA over two terms; backlog detection at the pass mark; edit after publish needs
a reason and writes the changelog; cross-institution access returns 404.
DONE WHEN: all tests green, seeded data still renders, and one seeded student shows a backlog.
```

---

## P2: Attendance upgrade with QR (Campus ERP)

```
MODULE P2: QR attendance alongside the existing daily-key attendance. Keep the key flow working.

SCHEMA (additive)
- attendance_records.method (key | qr | manual, default 'key'), attendance_records.device_hash
  (nullable).
- attendance_sessions.mode (key | qr | both, default 'both').

BACKEND
- GET /attendance/sessions/{id}/qr (teacher who owns the active session): returns a signed
  rotating token and expires_in. Token = session id + time window (20 s) signed with HMAC-SHA256
  using a server secret from env (ATTENDANCE_QR_SECRET). Accept the current and the previous
  window to allow clock skew.
- POST /attendance/mark-qr {token, device_hash?}: same checks as the key flow (authenticated,
  session active and not expired, valid signature and window, enrolled in the division, no
  duplicate). Stores method='qr'. Rate limit it.
- POST /attendance/sessions/{id}/manual (teacher only) {user_id, reason}: marks present with
  method='manual', requires a reason, writes an audit row.
- GET /attendance/sessions/{id}/suspicious: flags several students marked from the same
  device_hash within one session.
- GET /attendance/subject/{id}/export.csv (teacher/HOD): date, roll no, name, entry, exit.

FRONTEND
- AttendanceManager live card: show the QR (qrcode.react) refreshed every 15 s beside the key,
  with a Fullscreen projector view, a mode selector (key / QR / both), the live marked list
  with the method icon, and a Manual mark action with a reason modal.
- Student Attendance page: a "Scan QR" button using html5-qrcode with camera-permission
  handling and a visible manual key fallback. Clear errors: expired, wrong class, already
  marked, camera denied.
- Install the two npm packages inside the project only.

TESTS: valid QR marks present; expired window, tampered token, other-division student and
duplicate are each rejected; previous window accepted; manual mark needs a reason and is
audited; suspicious device grouping; the existing key flow tests still pass.
DONE WHEN: a teacher shows the QR, a student marks via QR and via key in the same session
without breaking either, and the CSV export opens correctly.
```

---

## P3: Reports (progress report PDF) and document verification

```
MODULE P3: Progress report PDF plus the shared issued-document and verification infrastructure
(P6 reuses it).

SCHEMA
- issued_documents: id, institution_id, code (unique, 10-12 char random, URL safe),
  doc_type (progress_report | bonafide | noc | ...), student_id, issued_by, issued_at,
  valid_until (nullable), revoked_at (nullable), meta jsonb (term, wing, etc.).

BACKEND
- Add reportlab and qrcode[pil] to requirements.txt (install in the venv on F:).
- app/services/pdf_service.py: a small helper that draws the DMSM letterhead (university name,
  address line, date), a title, content blocks, a footer with the verification code, and a QR
  code that encodes {PUBLIC_BASE_URL}/verify/{code}. PUBLIC_BASE_URL comes from env.
- GET /reports/student/{id}/progress.pdf?term_id= : sections: student details (name, PRN,
  programme, division, roll no); marks table per subject with components, percentage and grade;
  SGPA and CGPA for ug/pg or overall % and class for junior; attendance per subject with the
  75% flag; composite score and flags; AI evaluation summary (assignments evaluated, average
  score); a note "Not an official marksheet". Only published marks are included. Each download
  creates an issued_documents row.
- Authorization: the student for themselves; teachers for students in their divisions; HOD for
  their department; admin for all.
- GET /public/verify/{code} (no auth, rate limited): returns valid / revoked / not found with
  doc type, issue date, programme and a masked name (first name + initial). No marks.
- Admin: POST /issued-documents/{code}/revoke.

FRONTEND
- Download progress report button on student Performance and Marks, and on HOD flagged and
  student views.
- Public page /verify/:code showing a clear valid (green) or invalid/revoked (red) state.

TESTS: PDF bytes start with %PDF and are non-empty; the authorization matrix; the unpublished
marks are excluded; the verify endpoint's three outcomes and its masked output; the revoked
code shows revoked; the code is unique.
DONE WHEN: a student downloads a PDF whose QR opens the verify page and shows valid.
```

---

## P4: Alerts engine (low-attendance email, Campus ERP)

```
MODULE P4: Early-warning alerts in-app and by email.

SCHEMA
- alert_log: id, institution_id, student_id, alert_type (low_attendance | low_marks |
  low_composite | missing_submissions), period_key (e.g. 2026-W50), channel (inapp | email),
  status (sent | skipped | failed | dry_run), detail jsonb, created_at.
  Unique on (student_id, alert_type, period_key, channel).
- users.guardian_email (nullable), editable by the student's HOD or admin only.

BACKEND
- Rules (thresholds from env with the current defaults): attendance < 75%, marks < 40% in any
  subject, composite < 50%, assignment submission rate < 50%.
- app/services/alerts.py: evaluate_all(now) is a pure function that returns the alerts due,
  using the existing performance and attendance code. A sender layer handles in-app
  notifications (always) and email (SMTP from env, only if notification_prefs.email_enabled).
- Recipients: the student; the subject teachers (one weekly digest per teacher, not one email
  per student); the HOD (weekly department digest); the guardian when guardian_email is set
  and the student is in the junior wing.
- Scheduler: APScheduler started in the FastAPI lifespan. Daily run at 08:00 Asia/Kolkata.
  Env: ALERTS_ENABLED, ALERTS_DRY_RUN (default true), SMTP_HOST, SMTP_PORT, SMTP_USER,
  SMTP_PASSWORD, SMTP_FROM. In dry-run only write alert_log rows with status dry_run.
- The same alert is not repeated within 7 days.
- POST /alerts/run-now?dry_run= (admin) and GET /alerts/log (admin: all; HOD: own department).
- Plain-text and simple HTML email templates with the university name and a link to the
  student's dashboard.

FRONTEND
- Admin and HOD "Alerts" page: log table with filters (type, status, date) and a Run now
  button with a dry-run switch.
- Profile notification preferences keep working. Add the guardian email field to the HOD/admin
  student editor.

TESTS: evaluate_all with an injected clock; dedupe within 7 days; email not sent when the
preference is off; dry-run sends nothing; the SMTP sender is monkeypatched to assert one
digest per teacher; HOD only sees their department's log.
DONE WHEN: Run now in dry-run lists the weak seeded students, and a real run against a
test SMTP inbox delivers one email each.
```

---

## P5: T&P Cell (Training and Placement)

```
MODULE P5: Placement portal with an eligibility shortlister. Depends on P1 (CGPA, backlogs)
and P2 (attendance %).

ROLE
- Add role 'tp_officer' (admin-created or seeded only, never public register). Update auth,
  role guards, DashShell sidebar and seed tp@dmsm.edu (department null). Update the login
  redirect.

SCHEMA
- companies: name, website, sector, contact_name, contact_email, notes.
- placement_profiles: student_id (unique), resume_path, skills (text), linkedin_url,
  preferred_roles, status (not_registered | registered | placed | opted_out), registered_at.
- placement_drives: company_id, title, job_role, location, package_min_lpa, package_max_lpa,
  description, drive_date, apply_deadline, status (draft | open | closed | completed),
  criteria jsonb: {allowed_programme_ids[], allowed_wings[], min_cgpa, max_backlogs,
  min_attendance_pct, batch_year}.
- drive_applications: drive_id, student_id, status (applied | shortlisted | rejected |
  interviewed | selected | offer_accepted | withdrawn), remarks, updated_by, updated_at.
  Unique on (drive_id, student_id).
- placements: application_id, package_lpa, offer_date, joined (bool). Marks the student placed.

BACKEND
- Eligibility service: eligibility(student, drive) -> {eligible, reasons[]} using wing (junior
  students are never eligible), programme, CGPA, backlog count, attendance %, batch year.
  Reasons are human readable ("CGPA 6.2 is below the minimum 7.0").
- Officer: CRUD for companies and drives; GET /placement/drives/{id}/eligible (eligible and
  ineligible lists with reasons); bulk status update for applications; export the shortlist
  as CSV and XLSX (openpyxl); record placements.
- Student: complete the placement profile with a resume upload (PDF, 5 MB, same upload
  safety as submissions); GET /placement/drives (open drives with an "eligible / not eligible
  because..." flag); POST /placement/drives/{id}/apply, where the server re-checks eligibility
  and the deadline.
- Notify eligible students when a drive opens, and notify an applicant on every status change.
- GET /placement/stats: placed %, average and highest package, company-wise and
  programme-wise counts. Visible to tp_officer, admin and HOD (department scope).
- Seed: 4 companies, 5 drives with different criteria so the eligible and ineligible lists
  both show content, a few applications and one placement. Also give at least two UG/PG
  students enough data (final-term marks) for CGPA.

FRONTEND
- tp_officer dashboard (stats cards, upcoming drives, applications to review), Companies,
  Drives (create/edit with a criteria form), Drive detail (Eligible / Applied / Shortlisted
  tabs, bulk actions, export), Placements, Stats charts.
- Student: Placement Profile, Open Drives (eligibility badge with reasons), My Applications
  (a status timeline).

TESTS: each criterion alone makes a student ineligible with the right reason; junior students
are ineligible; apply is rejected after the deadline and when ineligible; unique application;
status change triggers a notification; export contains only the selected rows; a student
cannot see other students' applications; stats numbers match the seeded data.
DONE WHEN: the officer creates a drive, sees the correct eligible list, a student applies, the
officer shortlists, exports the XLSX, and records a placement that updates the stats.
```

---

## P6: Admin Services Portal (Bonafide, NOC, document verification)

```
MODULE P6: Certificate/request workflow with approvals, generated PDFs and document
verification. Reuses issued_documents and pdf_service from P3.

SCHEMA
- service_types: name, code, requires_hod (bool), sla_days, active, template_key.
  Seed: Bonafide Certificate, NOC, Character Certificate.
- service_requests: student_id, type_id, purpose, details jsonb, status (submitted | in_review
  | approved | rejected | issued | cancelled), current_stage (hod | admin | done), sla_due_at,
  issued_document_id (nullable), created_at.
- service_request_events: request_id, actor_id, action, remark, created_at (the timeline).
- student_documents: student_id, doc_type (id_proof | marksheet | caste | other), file_path,
  status (uploaded | verified | rejected), remark, verified_by, verified_at.

WORKFLOW
- Student submits. If the type requires_hod, stage 1 is the HOD of the student's department
  (fall back to admin when the department has no HOD). Stage 2 is the admin office, who give
  final approval. On final approval the PDF is generated automatically (letterhead, student
  details, purpose, validity date, a signature block, and QR + verify code) and stored as an
  issued document. The student can cancel before review begins.
- Rejection requires a remark. Every step writes a timeline event and notifies the student.
- SLA: sla_due_at = created_at + type.sla_days. Expose an overdue flag. Send an in-app
  reminder to the current approver when a request is 1 day from breach.

DOCUMENT VERIFICATION
- Student uploads documents (PDF or JPG/PNG, 5 MB, same safety checks). The HOD or admin marks
  each verified or rejected with a remark. A student's verified documents show as badges.
- The public /verify/{code} page (from P3) shows bonafide/NOC validity. Admin can revoke.

API
- POST/GET /services/requests, GET /services/requests/{id}, PATCH
  /services/requests/{id}/review {action: approve | reject, remark}, POST /services/requests/{id}/cancel,
  GET /services/requests/{id}/download (issued PDF), GET /services/queue (approver inbox),
  student documents CRUD plus PATCH /documents/{id}/verify, and GET /services/types.

FRONTEND
- Student: Services home (type cards), New request form, My Requests table with a status
  stepper and timeline, Download button, My Documents with verification badges.
- HOD/Admin: Approvals inbox (SLA chip: green / amber / red), request detail with the timeline
  and an Approve/Reject modal, Documents verification queue.
- Admin: manage service types (SLA, requires HOD).

TESTS: both approval stages; the fallback to admin when no HOD exists; a HOD cannot review
another department's student; the reject remark is required; the PDF is generated once and
has a valid code; the cancel rule; SLA overdue flag; document verify and reject; cross-institution
404s.
DONE WHEN: a student requests a bonafide, the HOD and then the admin approve, the student
downloads a PDF, and scanning its QR shows valid. After revoke it shows revoked.
```

---

## P7: Helpdesk

```
MODULE P7: Helpdesk ticketing (ITSM-style) for students and staff.

SCHEMA
- ticket_categories: name, default_assignee_role (admin | hod | tp_officer), sla_hours by
  priority (jsonb). Seed: Login/Account, Attendance Correction, Marks Query, Documents,
  Placement, Technical, Other.
- tickets: requester_id, category_id, subject, description, priority (low | normal | high |
  urgent), status (open | assigned | in_progress | waiting | resolved | closed | reopened),
  assignee_id (nullable), sla_due_at, first_response_at, resolved_at, rating (1-5, nullable).
- ticket_comments: ticket_id, author_id, body, is_internal (bool), created_at.
- ticket_events: ticket_id, actor_id, action, from_value, to_value, created_at.
- Optional attachments reuse the existing upload safety (5 MB).

BACKEND
- Routing: on create, assign by category to the default role (HOD of the requester's
  department, any admin, or tp_officer). Staff can reassign.
- sla_due_at from priority. Breach flag. A requester can reopen within 7 days of resolve.
  The requester can rate after resolve.
- Internal notes are visible to staff only and must never reach the requester's responses.
- Notifications on create, assign, comment and status change.
- GET /helpdesk/stats (staff): open by category, SLA breaches, average first response and
  resolution time.

FRONTEND
- Everyone: Raise ticket form, My Tickets, Ticket detail (thread, status badge, SLA chip,
  attachments).
- Staff: Ticket queue (filter by status, category, priority, assignee, SLA breach), detail
  with reply, internal note, assign, status change; helpdesk dashboard with the stats and two charts.
- A Contact page link and a "Need help?" entry in the profile menu.

TESTS: routing by category; a requester sees only their own tickets and no internal notes; a
reopen after 7 days is rejected; SLA breach flag; rating only after resolve; stats correctness;
notifications created.
DONE WHEN: a student raises a Marks Query, the HOD replies, an internal note stays hidden,
the student rates the resolved ticket, and the stats update.
```

---

## P8: Frontend completion, navigation and polish

```
MODULE P8: One consistent, market-level UI across every module.
If GradeForge_Master_Prompt.md is in the project root, use its section 8 as the screen spec;
adapt names to the real code.

1. Navigation: add the new modules to each role's sidebar. Student: Services, Placement,
   Helpdesk. Teacher: attendance export, Alerts (read). HOD: Approvals, Services inbox, Result
   Analysis, Alerts, Helpdesk. Admin: Approvals, Services, Alerts, Structure, Security Audit,
   System Health, Helpdesk. tp_officer: its own sidebar. Use count badges for pending items.
   If navigation is state-based, migrate to react-router-dom v6 with real URLs, role-guarded
   lazy routes and a 404 route; keep deep links working.
2. Shared components: StatCard, DataTable (search, filters, sort, pagination), EmptyState,
   Skeleton, Toast, ConfirmModal, Tabs, Stepper, ProgressBar, Countdown, ProfileMenu,
   ProfileBox, UtilityBar. Replace the ad-hoc copies in existing pages with these.
3. Missing public pages: Academics (from a GET /public/catalog endpoint; create it if
   missing: departments and programmes with wing, no auth), Features, How it works, Contact,
   a 3-step Register (role, details, review) with a RegisterDone page (student success /
   staff waiting-for-approval timeline), and the /verify/:code page.
4. Missing logged-in pages: student My Subjects and Subject detail, My Results list;
   teacher My Subjects and Subject detail; HOD Teachers; admin University Structure tree,
   Security Audit and System Health.
5. Design: primary #1E2A78, accent #F5A524, background #F7F8FC; Inter plus a heading font;
   12px radius cards. Wing labels appear the same everywhere. Copy pass so the text is
   consistent and has no placeholders. Accessibility: focus rings, labelled inputs, keyboard
   operable modals, AA contrast. Mobile: sidebar drawer and a student bottom tab bar.
6. Empty, loading and error states on every data screen.

TESTS: Vitest for the shared components; a route guard test for each role; npm run build and
oxlint clean.
DONE WHEN: every sidebar link leads to a working page for each of the 5 roles, with no dead
links and no console errors on the demo path.
```

---

## P9: Release hardening and documentation

```
MODULE P9: Make it deployable and reviewable.

SECURITY
- Rate limit login, register, forgot-password, mark-qr and the public verify endpoint.
- Password policy (8+ chars with letters and digits). Uploads: extension plus content-signature
  check, size caps, random stored names. Restrict CORS by env.
- Audit log table (actor, action, target_type, target_id, created_at) written by approvals,
  deactivations, result publish, revokes, role changes and manual attendance. Admin Security
  Audit page reads it.
- Request-ID middleware, structured logging, a uniform JSON error shape, /health with a DB check.

RELIABILITY AND PERFORMANCE
- A failed evaluation ends as FAILED with a reason and a retry endpoint; never stuck in
  PROCESSING.
- Indexes on institution_id, user_id, student_id, subject_id, division_id, drive_id and
  request_id. Remove N+1 queries on dashboards.

DEVOPS
- Dockerfile for the backend, Dockerfile for the frontend (nginx), docker-compose.yml
  (postgres, backend, frontend, volumes). Local dev without Docker keeps working.
  Update .env.example.
- GitHub Actions: backend pytest and ruff, frontend lint and build.
- README.md: what it is, module list (AI evaluation, attendance with key/QR, marks and CGPA,
  alerts, reports, T&P, services portal, helpdesk), a Mermaid architecture diagram, setup,
  seed and reset steps, demo accounts for all 5 roles, API overview with the Swagger link,
  test commands, screenshots section, and roadmap.
- Seed/demo guide: a numbered script for the full demo across the 5 roles.
- OpenAPI tags and summaries on every route.

TESTS: coverage of 80% or better on services; end-to-end smoke test of the demo path if a
browser runner can be installed inside F:\GradeForge; confirm a fresh clone works with
`alembic upgrade head` and the seed scripts.
DONE WHEN: docker compose up serves the app, CI is green, and the README demo script runs
end to end.
```

---

## 4. Your demo story for interviews

Pitch it as one product: **GradeForge Campus Suite, an AI academic and campus operations platform for DMSM University**. It has 5 roles and 3 wings, and the modules are:
- AI-graded assignments with a human review gate
- Key and QR attendance
- Weighted grades with CGPA and published results
- Alerts and PDF reports that can be verified by QR
- Placement with an eligibility engine
- Certificate workflows with an SLA
- A helpdesk

Each module maps to a common MNC bullet: workflow and approvals, RBAC, reports, notifications, and dashboards.

Paste P0 first. When its REPORT BLOCK or ERROR BLOCK comes back, send it here and I'll check it before you move on to P1.