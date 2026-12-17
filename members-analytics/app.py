import json
import os
import re
from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException
from sqlalchemy import create_engine, text
from pipeline import run_full_pipeline

load_dotenv()

app = FastAPI(title="Gopa Gym Analytics & ML Service")

DATABASE_URL = os.getenv("DATABASE_URL")
WEBHOOK_SECRET = os.getenv("WEBHOOK_SECRET", "")


def save_payload_to_supabase(payload: dict):
    """Menyimpan hasil JSON ke tabel dashboard_analytics (UPSERT id = 1)."""
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL belum diatur di environment variables.")
    clean_url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", DATABASE_URL)
    engine = create_engine(clean_url, pool_pre_ping=True)

    upsert_sql = text("""
        INSERT INTO dashboard_analytics (id, updated_at, payload)
        VALUES (1, NOW(), CAST(:payload AS jsonb))
        ON CONFLICT (id)
        DO UPDATE SET
            updated_at = EXCLUDED.updated_at,
            payload = EXCLUDED.payload;
    """)

    with engine.begin() as conn:
        conn.execute(upsert_sql, {"payload": json.dumps(payload)})


def execute_recalculation_job():
    try:
        payload = run_full_pipeline(db_url=DATABASE_URL)
        save_payload_to_supabase(payload)
        print("[SUCCESS] dashboard_analytics berhasil diperbarui.")
    except Exception as e:
        print(f"[ERROR] Gagal memperbarui dashboard_analytics: {e}")


@app.get("/")
def health_check():
    return {
        "status": "online",
        "service": "Gopa Gym Data Science & ML Worker",
        "db_configured": bool(DATABASE_URL),
    }


@app.post("/webhook/recalculate")
def webhook_recalculate(
    background_tasks: BackgroundTasks,
    x_webhook_secret: str | None = Header(default=None),
):
    if WEBHOOK_SECRET and x_webhook_secret != WEBHOOK_SECRET:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")

    background_tasks.add_task(execute_recalculation_job)
    return {
        "status": "accepted",
        "message": "Proses analisis & retraining ML dijadwalkan di latar belakang.",
    }
