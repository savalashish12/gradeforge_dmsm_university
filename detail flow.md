# GradeForge for DMSM University — Detailed Flow (screens + APIs)

This is the single-university flow for **Dakshin Maharashtra Shikshan Mandal University (DMSM University)**. It maps the user journey to the actual frontend pages and backend APIs.

## 0) Single-university setup (what changed)

| Old (multi-institution) | New (DMSM University only) |
|---|---|
| Institution dropdown on register | Removed. One institution is seeded; UI shows "DMSM University" |
| Generic Department -> Course | University -> **Wing** (Junior College 11-12 / UG / PG) -> Department -> Programme |
| Semesters only | 11-12 are **annual**. UG and PG are **semester-based** |
| One grading scale | Per-wing scheme: Junior = % + class; UG/PG = SGPA/CGPA grades |
| Anyone can register as HOD/Teacher | Teacher and HOD accounts are **pending admin approval** |

**Hierarchy**
```
DMSM University
 |- Junior College: Science / Commerce / Arts -> Std 11, Std 12 -> Divisions (11-Sci-A...)
 |- UG: BSc CS, BCA, BCom, BA... -> Year 1-3 -> Sem 1-6 -> Divisions
 `- PG: MCA, MSc, MCom, MBA... -> Year 1-2 -> Sem 1-4 -> Divisions
      each -> Subjects -> Teacher assignment (teacher -> subject -> division)
                      -> Student enrollment (student -> division -> roll no)
```

## 1) Why dashboards look empty (data must exist first)
Run/setup in this order (seed script + admin/HOD screens):
1. Admin account (seed script, never public register)
2. Wings, departments, programmes, academic year, semesters, divisions, subjects
3. Teacher and HOD accounts, then admin approves them
4. Student accounts, enrolled into divisions
5. Teacher -> subject -> division assignments
6. Mark components per subject
7. Then attendance, assignments, AI evaluation and marks produce output

**Demo accounts to seed (example):** admin@dmsm.edu, hod.cs@dmsm.edu, teachers (Junior/UG/PG), 15 students (5 per wing). Data: 2 assignments, 1 rubric, 10 days attendance, marks for all components.

## 2) End-to-end flow

### Step 1 — Open website (`http://localhost:5173`) -> Home
- **UI:** `frontend/src/pages/Home.tsx` (header `components/SiteHeader.tsx`, footer `components/SiteFooter.tsx`)
- **You see:** DMSM University branding, wing cards (Junior / UG / PG), Sign in, Register, Help, Legal.
- **API:** `GET /health` (`backend/app/main.py`) -> "System online" indicator.

### Step 2 — Register
- **UI:** `frontend/src/pages/AuthPage.tsx` (`RegisterView`)
- **Fields:** role (Student / Instructor / HOD), full name, email, password (strength meter). Institution is fixed to DMSM University (no dropdown).
- **Student extra (profile):** PRN/enrollment no., wing, programme, year/semester.
- **Instructor/HOD extra (profile):** department, employee ID.
- **API:** `POST /auth/register` (`backend/app/api/auth.py`)
- **Output:**
  - Student: "Account created. Verify your email, then sign in." -> redirect to Login.
  - Instructor/HOD: "Account pending admin approval." -> redirect to Login (no auto-login).
- **Rule:** register -> login (no auto-login). Admin is never public-register.

### Step 3 — Login
- **UI:** `frontend/src/pages/AuthPage.tsx`
- **API:** `POST /auth/login` -> JWT; then `GET /auth/me`.
- **2FA:** if enabled, API returns `{requires_2fa:true}` and UI asks TOTP (`totp_code`).
- **Pending/blocked:** inactive/pending accounts cannot log in -> "Awaiting approval / account inactive".
- **Forgot password:** `pages/ForgotPasswordPage.tsx` -> `POST /auth/forgot-password`; reset -> `pages/ResetPasswordPage.tsx` -> `POST /auth/reset-password`; verify -> `pages/VerifyEmailPage.tsx` -> `POST /auth/verify-email`.

### Step 4 — Onboarding (first login only)
- **UI:** `frontend/src/pages/OnboardingWizard.tsx` (router gate in `App.tsx`)
- **Student:** pick division (filtered to programme), notification opt-in, short tour.
- **Teacher/HOD:** notification opt-in + role tour.
- **API:** onboarding endpoints in `backend/app/api/auth.py` (`/auth/onboarding/*`), division list from `backend/app/api/institute.py`.
- **Result:** `onboarded_at` stamped -> role dashboard.

### Step 5 — Admin (setup, runs first)
- **UI:** `frontend/src/pages/AdminDashboard.tsx`
- **Dashboard:** user counts, active attendance sessions, pending AI evaluations, flagged students, health (`GET /health`, `GET /users?include_inactive=true`, performance/analytics APIs).
- **Users tab:** `pages/UserManagement.tsx` -> approve pending teachers/HODs, deactivate/reactivate, filter/search (`GET /users`, `PATCH /users/{id}/status`).
- **Institute Overview:** `pages/InstituteOverview.tsx` (wing/department comparison).
- **Institute Management:** `pages/InstituteManagement.tsx` (tabs `lib/instituteTabs.ts`, APIs `backend/app/api/institute.py`).

### Step 6 — HOD
- **UI:** `frontend/src/pages/HODDashboard.tsx`
- Department stats + flagged count (`InstituteOverview` + performance/analytics APIs).
- **Institute Management:** Programmes -> Years -> Semesters -> Divisions -> Subjects -> Teacher Assignment -> Student Enrollment (roll numbers) (`pages/InstituteManagement.tsx`, `api/institute.py`).
- **Output:** assigned teacher sees subject; enrolled student sees subject card.
- Department analytics: attendance heatmap, subject-wise marks, flagged students.

### Step 7 — Teacher (daily work)
- **UI:** `frontend/src/pages/TeacherDashboard.tsx`
1. **Overview:** pending reviews, flagged students, my subjects, unread notifications (`/evaluations/flagged?status=pending`, `/analytics/performance/flagged`, `/institute/teacher-subjects`, `/notifications`).
2. **Own attendance:** `AttendancePanel`/self-mark in teacher view -> `POST /attendance/mark`.
3. **Attendance Manager:** `pages/AttendanceManager.tsx` pick subject/division/type (ENTRY/EXIT) -> `POST /attendance/sessions`, `POST /attendance/sessions/{id}/start` (shows 6-char key once + countdown + live marked count). History: `pages/AttendanceHistory.tsx`.
4. **Rubric Builder:** `components/RubricBuilder.tsx` -> `POST/GET /rubrics` (weights must sum to 100).
5. **Create Assignment:** `TeacherDashboard.tsx` -> `POST /assignments` (title, subject/division context, due date, rubric). Notifies enrolled students.

### Step 8 — Student (uses what teacher made)
- **UI:** `frontend/src/pages/StudentDashboard.tsx`
1. **Dashboard:** today's attendance, subject cards, pending assignments, recent evaluations, notifications (`/attendance/today|summary`, `/marks/mine`, `/assignments`, `/submissions/mine`, `/notifications`).
2. **Mark attendance:** `pages/AttendancePanel.tsx` enter key -> `POST /attendance/mark`. Rejected on wrong/expired/duplicate/wrong-division.
3. **Assignments:** `pages/StudentPortal.tsx` -> `GET /assignments`, upload PDF/DOCX `POST /submissions/upload` (status QUEUED).
4. **Live status:** `GET /submissions/{id}/stream` (SSE) / status polling: Queued -> Processing -> AI Evaluation -> Consistency Check -> Completed/Flagged.

### Step 9 — AI evaluation (background) + teacher review
- **Pipeline:** parse -> chunk -> embed -> RAG -> score run 1 -> run 2 -> consistency check (`backend/app/agents/*`, `services/*`, `api/submissions.py`, `api/evaluations.py`).
- **Consistent (all criterion deltas <= 8):** synthesize feedback, auto-publish, notify student.
- **Inconsistent (any delta > 8):** goes to Review Queue.
  - **UI:** `TeacherDashboard.tsx` Review Queue -> `pages/EvalView.tsx`
  - **APIs:** `GET /evaluations/flagged`, `GET /evaluations/{id}`, `PATCH /evaluations/{id}/review`, `POST /evaluations/{id}/publish`
  - Actions: Accept/Edit/Reject; publish when all criteria handled. Student notified.

### Step 10 — Student sees results
- **UI:** `StudentPortal.tsx`/results view -> `GET /submissions/mine`, evaluation details.
- Shows total, per-criterion score + justification, badge (Evaluated / Human Reviewed).

### Step 11 — Teacher enters marks
- **UI:** `pages/Gradebook.tsx` -> marks APIs (`backend/app/api/marks.py`).
- Configure components per subject (name/max/weight/type), spreadsheet entry (validation <= max), changelog/audit.
- **Analytics:** `pages/ClassPerformance.tsx`, `pages/Analytics.tsx` (`api/analytics.py`, `api/performance.py`).

### Step 12 — Student sees marks & performance
- **UI:** `pages/MarksView.tsx` (`GET /marks/mine`), `pages/PerformanceDashboard.tsx`.
- Component-wise marks, subject %, grade/semester summary (per-wing scheme). Performance composite: Attendance 20% + Marks 50% + Assignments 20% + AI Eval 10%.
- **Notifications:** `pages/NotificationList.tsx` / bell (`components/NotificationBell.tsx`).

### Step 13 — Profile and logout
- **UI:** `pages/ProfilePage.tsx` (`/auth/me`, profile/password/2FA/preferences endpoints).
- Logout clears token (`store/index.ts`) -> `Home.tsx`. Protected views redirect to login.

## 3) Wing differences

| | Junior (11-12) | UG | PG |
|---|---|---|---|
| Period | Annual | Semester | Semester |
| Marks components | Unit tests, terminal, practical | Internal 1/2, assignment, practical, external | Internal, seminar/assignment, project, external |
| Result | Percentage + class | SGPA/CGPA + grade | SGPA/CGPA + grade |
| Attendance rule | 75% | 75% | 75% |
| AI assignments | Short descriptive | Reports/essays | Reports/case studies/projects |

## 4) Key rules / corrections applied
1. Single seeded university (no institution dropdown).
2. Register -> Login (no auto-login).
3. Teacher/HOD self-registration = `pending` (inactive) until admin approves; student active by default.
4. Evaluation auto-queued on upload; manual Evaluate/batch kept as retry.
5. Wing + annual/semester flag supported at programme/term level.
6. Grade scheme selected by wing.
7. Seed script provides DMSM structure + demo accounts to avoid empty dashboards.
8. ENTRY/EXIT daily-key attendance retained (critical for Junior College).

## 5) Demo checklist (order)
Admin approves teacher -> HOD enrolls students -> Teacher starts key -> Student marks -> Teacher creates assignment -> Student uploads -> AI result (incl. one flagged case) -> Teacher reviews/publishes -> Gradebook marks -> Student sees marks/performance/notifications -> Logout.

## 6) File map
- Frontend entry/routing: `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/lib/api.ts`, `frontend/src/store/index.ts`
- Auth pages: `frontend/src/pages/Home.tsx`, `AuthPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `VerifyEmailPage.tsx`, `OnboardingWizard.tsx`, `ProfilePage.tsx`
- Dashboards: `StudentDashboard.tsx`, `TeacherDashboard.tsx`, `HODDashboard.tsx`, `AdminDashboard.tsx`
- Core modules: `StudentPortal.tsx`, `AttendancePanel.tsx`, `AttendanceManager.tsx`, `AttendanceHistory.tsx`, `Gradebook.tsx`, `MarksView.tsx`, `PerformanceDashboard.tsx`, `ClassPerformance.tsx`, `Analytics.tsx`, `EvalView.tsx`, `InstituteManagement.tsx`, `InstituteOverview.tsx`, `UserManagement.tsx`, `NotificationList.tsx`
- Backend: `backend/app/main.py`, `backend/app/api/{auth,institute,attendance,marks,assignments,rubrics,submissions,evaluations,analytics,performance,notifications}.py`, `backend/app/core/{auth,config,database}.py`, `backend/app/models/models.py`, `backend/alembic/*`