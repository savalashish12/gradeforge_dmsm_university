# GradeForge: Master Build Prompt (DMSM University edition)

Paste this whole file into your coding agent (Claude Code or similar) with the working directory set to `F:\GradeForge`.
When the agent finishes a phase or hits an error, copy its REPORT BLOCK or ERROR BLOCK back to the Claude chat.

---

## 1. Your role and operating rules

You are a senior full-stack engineer working inside an **existing, running project**. Improve it in place. Do not rebuild it from scratch.

1. **Read before you write.** Open and understand a file before editing it. Never overwrite a working file wholesale when a targeted edit does the job.
2. **Windows PowerShell, F: drive only.** Everything project-related stays under `F:\GradeForge`: venv (`F:\GradeForge\venv`), caches, `node_modules`, `.env`, DB, uploads. Never install anything globally.
3. **Do not break what works.** The 95 backend tests must stay green and `npm run build` must stay green after every phase.
4. **Code style.** Match the existing code. Write natural, human-style code: clear names, small functions, comments only where the reason is not obvious. No decorative banners, no giant docstrings, no boilerplate padding, nothing that reads as machine-generated.
5. **Database changes go through Alembic only**, using `alembic revision --autogenerate`. New NOT NULL columns need a `server_default` so existing rows stay valid.
6. **Be autonomous.** Do not ask questions unless truly blocked. Make the best decision, then record it in `DECISIONS.md` (one line each).
7. **Failure handling.** If something fails, fix it. After 2 failed attempts on the same problem, stop and print an ERROR BLOCK (section 9).
8. **Git.** If `F:\GradeForge` is a git repo, commit after each phase with `phase-N: <summary>`. Never push. Never commit `.env`, `gradeforge.db`, `uploads/`, or `venv/`.
9. **No fake data in the UI.** Every number on screen comes from the API or the seed data. No invented marketing claims.
10. **Security hygiene.** Never log secrets or password hashes. Keep every query scoped to `institution_id`.

---

## 2. Project context

**Product:** GradeForge is an AI-powered academic evaluation and institute management system. It is now scoped to **one university: Dakshin Maharashtra Shikshan Mandal University (DMSM University)**, which offers 11th-12th (Junior College), Undergraduate, and Postgraduate programmes.

**Stack:** Python 3.13, FastAPI, SQLAlchemy, Alembic, LangGraph, Groq Llama-3.3-70b, SentenceTransformers, local DB (`gradeforge.db`, Postgres/Neon later), React 18 + TypeScript + Vite + Tailwind + Zustand + React-Query.

**Current state:** Phases 0-15 plus gap-fill are done. There are 95 backend tests and the frontend builds. The reference docs are `GradeForge_Updated_Plan.md` and `detail flow.md` in the project root.

**Existing frontend (`frontend/src`):**
- `pages/`: AdminDashboard, Analytics, AttendanceHistory, AttendanceManager, AttendancePanel, AuthPage, ClassPerformance, EvalView, ForgotPasswordPage, Gradebook, HelpPage, HODDashboard, Home, InstituteManagement, InstituteOverview, LegalPage, MaintenancePage, MarksView, NotFoundPage, NotificationList, OnboardingWizard, PerformanceDashboard, ProfilePage, ResetPasswordPage, ServerErrorPage, StudentDashboard, StudentPortal, TeacherDashboard, UserManagement, VerifyEmailPage
- `components/`: DashShell, DiffViewer, ErrorBoundary, FeedbackPanel, Logo, NotificationBell, PDFViewer, RubricBuilder, SiteFooter, SiteHeader, StaticShell, StatusBadge, VerifyBanner
- `hooks/` (useEvalStatus, useNotifications), `lib/` (api.ts, instituteTabs.ts), `store/index.ts`, `App.tsx`, `main.tsx`, `index.css`
- Images already exist in `src/assets`: attendance, pillar_attendance, pillar-ai-evaluation, pillar-hierarchy, portal-admin, portal-faculty, portal-student, register-pipeline, signin-branding

**Roles:** `student`, `instructor`, `hod`, `admin`. Admin is created by seed or API only, never through the register form.

---

## 3. Decisions already made (do not reopen)

| Topic | Decision |
|---|---|
| Tenancy | Single university. Remove the institution dropdown from Register. One institution row is seeded. Keep `institution_id` on rows. |
| Wings | `junior`, `ug`, `pg`, stored on the programme (`Course.wing`). Junior = annual term. UG and PG = semester term. |
| Grading | Junior: percentage + class (Distinction 75+, First Class 60+, Second Class 45+, Pass 35+, Fail). UG and PG: grade points (O 90 = 10, A+ 80 = 9, A 70 = 8, B+ 60 = 7, B 50 = 6, C 40 = 5, F = 0) and credit-weighted SGPA. |
| Registration | Students are active at once. **Instructor and HOD accounts start `pending`** and cannot log in until approved. |
| Register flow | Register, then redirect to Login with a notice. No auto-login. |
| Evaluation trigger | AI evaluation is **queued automatically on upload**. Teacher "Evaluate / Re-evaluate" stays as a retry. |
| Attendance | Daily key (ENTRY + EXIT), 6-char, SHA-256 hashed, 2-minute window. Rule 75%. Unchanged. |
| Composite score | Attendance 20 + Marks 50 + Assignments 20 + AI Eval 10. Unchanged. |

---

## 4. Phase 0: Audit (read only)

Inspect the project and print an **AUDIT REPORT**. Do not change anything in this phase. Then continue to Phase 1.

1. List backend modules (`app/`: models, api routers, services, core) and confirm real class and function names for: `Institution, User, Department, Course, AcademicYear, Semester, Division, Subject, TeacherSubject, StudentEnrollment, Assignment, Rubric, RubricCriterion, AttendanceSession, AttendanceRecord, MarkComponent, Mark, Notification`, the DB session factory, `hash_password`, and where `marks_engine.py` lives.
2. Run the test suite and record the pass count.
3. Frontend: read `App.tsx`, `DashShell.tsx`, `SiteHeader.tsx`, `AuthPage.tsx`, `api.ts`, `store/index.ts`, `package.json`. Report: **state-based vs react-router navigation**, how auth and role guards work, which chart library is installed, and the styling approach.
4. For each existing page file, report line count and whether it is a real page or a stub. Identify which screens from section 7 live **inside** another file (for example StudentPortal and the TeacherDashboard tabs).
5. List any bugs or inconsistencies found (for example a dropdown that still lists institutions, wrong redirects, or unused files).
6. Report whether git, Docker, and CI files exist.

Output format:
```
=== AUDIT REPORT ===
Backend: <names found, test count>
Frontend nav: <state | router>, auth guard: <how>
Charts: <lib>   Styling: <approach>
Page status: <file: real|stub, screens contained>
Issues found: <list>
Infra: git <y/n>, docker <y/n>, ci <y/n>
===================
```

---

## 5. Phase 1: Wing-aware schema (B)

**Backend**
1. Create `app/core/wings.py` with `WINGS = ("junior","ug","pg")`, `TERM_BY_WING = {"junior":"annual","ug":"semester","pg":"semester"}`, and `WING_LABELS`.
2. Add to `Course`: `wing` (String(10), not null, server_default `"ug"`) and `term_type` (String(10), not null, server_default `"semester"`). Generate the Alembic migration and upgrade.
3. Course create and update schemas accept `wing: Literal["junior","ug","pg"]`. `term_type` is derived from `TERM_BY_WING`, never trusted from the client. Course responses include `wing` and `term_type`.
4. In `marks_engine.py` add `grade_for(pct, wing)` and `term_result(subjects, wing)`:
   - `grade_for` returns `{"grade", "points"}`. Junior returns the class label and `points=None`.
   - `term_result` takes `[{pct, credits}]` and returns `{overall_pct, gpa, result, failed}`. Junior has `gpa=None` and a pass mark of 35. UG and PG use credit-weighted SGPA and a pass mark of 40.
5. Add a helper `wing_for_subject(db, subject_id)` (Subject → Semester → Course). Return `wing` and `term_result` output from `/marks/mine` and `/marks/mine/semester/{id}`.
6. Tests: boundaries for every grade, junior has no GPA, SGPA credit weighting, and an API test that a junior course gets `term_type=annual`.

**Frontend**
- Institute Management → Programmes tab gets a Wing select.
- MarksView and the student dashboard show Junior as "Overall % + class" and UG/PG as "SGPA + grade".

**Done when:** tests are green, the migration applies cleanly, and MarksView renders both variants.

---

## 6. Phase 2: Registration approval and public catalog (C)

**Backend**
1. Add to `User`: `status` (String(12), not null, server_default `"active"`; values `active|pending|rejected`), `prn`, `employee_id`, `approved_by` (FK users, nullable), `approved_at`. Generate the migration.
2. `POST /auth/register`: roles allowed are `student|instructor|hod` only. Students need `prn`. Staff need `department_id` and `employee_id`. Look up the single institution server-side. Staff get `status="pending"`, students get `"active"`. Return `{id, status}`. Return 409 for a duplicate email.
3. `POST /auth/login`: **after** the password check, return 403 with "awaiting approval" for pending accounts and a "rejected, contact the university office" message for rejected accounts.
4. `GET /users/pending` for admin or hod (a HOD sees only instructors of their own department). Define this route **before** any `/users/{id}` routes.
5. `PATCH /users/{id}/review` with `{action: "approve"|"reject"}`.
   - The admin may review anyone.
   - A HOD may review only instructors in their own department.
   - Cross-institution returns 404. Already reviewed returns 409.
   - Approving sets `status=active`, `approved_by`, and `approved_at`.
   - Write an audit row (see Phase 6).
6. `GET /public/catalog` (no auth) returns `{university, departments[], programmes[{id,name,code,wing,department_id}]}`. Mount the router in `main.py`.
7. Tests: student active immediately, pending staff cannot log in, approve then login works, a HOD cannot approve another department's teacher, a rejected account is blocked, and the catalog is public.

**Frontend**
- **Register** becomes a 3-step form: choose role (Student / Teacher / HOD, no Admin), then details, then review and accept terms.
  - Student: PRN, wing, programme from the catalog.
  - Staff: department and employee ID.
  - No institution dropdown anywhere.
- **RegisterDone** page: students see a success state with a Sign in button. Staff see a "waiting for approval" timeline.
- **Login** shows banners: green (registered or reset done), amber (awaiting approval), red (bad credentials).
- **Approvals page** (shared component used by the Admin and HOD sidebars): table with Approve and Reject, a badge count in the sidebar, and a pending card on the dashboards.

**Done when:** the full register, approve, login path works in the browser and in tests.

---

## 7. Phase 3: Seed script and demo accounts (A)

Create `backend/scripts/__init__.py` and `backend/scripts/seed_dmsm.py`, run with `python -m scripts.seed_dmsm` from `backend`. It must be **idempotent-safe**: if an institution with domain `dmsm.edu` exists, print a message and exit. All accounts use the demo password `Dmsm@2026`. Seeded users have `email_verified_at` and `onboarded_at` set. Use `random.Random(42)` for reproducible data.

**Data**
- **Institution:** Dakshin Maharashtra Shikshan Mandal University, domain `dmsm.edu`.
- **Departments:** Junior College (JC), Computer Science & Applications (CS), Commerce & Management (COM).
- **Academic year:** 2026-2027.
- **Programmes** (one term and one division `<CODE>-A` each):

| Code | Wing | Dept | Term label | Subjects (credits) | Teacher |
|---|---|---|---|---|---|
| JUN-SCI | junior | JC | Std 11 (Annual) | Physics (4), Mathematics (4) | sunita.patil |
| JUN-COM | junior | JC | Std 11 (Annual) | Accountancy (4), Economics (4) | sunita.patil |
| BCA | ug | CS | Semester 1 | Programming in C (4), Database Basics (3) | rahul.deshmukh |
| BCOM | ug | COM | Semester 1 | Financial Accounting (4), Business Law (3) | vikram.shah |
| MCA | pg | CS | Semester 1 | Python Programming (4), Advanced DBMS (4) | anjali.kulkarni |

- **Staff:** admin@dmsm.edu, hod.cs@dmsm.edu (CS), the four teachers above (`@dmsm.edu`), plus **kiran.bhat@dmsm.edu with `status=pending`** for the approval demo.
- **Students:** 3 per programme (15 total), emails `first.last@dmsm.edu`, PRN `2026<CODE><001..>`, roll numbers 01-03. **The last student in each programme is the "weak" one**: attendance chance 55% (others 92%) and marks about 30-45% (others 60-92%), so flags and warnings appear.
- **Mark components** (weights sum to 100):
  - junior: Unit Test 1 (25, 20), Unit Test 2 (25, 20), Terminal Exam (50, 40), Practical (20, 20)
  - ug: Internal 1 (20, 20), Internal 2 (20, 20), Assignment (10, 10), Practical (20, 20), External (70, 30)
  - pg: Internal (30, 30), Seminar / Assignment (20, 20), External (50, 50)
- **Marks:** one row per student per component.
- **Attendance:** for the first subject of each division, 10 past weekdays, with an ENTRY session (09:00) and an EXIT session (17:00) per day. Sessions are inactive, expire 2 minutes after start, and store a SHA-256 hash of a random 6-char key. Records have `status=PRESENT`, a `marked_at` inside the window, and `device_info="seed"`.
- **Rubric:** "Descriptive Answer Rubric" with Concept Clarity (30), Depth & Accuracy (40), Structure & Presentation (30).
- **Assignments:** one per programme on its first subject, due in 7 days, using that rubric. Each student gets an `assignment_created` notification.
- **Not seeded:** evaluations. They are created live by a real upload.

After seeding, print the demo accounts and the password. Document the reset steps in README (back up the DB, delete it, `alembic upgrade head`, run the seed).

---

## 8. Phase 4: Frontend, shared system and missing screens

### 8.1 Navigation
If the audit shows state-based navigation, **migrate to `react-router-dom` v6** with real URLs (listed below), role-guarded routes, lazy-loaded pages, and a 404 route. Keep deep links such as `/student/results/:id` working, and redirect `/` to the role dashboard when logged in. Add a 401 interceptor in `api.ts` that clears the session and redirects to login.

### 8.2 Design system
- **Colors:** primary indigo `#1E2A78`, accent amber `#F5A524`, background `#F7F8FC`, text `#111827`. Green = done/present, amber = pending/flagged, red = failed/absent/overdue, grey = queued.
- **Fonts:** Inter for body, Poppins or a serif for large headings.
- **Cards:** radius 12px, soft shadow, 16-24px padding.
- **Every data screen needs three states:** skeleton loading, empty state with an illustration and an action, and an error state with Retry.
- **Responsive:** the sidebar becomes a drawer on mobile. Students also get a bottom tab bar (Home, Attendance, Assignments, Marks, More).
- **Accessibility:** visible focus rings, labelled inputs, AA contrast, keyboard operable modals and menus.

### 8.3 Shared components to add (reuse existing ones where they exist)
`StatCard`, `DataTable` (search, filters, sort, pagination), `EmptyState`, `Skeleton`, `Toast`, `ConfirmModal`, `Tabs`, `Stepper`, `ProgressBar`, `Countdown`, `ProfileMenu` (avatar dropdown: My Profile, Security and 2FA, Notifications, Help, Sign out), `ProfileBox` (avatar, name, role badge, email-verified badge, 2FA badge; students add PRN/programme/division/roll no, staff add employee ID/department), `UtilityBar` (thin top bar with university name, helpdesk contact, and a "System online" dot), and a Ctrl+K `CommandPalette` (optional).

### 8.4 Layouts
- **PublicLayout:** utility bar, sticky navbar (Home, Academics, Features, How it works, Help, Contact; Sign in outline, Register amber; mobile drawer), page, 4-column footer (about and address, quick links, portals, legal) with a bottom bar showing version and status.
- **DashboardLayout:** collapsible sidebar (logo, role badge, grouped items with icons, count badges, active indigo pill, help and collapse at the bottom), topbar (breadcrumb and title, search, academic year chip "AY 2026-27", notification bell, profile menu), content area with a page header, and a slim footer.

### 8.5 Screen inventory
Build what is missing, and extend what is thin. Existing files stay and are improved. Split any file that holds several screens.

**Public**

| Screen | Route | Contents |
|---|---|---|
| Home | `/` | Utility bar, navbar, hero with Sign in / Register and `portal-student` image, stats strip (3 wings, programme count, "<2 min" per evaluation, 75% rule), 3 wing cards, 3 pillar rows (AI evaluation, attendance, hierarchy with the existing images), 4-step how-it-works, 4 portal cards, 8-tile feature grid, AI pipeline mini diagram, security band, FAQ accordion (5 questions), final CTA, footer |
| Academics | `/academics` | Tabs Junior / UG / PG, programme cards from `/public/catalog` (name, code, duration, annual or semester, department), grading note per wing |
| Features | `/features` | Longer feature list with screenshots and the roles that use each |
| How it works | `/how-it-works` | Role tabs, each with a numbered flow |
| Contact | `/contact` | Form (name, email, role, message) plus address, helpdesk contact, hours, map placeholder |
| Login | `/login` | Split layout with `signin-branding`, email, password with show/hide, remember me, forgot link, banners, optional 2FA step with 6-box code input |
| Register | `/register` | 3-step flow with `register-pipeline` panel (see Phase 2) |
| Register done | `/register/done` | Student success, or staff approval timeline |
| Forgot / Reset / Verify | `/forgot-password`, `/reset-password`, `/verify-email` | Exist. Add the expired-link state and resend cooldown |
| Legal | `/legal/terms`, `/legal/privacy`, `/legal/cookies` | Exists |
| Help | `/help` | Search, tabs Guides / FAQ / Changelog. Exists |
| Errors | `*`, error boundary, maintenance | Exist |

**Shared (logged in):** Onboarding wizard (student 3 steps: confirm programme and division, notification choices, tour; staff 2 steps), Profile with tabs (Profile, Security with change password and 2FA QR, Notifications, Danger zone), Notification list with filters and mark all read.

**Student** (`/student/...`)

| Screen | Route | Contents |
|---|---|---|
| Dashboard | `dashboard` | Profile box, today's attendance card, 4 stat cards (attendance %, avg marks %, pending assignments, composite), subject cards, pending assignments with countdown, last 3 evaluations, notifications, mini radar |
| My Subjects | `subjects` | Card grid: subject, teacher, division, attendance %, marks % |
| Subject detail | `subjects/:id` | Header plus tabs Overview / Assignments / Marks / Attendance |
| Attendance | `attendance` | Entry and Exit cards with a 6-box key input and clear error states, subject-wise bars with a 75% marker, history table and month heatmap |
| Assignments | `assignments` | Filters (status, subject), rows with due countdown (green / amber / red overdue) and status badge |
| Assignment detail | `assignments/:id` | Description, due date, rubric table, drag-and-drop PDF/DOCX upload with size and type validation |
| Submission status | `submissions/:id` | Live SSE stepper: Queued, Processing, AI Evaluation, Consistency Check, Completed or Flagged |
| Result | `results/:id` | Score ring, evaluated or human-reviewed badge, per-criterion score bar and justification, teacher comment |
| My Results | `results` | Table of published evaluations |
| Marks | `marks` | Component-wise subject cards, wing-aware summary (class or SGPA), Download grade card |
| Performance | `performance` | Composite ring, radar chart, flags with suggested actions |

**Teacher** (`/teacher/...`)

| Screen | Route | Contents |
|---|---|---|
| Overview | `overview` | Profile box, own attendance, 4 clickable cards (pending reviews, flagged students, subjects, unread), subjects, recent activity |
| My Subjects / detail | `subjects`, `subjects/:id` | Cards, then Students / Attendance / Assignments / Marks tabs |
| Attendance Manager | `attendance` | Start card, live session with a huge key shown once (Copy and Fullscreen buttons), 2:00 countdown ring, live "14 / 20 marked" list, End early, session history |
| Assignments | `assignments`, `assignments/new` | Table and create / edit form |
| Rubrics | `rubrics` | List plus builder with live weight total (Save disabled until 100) |
| Submissions | `submissions` | Per assignment table, row opens EvalView, Re-evaluate button |
| Review Queue | `review` | All / Pending / Done filter, Open review |
| EvalView | `eval/:id` | PDF left, criteria right (Run 1 vs Run 2, delta amber when over 8, Accept / Edit / Reject, keys A / E / N), sticky Publish disabled until every criterion has an action |
| Gradebook | `gradebook` | Component setup, spreadsheet grid (Tab to next cell, red over max, unsaved bar), class averages, collapsible changelog |
| Class Performance | `class-performance` | Division filter, 3 stat cards, distribution, flagged table with reasons |
| AI Analytics | `analytics` | Score histogram, avg consistency delta, P50 / P95 / P99, auto vs human ratio |

**HOD** (`/hod/...`): Overview, **Approvals**, Institute Setup (8 tabs, with Wing on programmes), Department Analytics (attendance heatmap, subject marks bars, submission rate, AI consistency, performance donut), Flagged Students (filters and CSV export), **Teachers** (subjects, divisions, pending reviews), plus the teacher pages for the HOD's own subjects.

**Admin** (`/admin/...`): Overview, Users (role filter, search, deactivate / reactivate with confirm), **Approvals**, **University Structure** (tree: University, Wings, Departments, Programmes, Terms, Divisions with counts), Institute Analytics, **Security Audit** (checks with pass / fail and a Run audit button), **System Health** (API, DB, AI service, queue length, recent errors).

---

## 9. Phase 5: Market-level hardening

**Backend**
- Rate-limit `/auth/login`, `/auth/forgot-password`, and `/auth/register`.
- Password policy: minimum 8 characters, with letters and digits.
- CORS restricted to the dev and prod origins from env.
- Upload safety: PDF and DOCX only, checked by extension **and** content signature, 10 MB maximum, random stored file names under `F:\GradeForge\uploads`.
- Pagination (`limit` default 50, max 200, plus `offset`) on every list endpoint. Add indexes on frequently filtered foreign keys (`institution_id`, `user_id`, `subject_id`, `session_id`, `division_id`).
- Audit log table (`actor_id`, `action`, `target_type`, `target_id`, `created_at`) for approvals, deactivations, evaluation publish, and role changes, plus a read endpoint for the admin Security Audit page.
- Request-ID middleware, structured logging, a consistent JSON error shape, and `/health` that checks the DB.
- Evaluation robustness: failed pipelines end as a `FAILED` status with a stored reason and a retry endpoint. Never leave a submission stuck in `PROCESSING`.
- OpenAPI tags and short summaries on every route so Swagger reads well.

**Testing**
- Backend: new tests for every new endpoint and for the wing, approval, seed, and audit logic. Aim for 80% or better coverage on services (`marks_engine`, attendance, consistency, approval). Keep all existing tests green.
- Frontend: Vitest for the shared components, and one end-to-end smoke test for the demo path in section 10 if a browser runner can be installed inside `F:\GradeForge`.

**DevOps and documentation**
- `Dockerfile` for backend, `Dockerfile` for frontend (nginx), and `docker-compose.yml` (Postgres, backend, frontend, volumes). Local dev without Docker must keep working. Update `.env.example`.
- GitHub Actions workflow: backend tests, frontend lint and build.
- Rewrite `README.md`: what it is, feature list, **Mermaid architecture diagram** (browser, FastAPI, LangGraph pipeline, Groq, DB, queue), screenshots section, setup and run commands, seed and reset steps, demo accounts, API overview with a link to Swagger, test commands, and roadmap.

---

## 10. Phase 6 (stretch, only after Phases 1-5 are green)

1. **Email alerts:** an APScheduler daily job that finds students under 75% attendance or 40% marks and emails them and the teacher through SMTP. Respect `notification_prefs.email_enabled`. Include a dry-run mode that only logs, and set it as the default.
2. **Progress report PDF:** `GET /reports/student/{id}/progress.pdf` using ReportLab, with marks, attendance, composite score, and AI evaluation summary. Add a download button for the student and the HOD.
3. **Bulk import:** CSV or Excel import (pandas and openpyxl) for students, enrollments, and marks, with a validation preview and row-level error messages before commit.
4. **Request and approval workflow:** students raise Bonafide, NOC, or grievance requests that move Submitted, HOD review, Approved or Rejected, then a generated PDF.

---

## 11. Acceptance: the demo path must work end to end

Seed, then run the backend and frontend, and verify in the browser:

1. Open `/`. Home renders with all sections, navbar, and footer.
2. Register a new student. You are redirected to Login with a green notice.
3. Register a new teacher. A "waiting for approval" page appears, and login is blocked.
4. Admin logs in, approves the teacher, and the teacher can now log in.
5. HOD opens Institute Setup and sees programmes with wings, enrollments, and assignments.
6. Teacher starts an ENTRY session, sees the key once, the countdown, and the live counter.
7. Student enters the key and "Entry marked" appears. A wrong or expired key shows the right error.
8. Teacher creates a rubric (blocked until 100%) and an assignment. The student receives a notification.
9. Student uploads a PDF. The live stepper runs to Completed or Flagged.
10. For a flagged case (temporarily set `CONSISTENCY_THRESHOLD = 3`), the teacher reviews in EvalView, publishes, and the student sees the result.
11. Teacher enters marks in Gradebook. The student sees Junior as % + class and UG/PG as SGPA + grade.
12. Student Performance shows the composite score, radar chart, and flags for the weak seeded student.
13. Every role logs out and returns to Home. A protected URL then redirects to Login.

---

## 12. Report formats (print these so the user can paste them back to Claude chat)

After **each phase**, print:
```
=== REPORT BLOCK: Phase N ===
Done: <what was implemented, files added/changed>
Tests: <backend N passed | frontend build OK/FAIL>
Migrations: <names applied>
Decisions: <one line each, also appended to DECISIONS.md>
Open items: <anything skipped and why>
Next: <next phase>
=============================
```

On a blocking failure, print:
```
=== ERROR BLOCK ===
Phase/step: <where>
Command: <exact command run>
Full error / traceback: <verbatim>
What I tried: <2 attempts>
Files touched: <list>
===================
```

Finish with a **FINAL REPORT** containing the section 11 checklist with pass or fail for each item, the total screen count built, test counts, and any remaining gaps.
