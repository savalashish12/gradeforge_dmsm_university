"""Celery application configuration (Phase 6 / Blueprint parity).

Allows running Celery workers via:
    celery -A app.tasks.celery_app worker --concurrency=8 --loglevel=info
"""
import os
from celery import Celery

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "GradeForge",
    broker=REDIS_URL,
    backend=REDIS_URL,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def celery_eval_task(self, submission_id: str):
    from app.tasks.runner import eval_task
    try:
        return eval_task(submission_id)
    except Exception as exc:
        raise self.retry(exc=exc, countdown=60 * (self.request.retries + 1))


@celery_app.task
def celery_batch_eval_task(assignment_id: str):
    from app.tasks.runner import batch_eval_task
    return batch_eval_task(assignment_id)
