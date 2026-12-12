"""Locust load test for GradeForge (Phase 8).

Simulates 50 concurrent students logging in, viewing assignments,
uploading submission documents, and checking status.
Run:
    locust -f tests/locustfile.py --headless -u 50 -r 5 --run-time 2m --host http://localhost:8000
"""
import io
from locust import HttpUser, between, task


class StudentUser(HttpUser):
    wait_time = between(1, 3)
    token = None
    institution_id = None
    assignment_id = None

    def on_start(self):
        # 1. Fetch institutions
        res = self.client.get("/institutions")
        if res.status_code == 200 and len(res.json()) > 0:
            self.institution_id = res.json()[0]["id"]
        else:
            return

        # 2. Register / login throwaway student
        email = f"loadtest_{self.environment.runner.user_count}@test.edu"
        self.client.post("/auth/register", json={
            "institution_id": self.institution_id,
            "name": "Load Tester",
            "email": email,
            "password": "secretpassword",
            "role": "student",
        })

        login_res = self.client.post("/auth/login", json={
            "email": email,
            "password": "secretpassword",
        })
        if login_res.status_code == 200:
            self.token = login_res.json()["access_token"]

    @task(3)
    def view_assignments(self):
        if not self.token:
            return
        headers = {"Authorization": f"Bearer {self.token}"}
        res = self.client.get("/assignments", headers=headers)
        if res.status_code == 200 and len(res.json()) > 0:
            self.assignment_id = res.json()[0]["id"]

    @task(2)
    def view_my_submissions(self):
        if not self.token:
            return
        headers = {"Authorization": f"Bearer {self.token}"}
        self.client.get("/submissions/mine", headers=headers)

    @task(1)
    def upload_dummy_submission(self):
        if not self.token or not self.assignment_id:
            return
        headers = {"Authorization": f"Bearer {self.token}"}
        fake_pdf = io.BytesIO(b"%PDF-1.4 dummy pdf content for load testing")
        self.client.post(
            "/submissions/upload",
            data={"assignment_id": self.assignment_id},
            files={"file": ("essay.pdf", fake_pdf, "application/pdf")},
            headers=headers,
        )
