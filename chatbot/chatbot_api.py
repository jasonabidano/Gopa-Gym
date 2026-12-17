"""HTTP API chatbot Gopa Gym (FastAPI).

Jalankan dari folder chatbot (conda env ml-dl):

    uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload

Model IndoBERT diambil dari Hugging Face (`CHATBOT_MODEL_NAME`) dan dimuat
sekali saat import, bukan per request. Repo private: set `HF_TOKEN`.
"""

import logging
import os
import random
import re
import time
import uuid
from pathlib import Path

import torch
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from pydantic import BaseModel
from transformers import AutoModelForSequenceClassification, AutoTokenizer

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
BACKUP_GEMINI_API_KEY = os.getenv("BACKUP_GEMINI_API_KEY")
MODEL_ID = os.getenv("GEMINI_MODEL_ID", "gemini-3.5-flash-lite")
CONFIDENCE_THRESHOLD = 0.5
KB_PATH = Path("gopa_gym_knowledge_base.md")
MAX_MESSAGE_CHARS = 500
SESSION_TTL_SECONDS = 30 * 60  # 30 menit
logger = logging.getLogger(__name__)


class GeminiServiceError(RuntimeError):
    """Raised when Gemini is unavailable with all configured API keys."""


# Repo HF: isi kanal model fine-tuned + tokenizer. Folder lokal juga bisa
# diset dengan path absolut (mis. models/Transformers/indobert_intent).
MODEL_NAME = os.getenv("CHATBOT_MODEL_NAME", "kabomba/gopa-gym-indobert-intent")

indobert_tokenizer = AutoTokenizer.from_pretrained(
    MODEL_NAME, token=os.getenv("HF_TOKEN") or None
)
indobert_model = AutoModelForSequenceClassification.from_pretrained(
    MODEL_NAME, token=os.getenv("HF_TOKEN") or None
)

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
indobert_model.to(device)
indobert_model.eval()

print(f"Model berhasil dimuat dari: {MODEL_NAME}")
print(f"Device: {device}")


def prediksi_intent(teks: str) -> tuple[str, float]:
    """Prediksi intent dan probabilitas dari satu teks."""
    inputs = indobert_tokenizer(
        teks,
        padding=True,
        truncation=True,
        max_length=128,
        return_tensors="pt",
    ).to(device)

    with torch.inference_mode():
        outputs = indobert_model(**inputs)
        probabilities = torch.softmax(outputs.logits, dim=-1)

    confidence, predicted_id = probabilities.max(dim=-1)
    intent_id = int(predicted_id.item())
    intent = indobert_model.config.id2label[intent_id]

    return intent, float(confidence.item())


def parse_knowledge_base(path: Path) -> dict[str, str]:
    """Parse Markdown menjadi mapping intent -> section terkait."""
    if not path.exists():
        return {}

    text = path.read_text(encoding="utf-8")
    pattern = re.compile(r"^# Intent:\s*(.+?)\s*$", re.MULTILINE)
    matches = list(pattern.finditer(text))
    knowledge: dict[str, str] = {}

    for index, match in enumerate(matches):
        intent = match.group(1).replace("\\", "").strip()
        start = match.end()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
        knowledge[intent] = text[start:end].replace("\\", "").strip()

    return knowledge


TEMPLATE_RESPONSES = {
    "sapaan": (
        "Halo, selamat datang di layanan asisten virtual Gopa Gym! "
        "Ada yang bisa saya bantu terkait harga paket, jam buka, fasilitas, "
        "suplemen, atau rekomendasi program latihan?"
    ),
    "di_luar_topik": (
        "Maaf, saya adalah asisten virtual khusus untuk Gopa Gym, jadi saya belum "
        "bisa membantu pertanyaan di luar topik kebugaran dan keanggotaan gym."
    ),
    "keluhan": (
        "Maaf atas ketidaknyamanan yang Anda alami. Silakan sampaikan detail kendala "
        "Anda, laporan akan diteruskan ke Staff atau Owner Gopa Gym. Untuk kendala "
        "mendesak, hubungi WhatsApp Admin/Owner di +62 878-5392-6316."
    ),
}


KNOWLEDGE_INTENTS = {
    "cek_membership",
    "daftar_member",
    "info_fasilitas",
    "info_harga_paket",
    "info_lokasi_jam_buka",
    "info_member_wanita",
    "info_suplemen",
    "jam_ramai",
    "minta_rekomendasi",
    "perpanjang_member",
    "tanya_diet_kesehatan",
}

RECOMMENDATION_SLOTS = (
    "tinggi_cm",
    "berat_kg",
    "usia",
    "frekuensi_minggu",
    "tujuan",
    "cedera",
)

RECOMMENDATION_QUESTIONS = {
    "tinggi_cm": (
        "Kalo boleh tahu, tinggi badan kamu berapa cm? 😊",
        "Boleh bantu isi tinggi badan kamu dalam cm? 😊",
        "Untuk membuat program yang pas, tinggi badan kamu sekarang berapa cm?",
    ),
    "berat_kg": (
        "Berapa berat badan kamu saat ini dalam kg?",
        "Boleh tahu berat badan kamu dalam kg?",
        "Mari kita lanjutkan, berat badan kamu sekarang berapa kg? ⚖️",
    ),
    "usia": (
        "Usia kamu sekarang berapa tahun?",
        "Boleh tahu, umur kamu saat ini berapa tahun? 🎂",
        "Untuk menyesuaikan intensitas latihan, usia kamu berapa tahun?",
    ),
    "frekuensi_minggu": (
        "Dalam satu minggu, berapa kali kamu biasanya berolahraga?",
        "Seberapa rutin kamu latihan dalam seminggu? Sebutkan 1 sampai 7 kali ya 💪",
        "Kira-kira berapa kali kamu bisa latihan dalam satu minggu?",
    ),
    "tujuan": (
        "Apa tujuan utama latihan kamu? Menurunkan berat, membentuk otot, atau menjaga kebugaran? 🎯",
        "Ada target khusus yang ingin dicapai dari latihan ini? Misalnya turun berat atau tambah otot.",
        "Kalau boleh tahu, hasil latihan yang kamu harapkan seperti apa?",
    ),
    "cedera": (
        "Apakah kamu punya riwayat cedera atau kondisi medis yang perlu diperhatikan? Jika tidak ada, jawab 'tidak ada' ya.",
        "Ada bagian tubuh yang pernah cedera atau kondisi kesehatan tertentu yang perlu kami hindari? Kalau aman, jawab 'tidak ada'.",
        "Terakhir, apakah ada cedera atau kondisi medis yang perlu diperhatikan saat latihan? 💛",
    ),
}


def recommendation_question(slot: str) -> str:
    """Pilih variasi pertanyaan hangat untuk satu slot."""
    return random.choice(RECOMMENDATION_QUESTIONS[slot])


def jawaban_gemini(teks_user: str, intent: str, context: str) -> str:
    """Jawab hanya dengan konteks satu intent dari knowledge base."""
    prompt = f"""
Anda adalah asisten virtual khusus Gopa Gym.
Jawab pertanyaan user menggunakan hanya KONTEKS berikut.
Jangan menambahkan fakta di luar konteks.
Gunakan bahasa Indonesia yang sopan, ringkas, dan natural.
Jika konteks tidak cukup, nyatakan dengan jujur.
Format jawaban: teks polos tanpa markdown (jangan pakai **, *, atau #).
Untuk daftar, tulis satu item per baris diawali "- ".
Langsung ke jawaban tanpa kalimat pembuka seperti "Halo" atau "Berikut adalah".
Maksimal 10 baris.

INTENT:
{intent}

KONTEKS:
{context}

PERTANYAAN USER:
{teks_user}
"""

    configured_keys = []
    if GEMINI_API_KEY:
        configured_keys.append(("primary", GEMINI_API_KEY))
    if BACKUP_GEMINI_API_KEY and BACKUP_GEMINI_API_KEY != GEMINI_API_KEY:
        configured_keys.append(("backup", BACKUP_GEMINI_API_KEY))
    if not configured_keys:
        raise GeminiServiceError(
            "Layanan jawaban AI belum dikonfigurasi. Silakan hubungi pengelola."
        )

    last_error = None
    for key_name, api_key in configured_keys:
        try:
            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model=MODEL_ID,
                contents=prompt,
            )
            if not response.text:
                raise RuntimeError("Gemini tidak menghasilkan teks jawaban")
            return response.text.strip()
        except Exception as exc:
            last_error = exc
            logger.warning(
                "Gemini generation failed with %s API key (%s)",
                key_name,
                type(exc).__name__,
            )

    raise GeminiServiceError(
        "Layanan jawaban AI sedang tidak tersedia. Silakan coba lagi nanti."
    ) from last_error


def parse_number(teks: str) -> float | None:
    """Ambil angka pertama dari jawaban user."""
    match = re.search(r"\d+(?:[.,]\d+)?", teks)
    if not match:
        return None
    return float(match.group().replace(",", "."))


def next_empty_slot(data: dict) -> str | None:
    return next((slot for slot in RECOMMENDATION_SLOTS if slot not in data), None)


def collect_recommendation_slot(state: dict, teks: str, knowledge: dict[str, str]) -> str:
    """Isi satu slot rekomendasi, atau semua slot jika informasi sudah lengkap."""
    if teks.strip().lower() in {"batal", "cancel", "keluar"}:
        state.clear()
        return "Pengisian rekomendasi dibatalkan."

    if state["current_slot"] is None:
        return generate_recommendation(state, knowledge)

    slot = state["current_slot"]

    if slot in {"tinggi_cm", "berat_kg", "usia", "frekuensi_minggu"}:
        value = parse_number(teks)
        if value is None:
            return f"Jawaban belum sesuai format. {recommendation_question(slot)}"

        if slot == "tinggi_cm" and not 100 <= value <= 250:
            return "Tinggi badan tampaknya tidak wajar. Masukkan tinggi dalam rentang 100-250 cm."
        if slot == "berat_kg" and not 30 <= value <= 300:
            return "Berat badan tampaknya tidak wajar. Masukkan berat dalam rentang 30-300 kg."
        if slot == "usia" and not 10 <= value <= 100:
            return "Usia tampaknya tidak wajar. Masukkan usia dalam rentang 10-100 tahun."
        if slot == "frekuensi_minggu" and not 1 <= value <= 7:
            return "Masukkan frekuensi latihan dari 1 sampai 7 kali per minggu."

        state["data"][slot] = int(value) if slot in {"usia", "frekuensi_minggu"} else value
    else:
        cleaned = teks.strip()
        if not cleaned:
            return recommendation_question(slot)
        state["data"][slot] = cleaned

    state["current_slot"] = next_empty_slot(state["data"])
    if state["current_slot"]:
        return recommendation_question(state["current_slot"])

    return generate_recommendation(state, knowledge)


def generate_recommendation(state: dict, knowledge: dict[str, str]) -> str:
    """Generate from completed recommendation data, retaining it if Gemini fails."""
    data = state["data"]
    tinggi_m = data["tinggi_cm"] / 100
    bmi = data["berat_kg"] / (tinggi_m * tinggi_m)

    if bmi < 18.5:
        kategori_bmi = "kurang berat badan"
    elif bmi < 25:
        kategori_bmi = "normal"
    elif bmi < 30:
        kategori_bmi = "kelebihan berat badan"
    else:
        kategori_bmi = "obesitas"

    kb_context = knowledge.get("minta_rekomendasi", "")
    context = (
        f"{kb_context}\n\nDATA USER:\n"
        f"Tinggi: {data['tinggi_cm']} cm\n"
        f"Berat: {data['berat_kg']} kg\n"
        f"Usia: {data['usia']} tahun\n"
        f"Frekuensi latihan: {data['frekuensi_minggu']} kali/minggu\n"
        f"Tujuan: {data['tujuan']}\n"
        f"Riwayat cedera/kondisi: {data['cedera']}\n"
        f"BMI: {bmi:.1f} ({kategori_bmi})"
    )

    jawaban = jawaban_gemini(
        "Buatkan rekomendasi program latihan yang aman dan sesuai data saya.",
        "minta_rekomendasi",
        context,
    )
    state.clear()
    return jawaban


# Kata/kondisi yang menaikkan ambang: jawab template medis, jangan kirim ke Gemini.
MEDICALLY_SENSITIVE = re.compile(
    r"\b(obesitas|obesitas morbid|jantung|penyakit jantung|hipertensi berat|pasca operasi|pasca-operasi|"
    r"kanker|diabetes|stroke| epilepsi|nyeri akut|gangguan jantung)\b",
    re.IGNORECASE,
)

TEMPLATE_MEDIS = (
    "Untuk kondisi kesehatan yang sedang sakit atau pasca-operasi/cedera berat, saya tidak "
    "bisa memberi rencana latihan pribadi lewat chat. Silakan konsultasi ke dokter atau "
    "tenaga medis terlebih dahulu, lalu baru mulai latihan dengan intensitas rendah. "
    "Kalau mau tetap bertanya soal paket/jam buka/fasilitas, saya siap bantu."
)


def route_chat(teks_user: str, knowledge: dict[str, str], recommendation_state: dict) -> dict:
    """Prediksi intent, pilih jalur, lalu buat jawaban.

    `recommendation_state` diisi/dikosongkan di sini (per-session di web API).
    """
    if recommendation_state:
        jawaban = collect_recommendation_slot(recommendation_state, teks_user, knowledge)
        intent = "minta_rekomendasi"
        confidence = 1.0
        return {
            "intent": intent,
            "confidence": confidence,
            "jawaban": jawaban,
        }

    if MEDICALLY_SENSITIVE.search(teks_user):
        return {
            "intent": "tanya_diet_kesehatan",
            "confidence": 1.0,
            "jawaban": TEMPLATE_MEDIS,
        }

    intent, confidence = prediksi_intent(teks_user)

    if confidence < CONFIDENCE_THRESHOLD:
        jawaban = (
            "Maaf, saya belum yakin maksud pertanyaan Anda. Silakan pilih: "
            "paket member, jam buka, fasilitas, suplemen, atau program latihan."
        )
    elif intent in TEMPLATE_RESPONSES:
        jawaban = TEMPLATE_RESPONSES[intent]
    elif intent == "minta_rekomendasi":
        recommendation_state.update({
            "data": {},
            "current_slot": "tinggi_cm",
        })
        jawaban = recommendation_question("tinggi_cm")
    elif intent in KNOWLEDGE_INTENTS:
        context = knowledge.get(intent)
        if context:
            jawaban = jawaban_gemini(teks_user, intent, context)
        else:
            jawaban = "Maaf, informasi untuk pertanyaan ini belum tersedia di database saya."
    else:
        jawaban = (
            "Maaf, saya belum bisa memproses pertanyaan itu. Silakan pilih topik "
            "seputar Gopa Gym."
        )

    return {
        "intent": intent,
        "confidence": confidence,
        "jawaban": jawaban,
    }


knowledge_base = parse_knowledge_base(KB_PATH)

app = FastAPI(title="Gopa Gym Chatbot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CHATBOT_CORS_ORIGINS", "*").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# ponytail: state per session di memori proses. Cukup untuk 1 worker.
# Kalau mau multi-worker/restart-safe, pindah ke Redis atau client-side state token.
sessions: dict[str, dict] = {}  # session_id -> {"state": dict, "touched": float}


def _session_state(session_id: str) -> dict:
    now = time.time()
    expired = [sid for sid, s in sessions.items() if now - s["touched"] > SESSION_TTL_SECONDS]
    for sid in expired:
        sessions.pop(sid, None)

    entry = sessions.setdefault(session_id, {"state": {}, "touched": now})
    entry["touched"] = now
    return entry["state"]


class ChatRequest(BaseModel):
    message: str
    session_id: str | None = None


class ChatResponse(BaseModel):
    session_id: str
    intent: str
    confidence: float
    jawaban: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest) -> ChatResponse:
    session_id = req.session_id or uuid.uuid4().hex
    text = req.message.strip()

    if not text:
        return ChatResponse(
            session_id=session_id,
            intent="",
            confidence=0.0,
            jawaban="Pesan tidak boleh kosong. Silakan tanyakan seputar Gopa Gym.",
        )

    if len(text) > MAX_MESSAGE_CHARS:
        return ChatResponse(
            session_id=session_id,
            intent="",
            confidence=0.0,
            jawaban=f"Pesan terlalu panjang (maks {MAX_MESSAGE_CHARS} karakter). "
            "Silakan ringkas pertanyaan Anda.",
        )

    try:
        hasil = route_chat(text, knowledge_base, _session_state(session_id))
    except GeminiServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return ChatResponse(session_id=session_id, **hasil)
