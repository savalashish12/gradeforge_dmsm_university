# GradeForge — AI-Powered Academic Evaluation & Institute Management System
## Complete Updated Plan | All Modules | All Actors | Full Workflow Reference

> **Stack:** Python 3.13 · uv + venv · FastAPI · LangGraph · Groq Llama-3.3-70b · SentenceTransformers · Local PostgreSQL (Neon later) · In-process queue (Celery+Redis later) · React 18 + TS + Vite + Tailwind + Zustand + React-Query
>
> **Key Metrics:** 500+ docs/cycle · 3 institutions · 60% overhead reduction · <2 min/doc · variance <5%
>
> **Install Rule:** EVERYTHING project-related lives on `F:\GradeForge` only — venv, uv cache, pip cache, npm cache, node_modules, .env, DB, uploads.
>
> **Operating Rule:** Assistant gives exact commands + file contents. User runs everything. Nothing proceeds without explicit "go".
>
> **Current Status (2026-09-17):** Phases 0–15 DONE + post-15 gap-fill DONE. Core AI grading + Institute Management + Account & UX Polish complete, plus: assignment due dates, flagged review queue, admin user management, teacher self-attendance, teacher overview cards, marks changelog viewer, admin health card, student subject cards + attendance rollup. 95 backend tests green. Frontend build green.

---

## Table of Contents

1. [What GradeForge Is](#1-what-gradeforge-is)
2. [Actors & Roles](#2-actors--roles)
3. [System Architecture](#3-system-architecture)
4. [Module Map](#4-module-map)
5. [Student Module — Full Workflow](#5-student-module--full-workflow)
6. [Teacher / Instructor Module — Full Workflow](#6-teacher--instructor-module--full-workflow)
7. [HOD Module — Full Workflow](#7-hod-module--full-workflow)
8. [Admin Module — Full Workflow](#8-admin-module--full-workflow)
9. [AI Evaluation Engine — How It Works](#9-ai-evaluation-engine--how-it-works)
10. [Human Review Module](#10-human-review-module)
11. [Attendance Module — Daily Key System](#11-attendance-module--daily-key-system)
12. [Marks & Gradebook Module](#12-marks--gradebook-module)
13. [Notifications Module](#13-notifications-module)
14. [Performance Analytics Engine](#14-performance-analytics-engine)
15. [Institute Hierarchy Module](#15-institute-hierarchy-module)
16. [Database Schema Reference](#16-database-schema-reference)
17. [API Routes Reference](#17-api-routes-reference)
18. [Frontend Pages Reference](#18-frontend-pages-reference)
19. [Phased Build Status](#19-phased-build-status)
20. [Commands Reference](#20-commands-reference)

---

## 1. What GradeForge Is

GradeForge is a **two-sided system**:

**Side 1 — AI-Powered Academic Evaluation:**
Student submits assignment → AI evaluates twice against a rubric → system compares both runs → consistent = auto-publish, inconsistent (delta > 8 pts) = instructor reviews → student sees score + per-criterion justification.

**Side 2 — Institute Management Layer:**
Departments → Courses → Semesters → Divisions → Subjects → Teacher assignments → Student enrollment → Daily-key attendance (entry + exit) → Teacher-entered marks/gradebook → Notifications → Performance analytics that combines attendance + marks + AI evaluation.

**The two sides combined make GradeForge a complete, production-grade MCA Final Year project** — not just an AI grading tool, but a full academic institute operations platform with AI at its core.

---

## 2. Actors & Roles

| Actor | Login? | Role String | Created Via |
|---|---|---|---|
| Student | Yes | `role=student` | Register form |
| Instructor / Teacher | Yes | `role=instructor` | Register form |
| HOD / Principal | Yes | `role=hod` | Register form |
| Admin | Yes | `role=admin` | API only — NOT on register form |
| Institution | No | Tenant/entity | Admin API |
| AI Evaluation Engine | No | Background pipeline | — |
| System / Worker | No | Background jobs | — |

### What Each Role Can and Cannot Do

#### Student
**Can:**
- View own profile
- See enrolled course, semester, division, subjects, assigned teachers
- View own attendance (entry + exit history per day)
- Mark own attendance using the daily key
- See own marks per subject per component
- See own semester summary and grade card
- View assignments for enrolled subjects
- Upload PDF/DOCX submissions
- Track submission status live (Queued → Processing → AI Evaluation → Done)
- View published AI evaluation results with per-criterion score + justification
- See notifications (new assignment, marks entered, evaluation published)
- View own academic performance dashboard (composite score, flags)

**Cannot:**
- See other students' marks, attendance, or submissions
- See teacher's private attendance
- Access any instructor/HOD/admin panel
- Create assignments or rubrics
- View unpublished evaluations

#### Instructor / Teacher
**Can:**
- View own profile + own attendance
- Mark own attendance using the daily key
- See assigned subjects and their enrolled divisions/students
- Create attendance sessions (ENTRY / EXIT) for assigned subject+division
- Start attendance session → receive plaintext key once for display
- View live attendance count per session
- View student attendance history for assigned subjects
- Create and edit assignments with rubric builder
- View all submissions for own assignments
- Review flagged AI evaluations (Accept / Edit / Reject per criterion)
- Publish evaluated feedback to students
- Enter marks for students on own subject's components
- Create/edit mark components for own subjects
- View class performance, analytics, and flagged students
- View AI analytics (score distribution, consistency delta, P50/P95/P99)

**Cannot:**
- See other teachers' private attendance
- Access other teachers' assignments or marks
- Enroll students or assign teachers (HOD/Admin only)
- Access institute hierarchy management
- See institute-level analytics (admin/HOD only)

#### HOD (Head of Department)
**Can:**
- Everything instructor can do (for own subjects)
- Manage own department: create/edit courses, academic years, semesters, divisions, subjects
- Assign teachers to subject + division combinations
- Enroll students into semester + division
- View department-level analytics: attendance %, marks %, assignment completion, AI eval stats
- View performance of all students in own department
- Flag students needing attention across own department

**Cannot:**
- Manage other departments
- Create new institutions or admin accounts
- See institute-wide cross-department analytics (admin only)

#### Admin
**Can:**
- Create/edit/deactivate institutions
- Create HOD accounts (POST /auth/register with role=hod via API)
- View all users across all institutions (scoped to own institution)
- Access full institute hierarchy
- View all attendance, marks, assignments across institution
- Access institute-wide analytics and performance overview
- Run security audits

**Cannot:**
- Cross-institution access — admin of institution A has zero visibility into B or C
- Be created via the register form (API only)

---

## 3. System Architecture

```
[Student Upload PDF/DOCX]
         ↓
[FastAPI: POST /submissions/upload]
         ↓
[Local Background Task] ← (Celery+Redis later)
         ↓
[LangGraph StateGraph — Evaluator Agent]
    parse_document
         ↓
    embed_chunks (SentenceTransformers)
         ↓
    retrieve_context (local cosine RAG → pgvector later)
         ↓
    score_rubric_run1 (Groq Llama-3.3-70b, temp=0.0)
         ↓
    score_rubric_run2 (Groq Llama-3.3-70b, temp=0.3)
         ↓
    verify_consistency (|delta| > 8 per criterion?)
         ↓
    ┌────────────────────────────────┐
    │                                │
 Consistent                    Inconsistent
    ↓                               ↓
synthesize_feedback         flag_for_human_review
    ↓                               ↓
Auto-publish             [Instructor Review Queue]
    ↓                    Accept / Edit / Reject
[SSE → Student]                     ↓
                              Publish gate
                                    ↓
                             [SSE → Student]
```

**Multi-tenancy:** Every row in every table has `institution_id`. All queries are scoped to `user.institution_id`. Cross-institution access returns 403.

---

## 4. Module Map

```
GradeForge
├── Module 1  — Authentication            Register · Login · JWT · Roles · Logout
├── Module 2  — Student Portal            Dashboard · Assignments · Upload · Status · Results
├── Module 3  — Instructor Portal         Dashboard · Assignments · Rubric Builder · Submissions · Publish
├── Module 4  — AI Evaluation Engine      Parser · Chunking · Embeddings · RAG · Dual Scoring · Consistency · Synthesizer
├── Module 5  — Human Review              Flagged Queue · DiffViewer · Accept/Edit/Reject · Publish Gate
├── Module 6  — Analytics (AI)            Score Distribution · Consistency Delta · P50/P95/P99 · Auto vs Human
├── Module 7  — Security                  Isolation Checks · JWT Auth · Cross-institution 403
├── Module 8  — Institute Hierarchy       Departments · Courses · Years · Semesters · Divisions · Subjects
│                                         Teacher→Subject→Division · Student Enrollment
├── Module 9  — Attendance                Daily Key (Entry + Exit) · 2-min Validity · Hashed Key · Session Tracking
├── Module 10 — Marks / Gradebook         Teacher-configurable Components · Mark Entry · Semester Aggregation
├── Module 11 — Notifications             In-app Alerts: Eval Publish · Marks Entry · Assignment Create
├── Module 12 — Performance Analytics     Composite Score · Early Alerts · Academic Flags
├── Module 13 — Role Dashboards           Student · Teacher · HOD · Admin Consolidated Views + Sidebar Nav
└── Module 14 — Auth & UX Polish (Phase 15)  Forgot Password · Email Verify · Onboarding · Profile · Help
```

---

## 5. Student Module — Full Workflow

### Register → Login → Dashboard

```
Register
  └── Fields: Full Name, Email, Password, Institution (dropdown), Role = Student
  └── Backend: creates users row, hashes password, stores institution_id
  └── Redirect: login page

Login
  └── Fields: Email, Password
  └── Backend: bcrypt verify → JWT issued (payload: user_id, institution_id, role, exp)
  └── Redirect: StudentDashboard
```

### Student Dashboard (`/student/dashboard`)

Cards shown:
- **Today's Attendance** — Entry status (Present / Not Marked) + Exit status + Daily Key input button
- **Attendance Summary** — % attendance this semester, subject-wise bar
- **My Subjects** — cards per subject: subject name, teacher name, attendance %, avg marks
- **Pending Assignments** — list with due date countdown
- **Recent AI Evaluations** — last 3 with score and status badge
- **Notifications** — unread count badge, dropdown

### Assignment & Submission Flow

```
My Assignments page
  └── List: Assignment Title · Subject · Due Date · Status (Not Submitted / Submitted / Evaluated)

Open Assignment
  └── View: Title · Description · Rubric (criteria + weights) · Due Date

Upload Submission
  └── File picker: PDF or DOCX only (client-side + server-side validation)
  └── POST /submissions/upload
  └── Success: submissions row created, status = QUEUED

Live Status (SSE — no manual refresh)
  └── Queued → Submitted → Processing → AI Evaluation → Consistency Check → Completed / Flagged for Review

Results View (after Published)
  └── Total Score: e.g. 86/100
  └── Per-criterion breakdown:
        Criteria 1 (30 pts) — Score: 24 — "Your argument structure was clear but lacked citations in section 2."
        Criteria 2 (40 pts) — Score: 36 — "Strong technical depth. Minor formatting issues."
        Criteria 3 (30 pts) — Score: 26 — "Good conclusion. Introduction needed more context."
  └── Status badge: Evaluated (green) or Human Reviewed (amber)
```

### Attendance (Student Side)

```
Today's Attendance panel on dashboard

ENTRY
  └── Button: "Mark Entry Attendance"
  └── Input: Daily Key (6-char, e.g. "8K4P7X")
  └── POST /attendance/mark
  └── Backend checks: authenticated? session active? not expired? key hash matches? enrolled in division? not duplicate?
  └── Success: "Entry marked at 09:01 AM"

EXIT
  └── Button: "Mark Exit Attendance" (shown after entry marked)
  └── Same flow with EXIT session key

Attendance History page
  └── Table: Date | Entry Status | Entry Time | Exit Status | Exit Time
  └── Subject-wise attendance % breakdown
```

### Marks View (Student Side)

```
My Marks page

Subject cards:
  DBMS
  ├── Internal Test 1 (max 20):  18
  ├── Internal Test 2 (max 20):  16
  ├── Assignment (max 10):       9
  ├── Practical (max 20):        17
  └── Semester % :               82% → Grade: A

Semester Summary
  └── Overall %: 84%
  └── Grade: A+
  └── Subjects: 5 passed, 0 failed
```

### My Performance (Student Side)

```
Performance Dashboard
  └── Composite Score = Attendance 20% + Marks 50% + Assignments 20% + AI Eval 10%
  └── Radar chart: Attendance / Marks / Assignments / AI Eval
  └── Classification: Excellent (≥80) / Good (60–79) / Needs Attention (<60)
  └── Flags: Attendance <75% warning · Marks <40% in any subject warning
```

---

## 6. Teacher / Instructor Module — Full Workflow

### Login → Dashboard

```
Login → role=instructor detected → TeacherDashboard
```

### Teacher Dashboard (`/teacher/dashboard`)

Cards shown:
- **My Attendance** — Today's entry/exit status + % this month
- **My Subjects** — assigned subject+division cards
- **Pending Reviews** — count of flagged AI evaluations awaiting review
- **Student Flags** — count of students below threshold (attendance <75%, marks <40%)
- **Recent Activity** — last published feedback, last marks entry

### Attendance (Teacher Side — Managing Sessions)

```
Attendance Manager page

Start Attendance Session
  └── Select: Subject → Division → Type (ENTRY / EXIT)
  └── POST /attendance/sessions
  └── POST /attendance/sessions/{id}/start
  └── Response: plaintext key shown ONCE on screen (e.g. "8K4P7X")
  └── Teacher writes this on board / announces it
  └── Live counter: "14 students marked" updates every few seconds
  └── Session auto-expires after 2 minutes

My Own Attendance
  └── Entry/exit using same daily key flow as students
  └── Attendance History: date | entry | exit

Student Attendance View
  └── Per session: list of who marked + who didn't
  └── Subject-wise attendance % for all students in own class
  └── Filter by date range
```

### Assignment Management

```
Create Assignment
  └── Fields: Title, Description, Subject (dropdown — own subjects only), Due Date, Rubric (select or create new)

Rubric Builder
  └── Assignment Type: essay / code / report / case_study
  └── Add criteria: Name, Description, Max Score, Weight (%)
  └── Live weight total — must equal 100% before save
  └── POST /rubrics → validate weights → embed criteria descriptions → save

View Submissions
  └── Table: Student Name | File | Submitted At | Status | Score
  └── Status badges: Queued (grey) / Processing (spinner) / Done (green) / Flagged (amber)
  └── Click row → EvalView (PDF left + feedback right)
```

### Human Review (Instructor Side)

```
Flagged Evaluation Queue
  └── Filter: All / Pending Review / Done

EvalView
  └── Left panel: PDF viewer (uploaded document)
  └── Right panel: Feedback panel
        Criteria 1 (30 pts)
          Run 1: 24 | Run 2: 15 | Delta: 9 ← highlighted amber
          AI justification (Run 1): "..."
          AI justification (Run 2): "..."
          [Accept Run 1] [Edit Score + Comment] [Reject & Re-score]
          Keyboard: A = Accept · E = Edit · N = Next

        Criteria 2 (40 pts)
          Run 1: 36 | Run 2: 38 | Delta: 2 ← no flag
          [Accept] [Edit] [Reject]

  └── Publish button: disabled until all criteria actioned
  └── PATCH /evaluations/{id}/review
  └── Publish → student gets notification → student sees score
```

### Marks Entry (Teacher Side)

```
Gradebook page

Step 1: Set up Mark Components (first time per subject)
  └── Component: Name, Max Marks, Weight %, Type (internal/assignment/practical/external)
  └── POST /marks/components

Step 2: Enter Marks (spreadsheet-style)
  └── Table: Student Name | Component 1 | Component 2 | ... | Semester %
  └── Inline edit — tab to next cell
  └── Validation: marks_obtained ≤ max_marks
  └── Audit trail: every change logged to mark_changelog
  └── Bulk POST /marks/entry

Step 3: View Summary
  └── Class avg per component
  └── Score distribution histogram
  └── Flagged students (marks < threshold)
```

### Analytics (Teacher Side)

```
AI Analytics
  └── Score distribution histogram for each assignment
  └── Avg consistency delta per assignment cycle (lower = better)
  └── P50 / P95 / P99 processing latency cards
  └── Auto-approved vs Human-reviewed ratio bar chart

Class Performance
  └── Attendance % avg · Marks % avg · Assignment completion %
  └── Flagged students list with flag reason
```

---

## 7. HOD Module — Full Workflow

### Login → Dashboard

```
Login → role=hod detected → HODDashboard
```

### HOD Dashboard (`/hod/dashboard`)

Cards shown:
- Department name and stats (total students, teachers, subjects)
- Department-wide attendance % this week
- Department-wide avg marks %
- AI evaluation completion rate
- Flagged students count (any threshold breached)

### Institute Hierarchy Management

```
Institute Management page (tabs)

Tab 1: Departments
  └── View own department (read-only: name, code)

Tab 2: Courses
  └── CRUD: Create Course → MCA, BCA, BSc CS etc.
  └── Fields: Course Name, Code, Duration (years), Department

Tab 3: Academic Years
  └── Create: 2025-2026, 2026-2027 etc.

Tab 4: Semesters
  └── Create per course per year: Semester 1, Semester 2 ... Semester 6

Tab 5: Divisions
  └── Create per semester: MCA-A, MCA-B

Tab 6: Subjects
  └── Create per semester: DBMS, Python, AI, etc.
  └── Fields: Name, Code, Credits, Subject Type

Tab 7: Teacher Assignments
  └── Assign: Teacher → Subject → Division
  └── Constraint: one teacher per subject per division
  └── POST /institute/teacher-subjects

Tab 8: Student Enrollments
  └── Enroll: Student → Semester → Division → Roll Number
  └── Constraint: one enrollment per student per semester
  └── POST /institute/enrollments
```

### HOD Analytics

```
Department Analytics
  └── Attendance heatmap per division per week
  └── Subject-wise marks avg bar chart
  └── Assignment submission rate per subject
  └── AI eval consistency score per teacher's subject
  └── Performance distribution: Excellent / Good / Needs Attention % across department

Flagged Students view
  └── Table: Student Name | Division | Attendance % | Marks % | Composite | Flags
  └── Flag reasons: attendance <75%, marks <40%, composite <50%
```

---

## 8. Admin Module — Full Workflow

### Login → Dashboard (API-created account only)

```
Login → role=admin detected → AdminDashboard
```

### Admin Dashboard (`/admin/dashboard`)

Cards shown:
- Total users in institution (students / teachers / HODs)
- Active attendance sessions right now
- Pending AI evaluations
- Institute-wide flagged student count
- System health (backend + DB status)

### User Management

```
Users page
  └── Table: Name | Email | Role | Department | Status (Active/Inactive)
  └── Create HOD: POST /auth/register via API with role=hod
  └── Deactivate / reactivate any user
  └── Role filter: All / Students / Teachers / HODs
```

### Institute-Wide Analytics

```
Institute Overview
  └── Department comparison: attendance % / marks % / AI eval rate per department
  └── Score distribution across all assignments institute-wide
  └── Performance distribution: Excellent / Good / Needs Attention across entire institute
  └── Month-wise trend: avg marks, attendance, assignments completed

Security Audit View
  └── Cross-institution isolation verified: admin can only see own institution
  └── Role permission logs
```

---

## 9. AI Evaluation Engine — How It Works

### LangGraph Pipeline (backend only — students don't see this)

```
State: EvalState (TypedDict)
  submission_id, institution_id, file_path, rubric (dict),
  chunks (list[str]), chunk_embeddings (list[list]),
  rag_context (list[dict]), run_1_scores (list[dict]),
  run_2_scores (list[dict]), consistency_flag (bool),
  consistency_deltas (list[dict]), final_feedback (list[dict])

Nodes:
  1. parse_document      PyMuPDF (PDF) / python-docx (DOCX) → 512-token chunks
  2. embed_chunks        SentenceTransformer all-mpnet-base-v2 → vector(768) per chunk
  3. retrieve_context    local cosine similarity → top-5 past graded examples (RAG)
  4. score_rubric_run1   Groq Llama-3.3-70b, temp=0.0, JSON output per criterion
  5. score_rubric_run2   Groq Llama-3.3-70b, temp=0.3, JSON output per criterion
  6. verify_consistency  |run1_score - run2_score| > 8 for any criterion? → flag
  7a. synthesize_feedback  merge both runs → student-facing justification (auto path)
  7b. flag_for_human_review  set evaluation status=FLAGGED → instructor queue (flag path)

Conditional Edge:
  verify → "flag" if consistency_flag=True → flag_for_human_review
  verify → "synthesize" if consistency_flag=False → synthesize_feedback
```

### Rubric Structure

```json
{
  "id": "rub_001",
  "name": "Essay Evaluation Rubric",
  "assignment_type": "essay",
  "criteria": [
    { "id": "c1", "name": "Argument Structure", "weight": 30, "max_score": 30, "description": "..." },
    { "id": "c2", "name": "Technical Depth",    "weight": 40, "max_score": 40, "description": "..." },
    { "id": "c3", "name": "Conclusion & Clarity","weight": 30, "max_score": 30, "description": "..." }
  ]
}
```

Weights must sum to exactly 100. Validated by `rubric_engine.py` before save.

### Consistency Check Logic

```python
CONSISTENCY_THRESHOLD = 8  # points

for each criterion:
    delta = abs(run1_score - run2_score)
    if delta > 8:
        consistency_flag = True
        mark criterion as flagged

if any criterion flagged → route to Human Review
else → synthesize and auto-publish
```

---

## 10. Human Review Module

### Flow

```
Instructor opens flagged eval from Flagged Queue
  └── EvalView: PDF (left) + Feedback Panel (right)

DiffViewer (shown when consistency_flag=True)
  └── Side-by-side: Run 1 score vs Run 2 score per criterion
  └── Delta > 8 → row highlighted amber

Per-Criterion Controls
  └── [Accept] → use Run 1 score as-is
  └── [Edit] → instructor overrides score + adds comment
  └── [Reject] → marks criterion as re-score needed

Publish Gate
  └── All criteria must have an instructor action (Accept / Edit / Reject)
  └── Only then does "Publish Feedback" button enable
  └── PATCH /evaluations/{id}/review
  └── On publish: evaluation.status = PUBLISHED
                  notification sent to student
                  student results view shows published score

Keyboard Shortcuts (for high-throughput reviewing)
  └── A = Accept current criterion
  └── E = Edit current criterion
  └── N = Next criterion
```

---

## 11. Attendance Module — Daily Key System

### How the Daily Key Works

```
Teacher starts session → POST /attendance/sessions
  └── Type: ENTRY or EXIT
  └── Subject + Division scope

Teacher starts it → POST /attendance/sessions/{id}/start
  └── Backend generates 6-char key: [A-Z0-9]
  └── Key hashed with SHA-256 → stored in attendance_sessions.key_hash
  └── Plaintext key returned ONCE → teacher writes on board
  └── session.expires_at = started_at + 2 minutes
  └── session.is_active = True

Student / Teacher marks attendance → POST /attendance/mark
  Backend checks in order:
  1. Is user authenticated? (JWT valid)
  2. Is session active and not expired? (current_time < expires_at)
  3. Does hash(entered_key) == session.key_hash?
  4. Is user enrolled in this division (student) or assigned to this subject (teacher)?
  5. Has user already marked this session? (UNIQUE constraint on session + user)
  If all pass → attendance_records row: PRESENT, marked_at timestamp

After 2 minutes → session.is_active auto-expires
  └── Any attempt → rejected: "Attendance window closed"
```

### Two Sessions Per Day

```
ENTRY (morning)
  ├── Date: 2026-09-12
  ├── Valid: 09:00 → 09:02
  ├── Key: 8K4P7X
  └── Records: who marked + timestamp

EXIT (evening)
  ├── Date: 2026-09-12
  ├── Valid: 17:00 → 17:02
  ├── Key: 3M9QRZ
  └── Records: who marked + timestamp

Student daily record:
  Date     | Entry         | Exit
  12 Sep   | Present 09:01 | Present 17:01
  13 Sep   | Present 09:00 | Absent
  14 Sep   | Absent        | Absent
```

### Security Layers

- **Layer 1:** JWT auth — only registered institute users can submit
- **Layer 2:** 2-minute window — key sharing to someone outside college is time-useless
- **Layer 3:** One mark per session — no duplicate marking
- **Layer 4:** Division/assignment scoping — student in MCA-B cannot use MCA-A's key
- **Layer 5:** Device/session tracking — user_id + session_id + timestamp + device_info logged

### Attendance API Routes

```
POST   /attendance/sessions              Teacher creates session
POST   /attendance/sessions/{id}/start  Teacher starts (gets plaintext key once)
POST   /attendance/mark                 Student/Teacher marks attendance
GET    /attendance/sessions/{id}/status Live count of who marked
GET    /attendance/today                Today's sessions for my division
GET    /attendance/history              Historical records (filterable by date)
GET    /attendance/my-own               My own attendance history
```

---

## 12. Marks & Gradebook Module

### Mark Components (Teacher Configures Per Subject)

```
Example: DBMS (subject_id=10, teacher_id=5)

Component 1: Internal Test 1  | max=20 | weight=20% | type=internal
Component 2: Internal Test 2  | max=20 | weight=20% | type=internal
Component 3: Assignment        | max=10 | weight=10% | type=assignment
Component 4: Practical         | max=20 | weight=20% | type=practical
Component 5: External/Final    | max=70 | weight=30% | type=external
```

### Mark Entry (Teacher)

```
Gradebook page — spreadsheet style
  Student Name    | Int-1 | Int-2 | Assign | Prac | Ext | Semester %
  Rahul Sharma    |  18   |  16   |   9    |  17  |  58 |   83.6%
  Priya Mehta     |  15   |  14   |   8    |  15  |  52 |   76.2%

Validation:
  marks_obtained ≤ max_marks (server-side + client-side)

Audit:
  Every change → mark_changelog row (who changed, old value, new value, timestamp)
```

### Semester Calculation (`marks_engine.py`)

```python
subject_percentage = sum(component.marks_obtained / component.max_marks * component.weight_pct)

grade_scale = {
    ≥90: "O",   # Outstanding
    ≥80: "A+",
    ≥70: "A",
    ≥60: "B+",
    ≥50: "B",
    ≥40: "C",
    <40: "F"    # Fail
}
```

### Marks API Routes

```
POST   /marks/components              Teacher creates component
PUT    /marks/components/{id}         Teacher edits component
POST   /marks/entry                   Bulk mark entry
GET    /marks/mine                    Student: own marks all subjects
GET    /marks/mine/semester/{id}      Student: marks for one semester
GET    /marks/subject/{id}/summary    Teacher: class summary for subject
GET    /marks/analytics/subject/{id}  Teacher: distribution + stats
```

---

## 13. Notifications Module

### Triggers (automatic)

| Event | Who Gets Notified |
|---|---|
| Assignment created | All enrolled students in that subject/division |
| Submission queued | Student (own) |
| Evaluation published | Student (own) |
| Evaluation flagged | Instructor of that assignment |
| Marks entered (bulk) | Each student notified for own marks |
| Marks updated | Student (own) |

### Notification Object

```json
{
  "id": "notif_001",
  "user_id": "usr_101",
  "title": "Evaluation Published",
  "message": "Your Assignment 2 for DBMS has been evaluated. Score: 86/100",
  "type": "eval_published",
  "is_read": false,
  "link": "/student/results/sub_042",
  "created_at": "2026-09-12T10:30:00Z"
}
```

### FE: NotificationBell Component

```
Bell icon in every dashboard header
  └── Red badge: unread count
  └── Click → dropdown: last 10 notifications
  └── Click notification → navigate to linked page + mark read
  └── "Mark all as read" button
  └── "View all" → full NotificationList page
```

### Notification API Routes

```
GET    /notifications           List all (with unread_count in response)
PATCH  /notifications/{id}/read Mark one as read
PATCH  /notifications/read-all  Mark all as read
DELETE /notifications/{id}      Delete one
```

---

## 14. Performance Analytics Engine

### Composite Score Formula

```
Composite = (Attendance % × 0.20) + (Marks % × 0.50) + (Assignment % × 0.20) + (AI Eval % × 0.10)
```

### Classification

```
Composite ≥ 80 → Excellent
Composite 60–79 → Good
Composite < 60 → Needs Attention
```

### Flags (early academic alerts)

```
Attendance < 75%  → "Attendance Warning"
Marks < 40% in any subject → "Academic Risk"
Composite < 50%   → "Needs Immediate Attention"
Assignment submission rate < 50% → "Missing Submissions"
```

### Performance Analytics API Routes

```
GET /analytics/performance/student           Student: own composite
GET /analytics/performance/student/{id}      Teacher/HOD: one student's composite
GET /analytics/performance/class/{division}  Teacher: all students in division
GET /analytics/performance/institute         Admin/HOD: department/institute-wide
GET /analytics/performance/flagged           Teacher/HOD/Admin: flagged students list
```

---

## 15. Institute Hierarchy Module

### Hierarchy

```
Institution (tenant)
  └── Department (e.g. Computer Science)
        └── Course (e.g. MCA)
              └── Academic Year (e.g. 2025-2026)
                    └── Semester (e.g. Sem 1)
                          └── Division (e.g. MCA-A)
                                └── Subject (e.g. DBMS)
                                      └── Teacher Assignment (teacher → subject → division)
                                └── Student Enrollment (student → semester → division → roll_no)
```

### Institute Hierarchy API Routes

```
POST/GET/PUT/DELETE  /institute/departments
POST/GET/PUT/DELETE  /institute/courses
POST/GET/PUT/DELETE  /institute/academic-years
POST/GET/PUT/DELETE  /institute/semesters
POST/GET/PUT/DELETE  /institute/divisions
POST/GET/PUT/DELETE  /institute/subjects
POST/DELETE          /institute/teacher-subjects    Assign/remove teacher from subject+division
POST/DELETE          /institute/enrollments         Enroll/remove student from semester+division

All routes scoped to user.institution_id. HOD scoped to own department_id.
```

---

## 16. Database Schema Reference

```
institutions         id · name · domain · created_at

users                id · institution_id (FK) · department_id (FK, nullable) · role
                     email · name · password_hash · phone · roll_number · onboarded_at
                     email_verified_at (nullable) · totp_secret (nullable) · totp_enabled
                     is_active (soft delete) · avatar_url (data-URL, nullable)

departments          id · institution_id · name · code
courses              id · institution_id · department_id · name · code · duration_years
academic_years       id · institution_id · label · start_date · end_date
semesters            id · institution_id · course_id · academic_year_id · number · label
divisions            id · institution_id · semester_id · name
subjects             id · institution_id · semester_id · name · code · credits · subject_type

teacher_subjects     id · institution_id · teacher_id (FK users) · subject_id · division_id
                     UNIQUE(teacher_id, subject_id, division_id)

student_enrollments  id · institution_id · student_id (FK users) · semester_id · division_id · roll_number
                     UNIQUE(student_id, semester_id)

assignments          id · institution_id · subject_id · instructor_id · title · description · rubric_id · due_date

submissions          id · assignment_id · user_id · file_path · status (QUEUED/PROCESSING/DONE/FLAGGED)
                     submitted_at

rubrics              id · institution_id · name · assignment_type · version
rubric_criteria      id · rubric_id · name · weight · max_score · description · description_embedding vector(768)

evaluations          id · submission_id · rubric_version · status · final_score · consistency_flag
evaluation_runs      id · evaluation_id · run_number · temperature · groq_model · started_at · completed_at
feedback_items       id · evaluation_run_id · criteria_id · score · justification · rag_sources jsonb
human_reviews        id · evaluation_id · instructor_id · action (ACCEPT/EDIT/REJECT) · notes · reviewed_at

doc_chunks           id · submission_id · chunk_index · chunk_text · token_count
chunk_embeddings     id · chunk_id · embedding vector(768)

attendance_sessions  id · institution_id · subject_id · division_id · teacher_id · type (ENTRY/EXIT)
                     key_hash · validity_minutes · started_at · expires_at · is_active
                     UNIQUE: one ENTRY + one EXIT per subject+division per date

attendance_records   id · session_id · user_id · status (PRESENT) · marked_at · device_info
                     UNIQUE(session_id, user_id)

mark_components      id · institution_id · subject_id · teacher_id · name · max_marks · weight_pct · type
marks                id · student_id · component_id · marks_obtained
                     UNIQUE(student_id, component_id)
mark_changelog       id · mark_id · changed_by · old_value · new_value · changed_at

notifications        id · user_id · title · message · type · is_read · link · created_at

password_reset_tokens   id · institution_id · user_id · token_hash (SHA-256) · expires_at (60 min)
                        used_at (nullable, single-use) · created_at

email_verification_tokens id · institution_id · user_id · token_hash (SHA-256) · expires_at (24 h)
                        used_at (nullable, single-use) · created_at

notification_prefs   id · institution_id · user_id UNIQUE · email_enabled · inapp_enabled
                     eval_published · marks_entered · assignment_created · created_at · updated_at
```

---

## 17. API Routes Reference

### Auth
```
POST /auth/register         Register student/instructor/hod
POST /auth/login            Login → JWT (returns requires_2fa when TOTP enabled; optional totp_code)
POST /auth/logout           Clear token
GET  /auth/me               Profile (name, email_verified, onboarded_at, avatar_url, totp_enabled)
PATCH /auth/me              Update display name + avatar data-URL
POST /auth/change-password  Change password (verifies current)
DELETE /auth/me             Soft-delete account (is_active=false, blocks login/auth)
GET  /institutions          List institutions (for register dropdown)
```

### Auth — Password Reset (15A)
```
POST /auth/forgot-password  Issue reset token (always 200, dev_token in dev)
POST /auth/reset-password   Validate single-use token (60-min TTL) + set new password
```

### Auth — Email Verification (15B)
```
POST /auth/send-verification  Issue verification token for logged-in user (dev_token in dev)
GET  /auth/verify-email/{token}  Public: validate token (24-h TTL) → sets email_verified_at
```

### Auth — Onboarding (15E)
```
POST /auth/onboarding/complete  {division_id?, notifications_enabled?, email_enabled?}
                                → student enrolment + prefs + onboarded_at stamp
```

### Auth — 2FA TOTP (15F)
```
POST /auth/2fa/setup        Generate secret + otpauth URI (not enforced until verified)
POST /auth/2fa/verify       {code} → enables TOTP on the account
POST /auth/2fa/disable      {password} → clears secret, disables TOTP
```

### Account — Notification Preferences (15F)
```
GET  /account/preferences   Prefs or all-true defaults when no row exists
PUT  /account/preferences   Partial upsert (email/inapp/eval/marks/assignment flags)
```

### Admin — User Management (gap-fill, admin-only)
```
GET  /users                 Directory (?role=, ?q=, ?include_inactive=), institution-scoped
PATCH /users/{id}/status    {is_active} — self-change and cross-institution rejected
```

### Evaluations — Review Queue (gap-fill, staff)
```
GET  /evaluations/flagged?status=all|pending|done  Flagged evals + assignment/student/reviewed
```

### Marks — Changelog (gap-fill, staff)
```
GET  /marks/changelog?subject_id=&limit=  Audit entries (action, student, component, old→new, by)
```

### Attendance — Summary (gap-fill)
```
GET  /attendance/summary?user_id=  Per-subject present/total/pct over started sessions
```

### Assignments & Submissions
```
POST   /assignments                      Instructor: create assignment
GET    /assignments                      List (scoped by role: student sees own, instructor sees own)
GET    /assignments/{id}                 Detail
POST   /submissions/upload               Student: upload PDF/DOCX
GET    /submissions/mine                 Student: own submissions
GET    /submissions/{id}/stream          SSE status stream
GET    /submissions/{id}                 Detail
```

### Rubrics
```
POST   /rubrics                          Instructor: create rubric
GET    /rubrics                          List (institution-scoped)
GET    /rubrics/{id}                     Detail with criteria
PUT    /rubrics/{id}                     Update
DELETE /rubrics/{id}                     Delete
```

### Evaluations
```
GET    /evaluations/{id}                 Full eval with both runs + feedback
PATCH  /evaluations/{id}/review          Instructor: accept/edit/reject + publish
GET    /evaluations/flagged              Instructor: flagged queue
```

### Analytics (AI)
```
GET    /analytics/assignment/{id}        Score distribution, delta, P50/P95/P99
```

### Institute
```
(Full CRUD as listed in Module 15 above)
```

### Attendance
```
(As listed in Module 11 above)
```

### Marks
```
(As listed in Module 12 above)
```

### Notifications
```
(As listed in Module 13 above)
```

### Performance Analytics
```
(As listed in Module 14 above)
```

---

## 18. Frontend Pages Reference

| Page | Route | Role | Purpose |
|---|---|---|---|
| AuthPage | `/` | All | Login + Register tabs |
| StudentDashboard | `/student/dashboard` | Student | Main hub: attendance, subjects, assignments, notifications |
| MyAssignments | `/student/assignments` | Student | List + upload |
| SubmissionStatus | `/student/submissions/{id}` | Student | Live SSE status |
| ResultsView | `/student/results/{sub_id}` | Student | Published score + criteria |
| MarksView | `/student/marks` | Student | Subject marks + grade card |
| AttendancePanel | `/student/attendance` | Student | Mark key + history |
| PerformanceDashboard | `/student/performance` | Student | Composite + radar chart |
| TeacherDashboard | `/teacher/dashboard` | Instructor | Hub: reviews pending, flags, subjects |
| AssignmentManager | `/teacher/assignments` | Instructor | Create/edit assignments |
| RubricBuilder | `/teacher/rubrics` | Instructor | Criteria builder with live weight total |
| SubmissionsTable | `/teacher/submissions` | Instructor | All submissions per assignment |
| EvalView | `/teacher/eval/{id}` | Instructor | PDF + feedback + controls |
| AttendanceManager | `/teacher/attendance` | Instructor | Start sessions, show key, live count |
| Gradebook | `/teacher/gradebook` | Instructor | Spreadsheet-style marks entry |
| ClassPerformance | `/teacher/class-performance` | Instructor | Class stats + flagged list |
| Analytics | `/teacher/analytics` | Instructor | AI score distribution + consistency charts |
| HODDashboard | `/hod/dashboard` | HOD | Department overview |
| InstituteManagement | `/hod/institute` | HOD | 8-tab hierarchy management |
| DepartmentAnalytics | `/hod/analytics` | HOD | Dept-wide attendance/marks/AI |
| AdminDashboard | `/admin/dashboard` | Admin | Institute-wide overview |
| UserManagement | `/admin/users` | Admin | All users + role management |
| InstituteOverview | `/admin/analytics` | Admin | Cross-department analytics |
| NotificationList | `/notifications` | All | Full notification history |
| ForgotPasswordPage | state: `forgot` | Logged-out | Request reset link, dev token + continue in dev |
| ResetPasswordPage | state: `reset` | Logged-out | New password + strength meter, single-use token |
| VerifyEmailPage | state: `verify` (+ `?verify=` link) | All | Auto-verify email links; inbox + resend mode when signed in |
| LegalPage | state: `legal` | All | Terms / Privacy / Cookies with sidebar |
| HelpPage | state: `help` | All | Guides + search + FAQs + versioned changelog |
| OnboardingWizard | first-login gate | Logged-in | Division pick, notification opt-in, role-aware tour |
| ProfilePage | dashboard `profile` tab | Logged-in | Profile, security + 2FA, notification prefs, danger zone |
| UserManagement | dashboard `users` tab | Admin | Directory + search + deactivate/reactivate |
| ReviewQueue | teacher `review` tab | Instructor | Flagged queue, All/Pending/Done filter |
| TeacherOverview | teacher `overview` tab | Instructor | Review/flag/subject/inbox cards + activity |
| NotFoundPage | state: `notfound` | All | 404 with way back |
| ServerErrorPage | ErrorBoundary fallback | All | 500 with retry |
| MaintenancePage | `MAINTENANCE_MODE` flag | Logged-out | Maintenance notice |

---

## 19. Phased Build Status

| Phase | Module | Status |
|---|---|---|
| 0 | Prerequisites + Skeleton | ✅ DONE |
| 1 | Authentication | ✅ DONE |
| 2 | Student Portal | ✅ DONE |
| 3 | Rubrics & Assignment Management | ✅ DONE |
| 4 | AI Evaluation Engine | ✅ DONE |
| 5 | Human Review & Publish | ✅ DONE |
| 6 | Queue + Realtime SSE | ✅ DONE |
| 7 | Analytics (AI) | ✅ DONE |
| 8 | Security Hardening | ✅ DONE |
| 9 | Institute Hierarchy | ✅ DONE |
| 10 | Attendance — Daily Key System | ✅ DONE |
| 11 | Marks & Gradebook | ✅ DONE |
| 12 | Notifications | ✅ DONE |
| 13 | Performance Analytics Engine | ✅ DONE |
| 14 | Role Dashboards + Security Audit | ✅ DONE |
| 15A | Forgot / Reset Password | ✅ DONE |
| 15B | Email Verification | ✅ DONE |
| 15C | Error Pages (404, 500, maintenance) | ✅ DONE |
| 15D | Legal Pages (Terms, Privacy, Cookies) | ✅ DONE |
| 15E | Onboarding Wizard | ✅ DONE |
| 15F | Profile / Settings / 2FA | ✅ DONE |
| 15G | Help / Docs / Changelog | ✅ DONE |

**Test count:** 95 backend tests green (53 core + 30 Phase-15 + 12 gap-fill: 5 admin users, 3 flagged queue, 4 changelog/summary) · Frontend build green

### Post-15 Gap-fill (2026-09-17) [DONE] — no migration, existing tables only
- **Due dates:** `GET /assignments` list/detail/create now include `due_date`; teacher create form has a date picker; student cards show countdown (Due inXd / Due today / Overdue).
- **Review queue:** `GET /evaluations/flagged?status=all|pending|done` (staff, defined before `/{evaluation_id}`); teacher Review Queue tab with filter + Open-review into EvalView.
- **Admin users:** `GET /users` (admin, role + text filter, inactive opt-in) + `PATCH /users/{id}/status` (self-guard, cross-institution 404); Users tab with search + deactivate/reactivate; health card (API status + role counts) on admin overview.
- **Teacher self-attendance:** backend already allowed key self-marking for assigned pairs — new "Mark my own attendance" card in the attendance tab.
- **Teacher overview:** default Overview tab (pending reviews, flagged students, my subjects, unread → each jumps to its tab) + recent activity from notifications.
- **Changelog viewer:** `GET /marks/changelog?subject_id=&limit=` (staff, action/student/component/old→new/changed-by); audit section in Gradebook, refreshed on save.
- **Attendance summary:** `GET /attendance/summary?user_id=` (self default; students self-only) → per-subject present/total/pct over started sessions; rollup cards in AttendancePanel + data for subject cards.
- **Student subject cards:** overview joins enrolments + teacher-subjects + marks% + attendance% (subject, teacher, division, both scores).

---

## 20. Commands Reference (F: only, Windows PowerShell)

```powershell
# API server (Terminal 1 — keep running)
# Run from: F:\GradeForge\backend
F:\GradeForge\venv\Scripts\python.exe -m uvicorn app.main:app --port 8000 --reload

# Frontend dev server (Terminal 2)
# Run from: F:\GradeForge\frontend
npm run dev
# Open: http://localhost:5173 (NOT 127.0.0.1 — CORS)

# Run all tests (server NOT needed)
# Run from: F:\GradeForge\backend
F:\GradeForge\venv\Scripts\python.exe -m pytest tests -q

# Alembic migrations
F:\GradeForge\venv\Scripts\python.exe -m alembic revision --autogenerate -m "message"
F:\GradeForge\venv\Scripts\python.exe -m alembic upgrade head

# API calls — use Invoke-RestMethod, NOT curl.exe (Windows curl mangles JSON quotes)

# Frontend build (check for errors)
# Run from: F:\GradeForge\frontend
npm run build
```

---

*GradeForge · AI-Powered Academic Evaluation & Institute Management System*
*Plan consolidated 2026-09-16 · Based on TerrierTA_Blueprint.md + Institute Management expansion*
*Stack: FastAPI · LangGraph · Groq Llama-3.3-70b · SentenceTransformers · PostgreSQL · React 18 + TS + Vite + Tailwind*
