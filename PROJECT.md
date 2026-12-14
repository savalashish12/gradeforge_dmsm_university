# GradeForge - Project Status (DMSM University)

> Snapshot saved: 2026-03-12. Source context: `GradeForge_Master_Prompt.md` (do not treat as fully implemented), `detail flow.md`, and current workspace state.
> Rule for this snapshot: **no project code changed for this update; this file only records what is done / not done.**

## 1) What this project is
- Product: GradeForge (AI-powered academic evaluation + institute management) scoped to **one university: Dakshin Maharashtra Shikshan Mandal University (DMSM University)**.
- Wings/programmes: Junior College (11-12), UG, PG.
- Stack: FastAPI + SQLAlchemy + Alembic + Postgres (`DATABASE_URL` in `.env`, currently local Postgres `gradeforge`) + React 18/TS/Vite/Tailwind/Zustand/React-Query.
- Working dir: `F:\GradeForge` (Windows). Frontend: `frontend/` (Vite). Backend: `backend/` (FastAPI). Venv: `venv/`.

## 2) Decisions already made (do not reopen)
| Topic | Decision |
|---|---|
| Tenancy | Single university (DMSM). No institution dropdown in Register. Keep `institution_id` on rows. |
| Wings | `junior`, `ug`, `pg` on programme (`Course.wing`). Junior = annual term; UG/PG = semester term. |
| Grading | Junior: % + class (Distinction/First/Second/Pass/Fail; current impl cutoffs 75/60/50/35, 35 pass - **confirm**). UG/PG: O/A+/A/B+/B/C/F + GPA logic in engine (SGPA/term_result helpers exist in engine; full API surface per master prompt not fully adopted). |
| Registration | Student active immediately. Instructor/HOD register as pending (`is_active=false`) and cannot log in until admin approval. Admin created by seed/API only. |
| Register flow | Register -> Login notice (no auto-login). |
| Evaluation trigger | AI evaluation auto-queued on upload; manual Evaluate/Re-evaluate kept as retry. |
| Attendance | Daily key (ENTRY+EXIT), 6-char, SHA-256 hashed, 2-min window, 75% rule. |
| Composite score | Attendance 20 + Marks 50 + Assignments 20 + AI Eval 10. |

## 3) What is DONE (implemented/verified now)

### A. DMSM flow / auth / seed (done)
- [x] `detail flow.md` updated for DMSM flow.
- [x] Auth: public register roles `student|instructor|hod` only; teacher/HOD self-register => pending (`is_active=false`); student active; register -> login (no auto-login).
- [x] Login blocks inactive/pending with 403 "Account awaiting admin approval or deactivated".
- [x] Login accepts optional `role` and enforces it (wrong role -> 403; unknown role -> 400). Frontend sends role.
- [x] DMSM branding/copy on Home/Auth/management pages.
- [x] Seed scripts: `backend/scripts/seed_dmsm.py` (base) and `backend/scripts/seed_demo_data.py` (demo records) created and run.
- [x] Demo accounts (password `Demo@12345`): `admin@dmsm.edu`, `hod.cs@dmsm.edu`, `teacher.jr@dmsm.edu`, `teacher.ug@dmsm.edu`, `teacher.pg@dmsm.edu`, `student.jr1-5@dmsm.edu`, `student.ug1-5@dmsm.edu`, `student.pg1-5@dmsm.edu`.
- [x] Backend login verified by API for all 15 demo students (200). Wrong password=401, wrong role=403.

### B. Wing-aware schema / institute (done - core)
- [x] `Course` has `wing` (`junior|ug|pg`, nullable in model) and `term_type` (`annual|semester`, default semester) (`backend/app/models/models.py`).
- [x] Migration applied: `backend/alembic/versions/f1a2b3c4d5e6_010_course_wing_term_type.py` (`alembic upgrade heads`).
- [x] `backend/app/api/institute.py`: course create/list/get/update validate/return `wing`+`term_type`; semester list returns `course_name/wing/term_type`.
- [x] `backend/scripts/seed_dmsm.py` sets DMSM courses to junior/annual, ug/semester, pg/semester.
- [x] Frontend institute management wing-aware (`frontend/src/pages/InstituteManagement.tsx`, `frontend/src/lib/instituteTabs.ts`): wing filter, inline course edit, wing/term badges/hints, wing-aware term creation/filter.
- [x] Frontend build passes (`npm run build`).

### C. Wing-aware grading / evaluation trigger (done - core)
- [x] `backend/app/services/marks_engine.py`: wing-aware grading (`calculate_grade(pct, wing)`). UG/PG: O/A+/A/B+/B/C/F. Junior: Distinction/First/Second/Pass/Fail (75/60/50/35). (Cutoffs need confirmation.)
- [x] `backend/app/api/marks.py`: returns `wing` and uses wing-aware grades.
- [x] `backend/app/api/submissions.py`: upload auto-queues evaluation via `BackgroundTasks` (`eval_task`); manual evaluate/batch retained.
- [x] `frontend/src/pages/MarksView.tsx`: shows wing/scheme label (Junior/UG/PG) and handles Junior grade labels.

### D. Data/ops cleanup (done)
- [x] `.gitignore` added (ignores .env/secrets, venv/caches, node_modules/dist, local db/uploads/logs; keeps `.env.example`).
- [x] `.env` comment lines normalized to remove dotenv parse warnings (local file only; **do not commit .env**).
- [x] Noisy DB records removed (FK-safe): 55 non-`@dmsm.edu` users + dependent rows (notifications/prefs/tokens/enrollments/mappings/submissions/evals/reviews/marks/changelog/attendance refs) deleted; leftover non-DMSM courses removed; stray test user removed.
- [x] Current DB state (verified): 20 users total (all `@dmsm.edu`: 1 admin, 1 HOD, 3 teachers, 15 students) and 3 DMSM courses only: `HSC Science (11-12)` (junior/annual), `BSc Computer Science` (ug/semester), `MCA` (pg/semester). Demo data present (assignments/rubrics/submissions/evals/attendance/marks/notifications).

## 4) NOT DONE / PARTIAL (vs master prompt / needed)

### Master-prompt items NOT implemented (intentionally not applied)
- [ ] `app/core/wings.py` as a dedicated module (wing constants currently implicit in code).
- [ ] Course `wing` as NOT NULL + server_default via the exact master-prompt migration shape (current migration adds nullable `wing`; API enforces values).
- [ ] `term_type` derived strictly server-side in the exact master-prompt contract everywhere (partially aligned; review needed).
- [ ] `marks_engine.py` master-prompt API names/signatures (`grade_for`, `term_result`) and full wiring into `/marks/mine` + `/marks/mine/semester/{id}` response contract as specified.
- [ ] User model fields from master prompt: `status` (active/pending/rejected), `prn`, `employee_id`, `approved_by`, `approved_at` (current impl uses `is_active` pending-approval pattern; no PRN/employee_id/review metadata).
- [ ] `POST /auth/register` master-prompt contract (student PRN required, staff department+employee_id required, server-side single-institution lookup response shape `{id,status}` / 409 duplicate).
- [ ] `GET /users/pending` + `PATCH /users/{id}/review` approval workflow endpoints (current: admin user list/status toggle exists; no dedicated pending/review flow with HOD-scope rules/audit as specified).
- [ ] `GET /public/catalog` (no auth) and frontend public catalog/academics consumption.
- [ ] 3-step Register UI, `RegisterDone` page, pending-approval-specific login UX per master prompt.
- [ ] New pages/components listed in master prompt but not built (see frontend inventory below).
- [ ] Audit rows for review actions (Phase 6 in prompt) not implemented.
- [ ] The master prompt's Phase 0 audit report was not produced as a formal artifact; this file is the practical status snapshot.

### Known issues / risks
- [ ] Frontend student-login "comes again" report: backend/API verified OK; likely stale frontend dev server, wrong role tab, or wrong password. Frontend dev server was not restarted by this session after all fixes.
- [ ] Backend tests: **39 failed, 56 passed, 1 warning** (`pytest -q`) - many failures due to auth/login contract changes (role enforcement / response expectations) and test assumptions; tests need updating/fixes.
- [ ] Junior grading cutoffs/labels are assumed (75/60/50/35) - confirm with university policy.
- [ ] `.env` contains real secrets locally (DB password / keys) - never commit; rotate if shared.
- [ ] No git repo in workspace (`Is directory a git repo: no`).
- [ ] Some UI still uses older/denser patterns; not all master-prompt screens/components exist.

## 5) Frontend pages/components - what you have vs 59-screen spec

> Based on actual files in `frontend/src/pages`, `frontend/src/components`, `App.tsx`, and quick content checks. "Inside another file?" means likely implemented as a tab/section, not a dedicated routed page.

### 5.1 Public pages (spec 2.1-2.14)
| Spec screen | File | Status | Notes |
|---|---|---:|---|
| Home | `pages/Home.tsx` (28585) | ✅ exists | Verify against full 13-section spec; DMSM copy applied. |
| Public navbar | `components/SiteHeader.tsx` (3250) | ✅ exists | Utility bar/drawer per spec not fully verified. |
| Footer | `components/SiteFooter.tsx` (3739) | ✅ exists |  |
| Login and Register | `pages/AuthPage.tsx` (33824) | ⚠️ partial | Single file with tabs. Has role tabs (incl HOD) + login role enforcement + pending handling; **not** 3-step register / no-PRN-employee flow / not master-prompt contract. |
| Register done | - | ❌ missing |  |
| Forgot password | `pages/ForgotPasswordPage.tsx` (4050) | ✅ exists |  |
| Reset password | `pages/ResetPasswordPage.tsx` (8517) | ✅ exists |  |
| Verify email | `pages/VerifyEmailPage.tsx` (7774) | ✅ exists |  |
| Legal | `pages/LegalPage.tsx` (7564) | ✅ exists |  |
| Help | `pages/HelpPage.tsx` (10310) | ✅ exists |  |
| 404 | `pages/NotFoundPage.tsx` (1203) | ✅ exists |  |
| 500 | `pages/ServerErrorPage.tsx` (1423) | ✅ exists |  |
| Maintenance | `pages/MaintenancePage.tsx` (1118) | ✅ exists |  |
| Academics | - | ❌ missing | Needs `/public/catalog`. |
| Features | - | ❌ missing |  |
| How it works | - | ❌ missing |  |
| Contact | - | ❌ missing |  |

### 5.2 Shared / logged-in (spec 3.x / 1.x)
| Spec | File | Status | Notes |
|---|---|---:|---|
| Dashboard shell | `components/DashShell.tsx` (2358) | ✅ exists |  |
| Onboarding | `pages/OnboardingWizard.tsx` (10620) | ✅ exists |  |
| Profile and settings | `pages/ProfilePage.tsx` (15935) | ✅ exists |  |
| Notifications list | `pages/NotificationList.tsx` (2000) | ✅ exists |  |
| Notification bell | `components/NotificationBell.tsx` (3357) | ✅ exists |  |
| Verify banner | `components/VerifyBanner.tsx` (2111) | ✅ exists |  |
| Error boundary | `components/ErrorBoundary.tsx` (1023) | ✅ exists |  |
| Logo / Status badge / Static shell | `Logo.tsx`, `StatusBadge.tsx`, `StaticShell.tsx` | ✅ exists |  |
| Command palette | - | ❌ missing | Optional. |
| ProfileMenu / ProfileBox | - | ❓/❌ | May be inside `DashShell`; no dedicated component found. |
| StatCard/DataTable/EmptyState/Skeleton/Toast/ConfirmModal/Tabs/Stepper/ProgressBar/Countdown | - | ❌ missing | Reusable primitives would speed up remaining screens. |

### 5.3 Student (spec 4.x)
| Spec | File | Status | Notes |
|---|---|---:|---|
| Dashboard | `pages/StudentDashboard.tsx` (7407) | ✅ exists |  |
| Assignments / upload / submission status / results | `pages/StudentPortal.tsx` (14826) | ⚠️ combined | Handles assignments + upload + submissions list. Not split into 4.5-4.9 dedicated pages. |
| Attendance | `pages/AttendancePanel.tsx` (7288) | ✅ exists |  |
| Attendance history | `pages/AttendanceHistory.tsx` (3813) | ✅ exists |  |
| Marks | `pages/MarksView.tsx` (4576) | ✅ exists | Wing/scheme label added; confirm full wing-aware summary contract. |
| Performance | `pages/PerformanceDashboard.tsx` (3697) | ✅ exists |  |
| My Subjects | - | ❌ missing |  |
| Subject detail | - | ❌ missing |  |
| My Results list (dedicated) | - | ❌ missing | Results partially inside portal/eval views. |

### 5.4 Teacher (spec 5.x)
| Spec | File | Status | Notes |
|---|---|---:|---|
| Overview | `pages/TeacherDashboard.tsx` (27696) | ✅ exists | Large tabbed file. |
| Attendance Manager | `pages/AttendanceManager.tsx` (9576) | ✅ exists |  |
| Rubric Builder | `components/RubricBuilder.tsx` (4536) | ✅ exists | Component (used by teacher flow). |
| Eval View | `pages/EvalView.tsx` (8300) | ✅ exists | With `PDFViewer`, `FeedbackPanel`, `DiffViewer`. |
| Gradebook | `pages/Gradebook.tsx` (14255) | ✅ exists | Wing shown in data model; add clearer scheme label in UI. |
| Class Performance | `pages/ClassPerformance.tsx` (3879) | ✅ exists |  |
| AI Analytics | `pages/Analytics.tsx` (11781) | ✅ exists |  |
| Assignments / Submissions / Review Queue | inside `TeacherDashboard.tsx` | ❓ inside existing file | Tabs/sections exist (review queue, assignments, submissions etc.). |
| My Subjects / Subject detail | - | ❌ missing |  |

### 5.5 HOD (spec 6.x)
| Spec | File | Status | Notes |
|---|---|---:|---|
| Overview | `pages/HODDashboard.tsx` (1349) | ✅ exists | Very thin/stub-like. |
| Institute Setup (tabs) | `pages/InstituteManagement.tsx` (32755) + `lib/instituteTabs.ts` | ✅ exists | Wing-aware programmes/terms done. |
| Department analytics / flagged students | - | ❓/❌ | Not found as dedicated page; HOD dashboard is thin. |
| Approvals | - | ❌ missing | Needed for pending teacher/HOD flow. |
| Teachers | - | ❌ missing |  |

### 5.6 Admin (spec 7.x)
| Spec | File | Status | Notes |
|---|---|---:|---|
| Overview | `pages/AdminDashboard.tsx` (3352) | ✅ exists |  |
| Users | `pages/UserManagement.tsx` (6600) | ✅ exists | Has create/status/reset; not full master-prompt approvals workflow. |
| Institute analytics | `pages/InstituteOverview.tsx` (2255) | ✅ exists |  |
| Approvals | - | ❌ missing |  |
| University structure tree | - | ❌ missing |  |
| Security audit | - | ❌ missing |  |
| System health | - | ⚠️ partial/missing | No dedicated full page found (only health endpoint/card usage). |

## 6) Frontend score (practical)
| | Count |
|---|---:|
| Spec screens (approx) | ~59 |
| Covered by an existing file | ~35 |
| Probably inside existing tabbed files | ~6 |
| Missing / not dedicated | ~18 |

## 7) Recommended next steps (in order)
1. **Stabilize auth/tests (high priority):** update backend tests for new login contract (`role`/pending behavior) and rerun pytest until green.
2. **Fix student UI login report:** reproduce in browser at `http://localhost:5173` (Student tab, `student.jr1@dmsm.edu` / `Demo@12345`), check Network `/auth/login` response; restart frontend dev server if stale.
3. **Confirm grading policy:** confirm Junior cutoffs (75/60/50/35) and UG/PG grade-point rules; then lock engine + tests.
4. **Finish master-prompt Phase 1/2 properly (if required):** decide whether to migrate from `is_active`-pending model to explicit `User.status/prn/employee_id/approved_by/approved_at` + review endpoints + `/public/catalog` (schema/API breaking change; plan migration carefully).
5. **UI pass:** add approvals flow UI (admin/HOD), scheme labels in gradebook, and split/complete missing student/teacher/HOD/admin pages per spec.
6. **Safety:** keep `.env` out of git; never commit DB/uploads/venv; add git repo/commits only when requested.

## 8) Key files (current)
- Backend auth: `backend/app/api/auth.py`
- Institute/courses: `backend/app/api/institute.py`
- Marks: `backend/app/api/marks.py`, `backend/app/services/marks_engine.py`
- Submissions/eval trigger: `backend/app/api/submissions.py`
- Models/migration: `backend/app/models/models.py`, `backend/alembic/versions/f1a2b3c4d5e6_010_course_wing_term_type.py`
- Seeds: `backend/scripts/seed_dmsm.py`, `backend/scripts/seed_demo_data.py`
- Frontend shell/auth: `frontend/src/App.tsx`, `frontend/src/pages/AuthPage.tsx`, `frontend/src/components/DashShell.tsx`
- Frontend institute/marks: `frontend/src/pages/InstituteManagement.tsx`, `frontend/src/pages/MarksView.tsx`, `frontend/src/pages/Gradebook.tsx`
- Frontend dashboards: `frontend/src/pages/StudentDashboard.tsx`, `frontend/src/pages/StudentPortal.tsx`, `frontend/src/pages/TeacherDashboard.tsx`, `frontend/src/pages/HODDashboard.tsx`, `frontend/src/pages/AdminDashboard.tsx`
- Config/ops: `.env` (local), `.env.example`, `.gitignore`, `detail flow.md`, `GradeForge_Master_Prompt.md`

---

## Update 2026-12-12: P0 + P1 + P2 done

- P0 model: `approval_status` + `Course.wing` NOT NULL (backfilled `ug`), junior cutoffs constant, single Alembic head, fresh-Postgres `upgrade head` verified.
- P0 stabilization: one-form login (no role tabs), role returned by backend, ignored legacy `role` param, specific 403 messages; admin approve/reject UI; `VITE_API_URL` env; CORS via settings; `hod.jc@dmsm.edu` seeded (Commerce dept missing -> hod.com skipped, see DECISIONS.md); DB backups in `backups/` + FK-aware cleanup (now exactly 21 @dmsm.edu users / 3 DMSM courses).
- P1 marks: `result_publications` publish gate (weights must sum 100), student visibility gated, edit-after-publish reason -> changelog, SGPA/CGPA/backlogs (`/marks/mine/transcript`), `/marks/class/{division_id}/result-analysis`, Gradebook weight/Publish/badge/scheme, MarksView transcript, HOD Result Analysis page. Seeded students show CGPA/backlogs (P5 seed later boosted ug1/pg1 to full marks for placement eligibility).
- P2 attendance: QR tokens (20s HMAC windows, prev accepted), `mark-qr`, manual mark with reason, suspicious-device flag (>=3), subject CSV export, mode key/qr/both; frontend QR display+projector, student scan (html5-qrcode), manual present. Packages: `qrcode.react`, `html5-qrcode`.
- Tests: 101 passed (backend, full suite). Frontend `npm run build` green. Ruff: pre-existing B008/DTZ/I001 debt remains (no new-code issues beyond codebase-wide patterns).
- Heads: `b2c3d4e5f6a7` (single head).

## Update: P3 done
- `issued_documents` + migration `c3d4e5f6a7b8`; `pdf_service` (letterhead, QR to `{PUBLIC_BASE_URL}/verify/{code}`); `GET /reports/student/{id}/progress.pdf` (authz: self/teacher-of-division/HOD-dept/admin, cross-inst 404) creates an issued doc per download; published-only marks, SGPA/CGPA or junior overall+class, attendance 75% flag, composite+flags, AI eval summary, "Not an official marksheet".
- `GET /public/verify/{code}` (rate-limited), admin `POST /issued-documents/{code}/revoke`; frontend download buttons (Performance, Marks, ClassPerformance, ResultAnalysis toppers) + public `/verify/:code` page.
- Tests: `test_p3_reports.py` 3 passed (PDF %PDF/published-only placement via text extraction, authz matrix, verify/revoke/not-found, unique codes). Full backend suite after P3: 104 passed.
- DB re-cleaned after tests (backup `backups/gradeforge_pre_cleanup3.sql`): 21 @dmsm.edu users / 3 DMSM courses.

## Update: P4 + P5 done
- P4: `alert_log` + `users.guardian_email` (migration d4e5f6a7b8c9); `app/services/alerts.py` evaluate_all (injected clock, thresholds from env) + sender (student in-app always; email per prefs; one digest per teacher/HOD; junior guardian email); 7-day dedupe + weekly period unique; APScheduler daily 08:00 Asia/Kolkata in lifespan (ALERTS_ENABLED); POST /alerts/run-now, GET /alerts/log (admin all / HOD dept), PATCH guardian-email (admin/HOD). Frontend Alerts page (filters + Run now/dry switch) in Admin+HOD navs; guardian editor in UserManagement. Tests test_p4_alerts.py (4).
- P5: tp_officer role (seed/admin only, tp@dmsm.edu seeded, dept null); companies/profiles/drives/applications/placements (migration e5f6a7b8c9d0); eligibility engine (wing/programme/CGPA/backlogs/attendance/batch, human-readable reasons); officer CRUD + eligible lists + bulk status + CSV/XLSX export + record placement; student profile/resume upload (PDF 5MB), open drives with eligibility, apply (server recheck+deadline), my-applications; notifications on open/status-change; stats (placed %, avg/highest, company/programme-wise, HOD dept scope). Seed `scripts/seed_placement.py`: 4 companies, 5 drives, applications, 1 placement (idempotent). Frontend TpOfficerDashboard (overview/companies/drives/placements+charts) + student Placement tab (profile/drives/applications). Tests test_p5_placement.py (3).
- Full suite: 111 passed. Frontend build green. DB after cleanup: 22 @dmsm.edu users (incl tp), 3 DMSM courses.

## Update: P6 (recovered) + P7 done
- Incident: backend/ working tree was wiped twice (test teardown rmtree(".") on a relative dummy path). Cause fixed with absolute-path guards in test_p6/test_p5 wipes. Tracked backend restored from git and all session patches reapplied; untracked modules recreated. Snapshot: backups/backend-snapshot-pretest.zip.
- P6 services portal as previously reported (types/requests/events/student_documents, two-stage HOD->admin approvals with PDF issuance + verify, SLA reminders, document verification) — verified again after recovery.
- P7 helpdesk: ticket_categories/tickets/ticket_comments/ticket_events (migration a7b8c9d0e1f2); routing by category default role (HOD of requester dept / admin / tp_officer), SLA by priority + breach flag, internal notes staff-only (never notified to requester), reopen within 7 days of resolve, rate 1-5 only after resolve, attachments (PDF/JPG/PNG 5MB), stats (open by category/status, breaches, avg first-response/resolution). Frontend HelpdeskPage (raise form, my tickets, staff queue with filters, thread/SLA/rate/reopen, stats charts) wired into Student/Teacher/HOD/Admin/TP dashboards. Seed: scripts/seed_helpdesk.py (7 categories).
- Full suite after recovery+P7: 118 passed. Frontend build green. DB: 22 @dmsm.edu users / 3 DMSM courses.
