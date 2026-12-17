"""
Gopa Gym Business Intelligence & ML Worker (FastAPI — Render Ready)
Meniru pola `members-analytics/app.py`, menyimpan ke `dashboard_analytics` baris `id = 2`
agar tidak pernah menimpa `id = 1` milik Member Analytics.
"""

import json
import os
import re
from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException
from sqlalchemy import create_engine, text

from gopa_gym_bi_ml import run_bi_pipeline

load_dotenv()

app = FastAPI(title="Gopa Gym Business Intelligence & ML Service")

DATABASE_URL = os.getenv("DATABASE_URL")
WEBHOOK_SECRET = os.getenv("WEBHOOK_SECRET", "")
BI_ROW_ID = 2  # id = 1 milik members-analytics; id = 2 khusus Business Intelligence


def save_bi_payload_to_supabase(payload: dict):
    """Menyimpan hasil JSON BI ke tabel public.dashboard_analytics (UPSERT id = 2)."""
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL belum diatur di environment variables.")
    clean_url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", DATABASE_URL)
    engine = create_engine(clean_url, pool_pre_ping=True)

    upsert_sql = text("""
        INSERT INTO public.dashboard_analytics (id, updated_at, payload)
        VALUES (:row_id, NOW(), CAST(:payload AS jsonb))
        ON CONFLICT (id)
        DO UPDATE SET
            updated_at = EXCLUDED.updated_at,
            payload = EXCLUDED.payload;
    """)

    with engine.begin() as conn:
        conn.execute(upsert_sql, {"row_id": BI_ROW_ID, "payload": json.dumps(payload, ensure_ascii=False)})


def execute_recalculation_job():
    try:
        payload = run_bi_pipeline(db_url=DATABASE_URL)
        save_bi_payload_to_supabase(payload)
        print(f"[SUCCESS] dashboard_analytics (id={BI_ROW_ID}) berhasil diperbarui.")
    except Exception as e:
        print(f"[ERROR] Gagal memperbarui dashboard_analytics (id={BI_ROW_ID}): {e}")


@app.get("/")
def health_check():
    return {
        "status": "online",
        "service": "Gopa Gym Business Intelligence & ML Worker",
        "target_row_id": BI_ROW_ID,
        "db_configured": bool(DATABASE_URL),
    }


@app.post("/webhook/recalculate-bi")
def webhook_recalculate_bi(
    background_tasks: BackgroundTasks,
    x_webhook_secret: str | None = Header(default=None),
):
    if WEBHOOK_SECRET and x_webhook_secret != WEBHOOK_SECRET:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")

    background_tasks.add_task(execute_recalculation_job)
    return {
        "status": "accepted",
        "target_row_id": BI_ROW_ID,
        "message": "Proses analisis BI & retraining ML dijadwalkan di latar belakang.",
    }


@app.post("/recalculate-bi/sync")
def recalculate_bi_sync(x_webhook_secret: str | None = Header(default=None)):
    """Trigger manual sinkron untuk pengisian awal baris id = 2."""
    if WEBHOOK_SECRET and x_webhook_secret != WEBHOOK_SECRET:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")
    payload = run_bi_pipeline(db_url=DATABASE_URL)
    save_bi_payload_to_supabase(payload)
    return {
        "status": "success",
        "target_row_id": BI_ROW_ID,
        "updated_at": payload["updated_at"],
        "target_month": payload["ml_forecast"]["target_month"],
        "predicted_next_month_revenue": payload["ml_forecast"]["predicted_next_month_revenue"],
    }
