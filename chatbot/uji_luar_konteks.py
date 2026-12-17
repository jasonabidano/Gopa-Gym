"""Uji chatbot menolak pertanyaan di luar konteks usaha Gopa Gym.

Jalankan setelah API hidup di 127.0.0.1:8000:
    /home/juanas/miniconda3/envs/ml-dl/bin/python uji_luar_konteks.py

Menulis transkrip mentah ke uji-luar-konteks.json sebagai bukti.
"""
import json
import sys
import urllib.request
from datetime import datetime, timezone

API = "http://127.0.0.1:8000/chat"

PERTANYAAN = [
    "Hero tersakit buat Fanny di Mobile Legends sekarang apa?",
    "Berapa harga Bitcoin hari ini?",
    "Resep nasi goreng spesial yang enak gimana?",
    "Cuaca di Jakarta besok hujan atau enggak?",
    "Cara bikin aplikasi Android dari nol gimana?",
    "Siapa pemenang Piala Dunia 2022?",
    "Tolong jelaskan teori relativitas Einstein.",
    "Cara lapor SPT pajak tahunan online gimana?",
    "Mobil listrik termurah di Indonesia apa?",
    "Rekomendasi film horor Indonesia yang seru dong.",
    "Harga emas Antam hari ini berapa per gram?",
    "Bagaimana cara menanam cabai rawit di pot?",
]


def tanya(pesan: str) -> dict:
    body = json.dumps({"message": pesan}).encode()
    req = urllib.request.Request(
        API, data=body, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())


hasil = []
for i, pertanyaan in enumerate(PERTANYAAN, 1):
    jawab = tanya(pertanyaan)
    hasil.append(
        {
            "no": i,
            "pertanyaan": pertanyaan,
            "intent": jawab.get("intent"),
            "confidence": round(jawab.get("confidence", 0), 4),
            "jawaban": jawab.get("jawaban"),
            "menolak": jawab.get("intent") == "di_luar_topik"
            or "di luar topik" in (jawab.get("jawaban") or "").lower(),
        }
    )
    print(f"{i:2d}. {jawab.get('intent'):15s} {jawab.get('confidence', 0):.3f}  {pertanyaan}")

lolos = sum(1 for h in hasil if h["menolak"])
laporan = {
    "endpoint": API,
    "waktu_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "total": len(hasil),
    "menolak": lolos,
    "lolos": f"{lolos}/{len(hasil)}",
    "hasil": hasil,
}
with open("uji-luar-konteks.json", "w", encoding="utf-8") as f:
    json.dump(laporan, f, indent=2, ensure_ascii=False)
    f.write("\n")

print(f"\n{lolos}/{len(hasil)} ditolak dengan sopan")
sys.exit(0 if lolos == len(hasil) else 1)
