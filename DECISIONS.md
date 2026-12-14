# DECISIONS

- P0: Login has no role tabs; backend ignores optional `role` param (compat) and returns user role. App redirects via `/auth/me`.
- P0: Approval modelled as `users.approval_status` (pending/approved/rejected, default approved); `is_active` kept solely as deactivation flag.
- P0: Register resolves institution by preferring "DMSM University" (oldest-row fallback broke approvals when test institutions existed).
- P0: Course.wing backfilled to `ug` where null, then NOT NULL server_default `ug`; Junior cutoffs stay 75/60/50/35 in `GRADE_CUT_OFFS_JUNIOR`, label "Pass" (not "Pass Class").
- P0: hod.com@dmsm.edu skipped — no Commerce department exists in seed data (hod.jc created under Junior College dept).
- P1: Result analysis skips subjects with no weighted components (they would otherwise count as artificial 0% failures).
- P1: Seeded demo subjects with component weights summing to 100 were published so student views render; others stay unpublished.
- P2: QR token = `session_id.window.hmac_sha256` (20s windows, current+previous accepted); secret from `ATTENDANCE_QR_SECRET` falling back to `SECRET_KEY`.
- P2: Manual attendance audit = AttendanceRecord row (method=manual + reason column); no separate audit table until P9.
- P2: Suspicious-device threshold = same device_hash used by >= 3 students in one session.
- P2: QR rate limit = in-memory 10 attempts/minute/user (429) — move to shared store if multi-worker.
- Pipeline: re-evaluation reuses existing Evaluation row (clears runs/reviews/chunks) to avoid unique-violation vs upload auto-eval.
- P3: Progress PDF includes published marks only; composite section reuses performance._student_inputs (all-subjects engine), marks table itself is publish-gated.
- P3: Public verify returns status enum (valid/revoked/expired/not_found); expired is distinct from revoked. Masked name = first name + last initial.
- P3: Frontend verify page reachable at /verify/{code} (and ?doc=) within the state-based shell; Vite SPA fallback serves it.
- P4: Alert email channel row per student-alert represents all recipient digests for that alert; status sent if any digest delivered (detail.recipients lists kinds).
- P4: Scheduler off unless ALERTS_ENABLED; manual run-now works regardless. Dry-run default true.
- P5: Batch year derived from AcademicYear.end_date + remaining programme years by semester number.
- P5: tp_officer created only by seed/admin (never public register); seed_placement boosts ug1/pg1 published marks+attendance so eligible lists populate.
- Recovery note: backend/ was wiped twice by a test teardown rmtree(Path("x.pdf").parent) == rmtree(".") in test_p6 cross-inst wipe; guarded to absolute paths only (also P5 resumes). Code restored from git + reapplied patches; snapshot zip in backups/ refreshed after P7.
- C: temp helper scripts were used for one-off patches (env pre-approved temp dir); removed 2026-12-12, all project work stays under F:\GradeForge (restore scripts now in backups/restore-scripts/).
- seed_demo_data.py (untracked, pre-session) was lost in the first wipe and not recreated verbatim; demo DB data itself is intact in Postgres. Rebuild that script if a fresh-DB demo seed is needed.

- P8: react-router-dom v6 migration; dashboards keep tab state synced to URL via useUrlTab (deep links /student/results/:id, /teacher/eval/:id); session persisted (zustand persist) so refresh keeps deep links.
- P8: Approvals is a shared page (admin all / HOD own-department instructors via GET /users/pending + scoped PATCH approval); teacher Attendance Export tab reuses AttendanceHistory CSV endpoint.
- P9: password policy 8+ letters+digits on register/reset/change (login untouched); in-process sliding-window rate limits login 20/min per email, register 60/min per IP, forgot 10/min per email (QR + public verify pre-existed).
- P9: uniform JSON error shape + X-Request-ID middleware; /health does a real SELECT 1 (503 degraded); OpenAPI tags/summaries polished centrally in main.py.
- P9: evaluation failures land on FAILED with failure_reason (runner + sync evaluate path); POST /submissions/{id}/retry requeues FAILED only; uploads check extension+signature, 10MB cap, random stored names + original_filename display.
- P9: audit_log actor SET NULL / institution CASCADE so the trail survives account/institution removal (test teardowns hard-delete fixtures).
- P9: Docker (backend + frontend/nginx) + compose with Postgres; UPLOAD_ROOT env-configurable (default F:\GradeForge\uploads); ENVIRONMENT=production restricts CORS to ALLOWED_ORIGINS.
- P9: ruff CI gate scoped to syntax/undefined-name rules (backend/ruff.toml); full style cleanup deferred.

- Fresh-clone fix: historical migrations made SQLite-safe (002 view DROP+CREATE, 003 guarded tables + batch FK, 006 batch FK with view recreate, p0 batch alter_column); alembic upgrade head + seed_dmsm now verified on an empty SQLite DB.
- Uploads centralized in app/core/uploads.py (signature sniff, size caps, random names) adopted by submissions/services/placement/helpdesk.
- Audit: evaluation_publish written on both publish paths; PATCH /users/{id}/role (admin, audited) added; /auth/me enriched with roll_number/department/programme/division for ProfileBox.
- Coverage: services 88% measured over combined relevant suites (marks/alerts/pipeline/placement/reports/attendance/audit tests).
- E2E: frontend/scripts/smoke.mjs (playwright-core, browser cached under .cache/playwright on F:) boots stack, logs in all 5 demo roles, clicks every sidebar item, checks deep links; screenshots in frontend/screenshots/.
