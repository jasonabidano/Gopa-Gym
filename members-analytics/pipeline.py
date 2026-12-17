import json
import os
import re
from datetime import datetime
import numpy as np
import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    f1_score,
    mean_absolute_error,
    roc_auc_score,
    root_mean_squared_error,
)

# Kamus penyatuan variasi panggilan nama dari buku fisik menjadi 1 entitas member
ALIASES = {
    "pak km astawa": "Komang Astawa",
    "pk. km. astawa": "Komang Astawa",
    "pk. km astawa": "Komang Astawa",
    "pak komang astawa": "Komang Astawa",
    "pak mang astawa": "Komang Astawa",
    "pak km demot": "Komang Demot",
    "kmng demot": "Komang Demot",
    "bli komang demot": "Komang Demot",
    "bli kmg demot": "Komang Demot",
    "mang demot": "Komang Demot",
    "pak sandika": "Sandika",
    "pak alfian": "Alfian",
    "pak putu sayoga": "Putu Sayoga",
    "km. muliani": "Komang Muliani",
    "km muliani": "Komang Muliani",
    "oka sutha": "Sutha",
    "komang arya": "Arya",
    "dewa yoga": "Yoga",
    "farhan zulyan": "Zulyan",
    "farhan": "Zulyan",
    "rosa amelia": "Rosa",
    "rossa amelia": "Rosa",
    "teguh antony": "Teguh",
    "ketut suwantra": "Ketut Suwantra",
    "ketut swantra": "Ketut Suwantra",
    "ketut suwantara": "Ketut Suwantra",
    "eka ulakan": "Eka",
    "de sarap": "Gede Sarap",
    "kt agus": "Kt. Agus",
    "el": "Pak El",
    "mahe": "Mahendru",
    "dika pjk gegelang": "Dika",
    "sera (bule)": "Sera (Bule)",
    "lv (bule)": "LV",
    "mahendru (3 bulan)": "Mahendru",
}


def clean_member_name(raw_name: str) -> str:
    base = str(raw_name).strip()
    key = base.lower()
    if key in ALIASES:
        return ALIASES[key]
    no_paren = re.sub(r"\(.*?\)", "", key).strip()
    if no_paren in ALIASES:
        return ALIASES[no_paren]
    if base.isupper() and len(base) <= 3:
        return base
    return re.sub(r"\(.*?\)", "", base).strip().title()


def get_duration_days(catatan: str) -> int:
    c = str(catatan).lower()
    if "2 minggu" in c:
        return 14
    if "3 bulan" in c:
        return 90
    return 30


def load_data_from_db(db_url: str) -> pd.DataFrame:
    """Menarik data transaksi valid dari skema PostgreSQL Supabase."""
    clean_url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", db_url)
    engine = create_engine(clean_url, pool_pre_ping=True)

    query = """
    SELECT
        ms.id AS id,
        m.full_name AS nama,
        COALESCE(m.address, '-') AS alamat,
        COALESCE(p.paid_at::date, ms.start_date) AS tanggal_bayar,
        ms.end_date AS end_date_db,
        ms.type AS transaction_type_db,
        COALESCE(p.amount, ms.price, 0) AS amount,
        COALESCE(p.note, '') AS catatan
    FROM memberships ms
    JOIN members m ON ms.member_id = m.id
    LEFT JOIN payments p ON p.membership_id = ms.id
    WHERE ms.voided_at IS NULL
      AND m.deleted_at IS NULL
    """
    return pd.read_sql(query, engine)



def load_data_from_csv(csv_path: str = "data/data_member_gopa_gym_2026-v2.csv") -> pd.DataFrame:
    """Fallback pembacaan CSV lokal saat pengujian offline."""
    df = pd.read_csv(csv_path)
    df["is_voided"] = df["catatan"].fillna("").str.contains("dicoret", case=False)
    return df[~df["is_voided"]].copy()


def run_full_pipeline(
    db_url: str | None = None,
    csv_path: str = "data/data_member_gopa_gym_2026-v2.csv",
) -> dict:
    if db_url:
        df_valid = load_data_from_db(db_url)
        sumber = "Supabase PostgreSQL (Live)"
    else:
        df_valid = load_data_from_csv(csv_path)
        sumber = "Local CSV Dataset"

    if df_valid.empty:
        raise ValueError("Dataset kosong, pemrosesan dibatalkan agar tidak menimpa snapshot.")

    df_valid = df_valid.copy()
    df_valid["tanggal_bayar"] = pd.to_datetime(df_valid["tanggal_bayar"])
    df_valid["bulan"] = df_valid["tanggal_bayar"].dt.to_period("M")
    df_valid["member_name"] = df_valid["nama"].apply(clean_member_name)

    df_valid = df_valid.sort_values(["tanggal_bayar", "id"]).reset_index(drop=True)
    first_month = df_valid.groupby("member_name")["bulan"].transform("min")
    df_valid["transaction_type"] = np.where(df_valid["bulan"] == first_month, "new", "renewal")

    if "end_date_db" in df_valid.columns and df_valid["end_date_db"].notna().all():
        df_valid["end_date"] = pd.to_datetime(df_valid["end_date_db"])
    else:
        df_valid["duration_days"] = df_valid["catatan"].apply(get_duration_days)
        df_valid["end_date"] = df_valid["tanggal_bayar"] + pd.to_timedelta(
            df_valid["duration_days"], unit="D"
        )

    # --- KPI & Analisis Deskriptif ---
    reference_date = pd.Timestamp.now().normalize()
    latest_per_member = (
        df_valid.sort_values("tanggal_bayar").groupby("member_name").last().reset_index()
    )
    active_count = int((latest_per_member["end_date"] >= reference_date).sum())
    expired_count = int((latest_per_member["end_date"] < reference_date).sum())

    monthly_agg = (
        df_valid.groupby("bulan")
        .agg(
            total_transaksi=("id", "count"),
            member_unik=("member_name", "nunique"),
            member_baru=("transaction_type", lambda s: int((s == "new").sum())),
            member_perpanjang=("transaction_type", lambda s: int((s == "renewal").sum())),
        )
        .reset_index()
    )
    monthly_agg["tingkat_perpanjangan_persen"] = (
        monthly_agg["member_perpanjang"] / monthly_agg["total_transaksi"] * 100
    ).round(2)

    wilayah_agg = (
        df_valid.groupby("alamat")
        .agg(
            jumlah_transaksi=("id", "count"),
            jumlah_member_unik=("member_name", "nunique"),
        )
        .sort_values("jumlah_transaksi", ascending=False)
        .reset_index()
    )

    df_valid["minggu_ke"] = pd.cut(
        df_valid["tanggal_bayar"].dt.day,
        bins=[0, 7, 14, 21, 31],
        labels=[
            "Minggu 1 (Tgl 1-7)",
            "Minggu 2 (Tgl 8-14)",
            "Minggu 3 (Tgl 15-21)",
            "Minggu 4 (Tgl 22-31)",
        ],
    )
    weekly_pattern = df_valid["minggu_ke"].value_counts().sort_index()

    # --- MODEL 1: Linear Regression (Forecasting Jumlah Transaksi) ---
    latest_period = monthly_agg["bulan"].max()
    is_latest_partial = df_valid["tanggal_bayar"].max().day < 25
    if is_latest_partial and len(monthly_agg) > 3:
        complete_months = monthly_agg[monthly_agg["bulan"] < latest_period].copy()
    else:
        complete_months = monthly_agg.copy()

    complete_months["t"] = np.arange(1, len(complete_months) + 1)
    X_trend = complete_months[["t"]]
    y_trend = complete_months["total_transaksi"]

    model_forecast = LinearRegression().fit(X_trend, y_trend)
    y_pred_train = model_forecast.predict(X_trend)
    mae_forecast = round(float(mean_absolute_error(y_trend, y_pred_train)), 2)
    rmse_forecast = round(float(root_mean_squared_error(y_trend, y_pred_train)), 2)

    next_t = len(complete_months) + (2 if is_latest_partial else 1)
    next_target_period = latest_period + 1
    pred_next_month = int(round(float(model_forecast.predict(pd.DataFrame({"t": [next_t]}))[0])))

    # --- MODEL 2: Logistic Regression (Renewal Propensity) ---
    months_sorted = sorted(complete_months["bulan"].unique())
    member_address_map = latest_per_member.set_index("member_name")["alamat"].to_dict()
    top_villages = {"Manggis", "Buitan", "Ulakan", "Sengkidu"}

    panel_rows = []
    for idx in range(1, len(months_sorted)):
        target_m = months_sorted[idx]
        prev_m = months_sorted[idx - 1]
        hist_df = df_valid[df_valid["bulan"] < target_m]
        curr_df = df_valid[df_valid["bulan"] == target_m]

        known_members = hist_df["member_name"].unique()
        renewed_set = set(curr_df["member_name"].unique())

        for m in known_members:
            m_hist = hist_df[hist_df["member_name"] == m]
            freq = len(m_hist)
            last_m = m_hist["bulan"].max()
            recency = (target_m - last_m).n
            active_prev = 1 if last_m == prev_m else 0
            near_gym = 1 if member_address_map.get(m, "") in top_villages else 0
            target = 1 if m in renewed_set else 0
            panel_rows.append(
                {
                    "target_bulan": target_m,
                    "member_name": m,
                    "frequency": freq,
                    "recency_months": recency,
                    "active_prev_month": active_prev,
                    "near_gym": near_gym,
                    "target_renew": target,
                }
            )

    panel_df = pd.DataFrame(panel_rows)
    feature_cols = ["frequency", "recency_months", "active_prev_month", "near_gym"]

    last_eval_m = months_sorted[-1]
    train_panel = panel_df[panel_df["target_bulan"] < last_eval_m]
    test_panel = panel_df[panel_df["target_bulan"] == last_eval_m]

    eval_clf = LogisticRegression(random_state=42).fit(
        train_panel[feature_cols], train_panel["target_renew"]
    )
    test_probs = eval_clf.predict_proba(test_panel[feature_cols])[:, 1]
    auc_renewal = round(float(roc_auc_score(test_panel["target_renew"], test_probs)), 3)
    f1_renewal = round(
        float(f1_score(test_panel["target_renew"], (test_probs >= 0.5).astype(int))), 3
    )

    final_clf = LogisticRegression(random_state=42).fit(
        panel_df[feature_cols], panel_df["target_renew"]
    )

    prev_period = latest_period - 1
    current_features = []
    for m in df_valid["member_name"].unique():
        m_all = df_valid[df_valid["member_name"] == m]
        freq = len(m_all)
        last_m = m_all["bulan"].max()
        recency_next = (next_target_period - last_m).n
        active_recent = 1 if last_m in (prev_period, latest_period) else 0
        near_gym = 1 if member_address_map.get(m, "") in top_villages else 0
        current_features.append(
            {
                "member_name": m,
                "alamat": member_address_map.get(m, "-"),
                "total_perpanjang": freq,
                "terakhir_bayar": m_all["tanggal_bayar"].max().strftime("%Y-%m-%d"),
                "frequency": freq,
                "recency_months": recency_next,
                "active_prev_month": active_recent,
                "near_gym": near_gym,
            }
        )

    pred_member_df = pd.DataFrame(current_features)
    pred_member_df["probabilitas_renew"] = final_clf.predict_proba(
        pred_member_df[feature_cols]
    )[:, 1]

    def classify_segment(p: float) -> str:
        if p >= 0.70:
            return "Loyalist (Peluang Tinggi)"
        if p >= 0.40:
            return "Potensial (Perlu Pengingat)"
        return "Berisiko Churn (Butuh Promo)"

    pred_member_df["segmen"] = pred_member_df["probabilitas_renew"].apply(classify_segment)

    priority_list = (
        pred_member_df[pred_member_df["total_perpanjang"] >= 2]
        .sort_values(["probabilitas_renew", "total_perpanjang"], ascending=[False, False])
        .head(20)
    )

    est_renew_next = int(round(float(pred_member_df["probabilitas_renew"].sum())))
    est_new_next = max(0, pred_next_month - est_renew_next)
    retensi_pred = (
        round((est_renew_next / pred_next_month) * 100, 1) if pred_next_month > 0 else 0.0
    )

    return {
        "metadata": {
            "generated_at": datetime.now().strftime("%Y-%m-%dT%H:%M:%S+08:00"),
            "sumber_data": sumber,
            "total_baris_diproses": int(len(df_valid)),
        },
        "kpi_ringkasan": {
            "total_transaksi_valid": int(len(df_valid)),
            "total_member_unik": int(df_valid["member_name"].nunique()),
            "member_aktif_saat_ini": active_count,
            "member_kedaluwarsa": expired_count,
            "rata_rata_transaksi_bulanan": round(
                float(complete_months["total_transaksi"].mean()), 1
            ),
        },
        "tren_bulanan": [
            {
                "bulan": str(row["bulan"]),
                "total_transaksi": int(row["total_transaksi"]),
                "member_unik": int(row["member_unik"]),
                "member_baru": int(row["member_baru"]),
                "member_perpanjang": int(row["member_perpanjang"]),
                "tingkat_perpanjangan_persen": float(row["tingkat_perpanjangan_persen"]),
            }
            for _, row in monthly_agg.iterrows()
        ],
        "demografi_wilayah": [
            {
                "desa": row["alamat"],
                "jumlah_transaksi": int(row["jumlah_transaksi"]),
                "jumlah_member_unik": int(row["jumlah_member_unik"]),
            }
            for _, row in wilayah_agg.head(12).iterrows()
        ],
        "pola_mingguan_bayar": [
            {"periode": str(idx), "jumlah_transaksi": int(val)}
            for idx, val in weekly_pattern.items()
        ],
        "prediksi_bulan_berikutnya": {
            "target_bulan": str(next_target_period),
            "prediksi_total_member": pred_next_month,
            "estimasi_member_perpanjang": est_renew_next,
            "estimasi_member_baru": est_new_next,
            "prediksi_tingkat_perpanjangan_persen": retensi_pred,
            "evaluasi_model": {
                "model_forecast": "Linear Regression (Trend)",
                "mae_forecast": mae_forecast,
                "rmse_forecast": rmse_forecast,
                "model_renewal": "Logistic Regression (RFM Behavior)",
                "roc_auc_renewal": auc_renewal,
                "f1_score_renewal": f1_renewal,
            },
        },
        "prioritas_follow_up_member": [
            {
                "nama": row["member_name"],
                "alamat": row["alamat"],
                "total_perpanjang": int(row["total_perpanjang"]),
                "terakhir_bayar": row["terakhir_bayar"],
                "probabilitas_perpanjang_persen": round(
                    float(row["probabilitas_renew"]) * 100, 1
                ),
                "segmen": row["segmen"],
            }
            for _, row in priority_list.iterrows()
        ],
    }


if __name__ == "__main__":
    load_dotenv()
    # Uji offline menggunakan CSV lokal
    hasil = run_full_pipeline(db_url=None)
    with open("output_dashboard.json", "w", encoding="utf-8") as f:
        json.dump(hasil, f, indent=2, ensure_ascii=False)
    print("Berhasil! output_dashboard.json dibuat dari CSV lokal.")
