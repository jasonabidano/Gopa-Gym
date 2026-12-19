"""
Gopa Gym Business Intelligence & Machine Learning Pipeline (Dynamic & Auto-Update)
==================================================================================
Sesuai dengan ERD Gopa Gym v0.5, API Contract v0.5, dan kesepakatan tim:
- Pemisahan aturan `is_backfill`:
  1. Hitungan **Member Baru (`activation`), Perpanjangan (`renewal`), Member Aktif, & Rasio Retensi**:
     MENGIKUTSERTAKAN seluruh periode valid (`voided_at IS NULL`), TERMASUK yang `is_backfill = True`
     (karena data migrasi dari buku adalah transaksi member asli sebelum aplikasi berjalan).
  2. Hitungan **Rekap Pendapatan Kasir / Omzet Aplikasi & Training ML**:
     Mengecualikan `is_backfill = True` agar uang lama dari buku tidak terhitung ganda sebagai
     pendapatan kasir hari ini (tetap menyediakan field `backfill_membership_revenue` sebagai
     informasi terpisah jika owner ingin melihat total historis termasuk buku).
- 100% Dinamis terhadap Produk Baru: Tidak ada nama/harga produk yang di-hardcode.
- Zona waktu: WITA (Asia/Makassar).
- Auto-Update: Menggunakan SHA-256 fingerprinting atas seluruh file CSV.

Contoh menjalankan di Windows (gunakan `py`):
  1. Sekali jalan (one-shot):
     py gopa_gym_bi_ml.py --data-dir ./gopa_gym_dummy_data --output ./bi_dashboard_output.json
  2. Mode Pantau Otomatis (auto-update tiap 5 detik saat data berubah):
     py gopa_gym_bi_ml.py --data-dir ./gopa_gym_dummy_data --output ./bi_dashboard_output.json --watch --interval 5
  3. Demo Simulasi Produk Baru & Auto-Update:
     py gopa_gym_bi_ml.py --data-dir ./gopa_gym_dummy_data --demo-update
"""

import os
import sys
import uuid
import json
import time
import shutil
import hashlib
import argparse
import warnings
from datetime import datetime, date, timedelta, timezone

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

warnings.filterwarnings("ignore")

WITA_TZ = "Asia/Makassar"
WITA_OFFSET = timezone(timedelta(hours=8))

REQUIRED_TABLES = [
    "users",
    "packages",
    "products",
    "members",
    "memberships",
    "payments",
    "checkins",
    "sales",
    "sale_items",
]

DAY_NAMES_ID = {
    0: "Senin",
    1: "Selasa",
    2: "Rabu",
    3: "Kamis",
    4: "Jumat",
    5: "Sabtu",
    6: "Minggu",
}


class GopaGymAnalyticsEngine:
    """Engine BI & ML reaktif dan dinamis untuk Gopa Gym."""

    def __init__(self, data_dir: str = "gopa_gym_data", output_path: str = "bi_dashboard_output.json"):
        self.data_dir = data_dir
        self.output_path = output_path
        self.last_fingerprint = None

    def compute_data_fingerprint(self) -> str:
        """Menghitung SHA-256 gabungan seluruh file CSV untuk deteksi perubahan data otomatis."""
        hasher = hashlib.sha256()
        for tbl in REQUIRED_TABLES:
            fpath = os.path.join(self.data_dir, f"{tbl}.csv")
            if not os.path.exists(fpath):
                raise FileNotFoundError(
                    f"File tabel tidak ditemukan: {fpath}\n"
                    f"Pastikan folder --data-dir berisi 9 file CSV hasil ekstrak gopa_gym_dummy_data.zip."
                )
            hasher.update(tbl.encode("utf-8"))
            with open(fpath, "rb") as f:
                while True:
                    chunk = f.read(65536)
                    if not chunk:
                        break
                    hasher.update(chunk)
        return hasher.hexdigest()

    def load_tables(self) -> dict:
        """Memuat seluruh tabel CSV sesuai ERD v0.5."""
        tables = {}
        for tbl in REQUIRED_TABLES:
            fpath = os.path.join(self.data_dir, f"{tbl}.csv")
            tables[tbl] = pd.read_csv(fpath)
        return tables

    @staticmethod
    def _to_wita(series: pd.Series) -> pd.Series:
        return pd.to_datetime(series, utc=True, errors="coerce").dt.tz_convert(WITA_TZ)

    def build_daily_revenue_series(self, tables: dict) -> pd.DataFrame:
        """
        Menyusun deret waktu harian (WITA) yang sudah disaring:
        - Hitungan member baru (`activation`) & perpanjangan (`renewal`):
          SEMUA periode valid (`voided_at IS NULL`), TERMASUK `is_backfill = True` (data dari buku).
        - Pendapatan kasir membership (`membership_revenue`):
          Hanya `voided_at IS NULL` dan `is_backfill == False` agar uang lama buku tidak masuk rekap kasir.
        - Pendapatan buku (`backfill_membership_revenue`):
          Dicatat terpisah untuk referensi historis.
        - Pendapatan sales (Tamu Harian & Suplemen/Goods): `voided_at IS NULL`.
        """
        df_ms = tables["memberships"].copy()
        df_pay = tables["payments"].copy()
        df_sales = tables["sales"].copy()
        df_items = tables["sale_items"].copy()
        df_prod = tables["products"].copy()

        # 1. Valid memberships (voided_at IS NULL) — JANGAN buang is_backfill untuk hitung member baru/perpanjangan!
        valid_ms = df_ms[df_ms["voided_at"].isna()].copy()
        valid_ms_ids = set(valid_ms["id"])

        df_pay["is_backfill"] = df_pay["is_backfill"].astype(str).str.lower().isin(["true", "1"])
        all_valid_pay = df_pay[df_pay["membership_id"].isin(valid_ms_ids)].copy()
        all_valid_pay["paid_wita"] = self._to_wita(all_valid_pay["paid_at"])
        all_valid_pay["date"] = all_valid_pay["paid_wita"].dt.date
        all_valid_pay = all_valid_pay.merge(
            valid_ms[["id", "type"]], left_on="membership_id", right_on="id", suffixes=("", "_ms")
        )

        # 1a. Hitungan member baru & perpanjangan: SEMUA transaksi valid (termasuk backfill dari buku)
        daily_member_counts = all_valid_pay.groupby("date").agg(
            new_members=("type", lambda s: int((s == "activation").sum())),
            renewals=("type", lambda s: int((s == "renewal").sum())),
            backfill_members=("is_backfill", lambda s: int(s.sum())),
        )

        # 1b. Pendapatan kasir membership: hanya non-backfill (uang masuk di sistem)
        non_backfill_pay = all_valid_pay[~all_valid_pay["is_backfill"]]
        daily_ms_rev = non_backfill_pay.groupby("date").agg(
            membership_revenue=("amount", "sum"),
        )

        # 1c. Nominal membership dari buku (backfill) disimpan terpisah sebagai referensi
        backfill_pay = all_valid_pay[all_valid_pay["is_backfill"]]
        daily_backfill_rev = backfill_pay.groupby("date").agg(
            backfill_membership_revenue=("amount", "sum"),
        )

        # 2. Valid sales split dynamically by products.kind ('visit' vs 'goods')
        valid_sales = df_sales[df_sales["voided_at"].isna()].copy()
        valid_sales["sold_wita"] = self._to_wita(valid_sales["sold_at"])
        valid_sales["date"] = valid_sales["sold_wita"].dt.date

        items_joined = (
            df_items.merge(valid_sales[["id", "date", "method"]], left_on="sale_id", right_on="id", suffixes=("", "_sale"))
            .merge(df_prod[["id", "name", "kind", "unit"]], left_on="product_id", right_on="id", suffixes=("", "_prod"))
        )

        visit_items = items_joined[items_joined["kind"] == "visit"]
        goods_items = items_joined[items_joined["kind"] == "goods"]

        daily_visit = visit_items.groupby("date").agg(
            visit_revenue=("subtotal", "sum"),
            daily_visitors=("quantity", "sum"),
        )
        daily_goods = goods_items.groupby("date").agg(
            product_revenue=("subtotal", "sum"),
            product_units=("quantity", "sum"),
        )

        all_dates = []
        if not all_valid_pay.empty:
            all_dates.extend([all_valid_pay["date"].min(), all_valid_pay["date"].max()])
        if not valid_sales.empty:
            all_dates.extend([valid_sales["date"].min(), valid_sales["date"].max()])

        min_d, max_d = min(all_dates), max(all_dates)
        full_idx = pd.date_range(min_d, max_d, freq="D").date

        daily = pd.DataFrame(index=full_idx)
        daily.index.name = "date"
        daily = (
            daily.join(daily_member_counts)
            .join(daily_ms_rev)
            .join(daily_backfill_rev)
            .join(daily_visit)
            .join(daily_goods)
            .fillna(0)
        )

        int_cols = [
            "membership_revenue",
            "backfill_membership_revenue",
            "visit_revenue",
            "product_revenue",
            "new_members",
            "renewals",
            "backfill_members",
            "daily_visitors",
            "product_units",
        ]
        for col in int_cols:
            daily[col] = daily[col].astype(int)

        daily["total_revenue"] = daily["membership_revenue"] + daily["visit_revenue"] + daily["product_revenue"]
        daily = daily.reset_index()
        daily["date_dt"] = pd.to_datetime(daily["date"])
        daily["month"] = daily["date_dt"].dt.strftime("%Y-%m")
        return daily

    def compute_business_intelligence(self, tables: dict, daily: pd.DataFrame) -> dict:
        """Menghitung seluruh KPI BI yang simpel, dinamis, dan actionable bagi owner & admin."""
        df_members = tables["members"].copy()
        df_ms = tables["memberships"].copy()
        df_pay = tables["payments"].copy()
        df_sales = tables["sales"].copy()
        df_items = tables["sale_items"].copy()
        df_prod = tables["products"].copy()
        df_ci = tables["checkins"].copy()

        ref_date = daily["date"].max()

        # 1. Monthly Trend (new_members & renewals sudah mencakup is_backfill!)
        monthly = (
            daily.groupby("month", as_index=False)
            .agg(
                total_revenue=("total_revenue", "sum"),
                membership_revenue=("membership_revenue", "sum"),
                backfill_membership_revenue=("backfill_membership_revenue", "sum"),
                visit_revenue=("visit_revenue", "sum"),
                product_revenue=("product_revenue", "sum"),
                new_members=("new_members", "sum"),
                renewals=("renewals", "sum"),
                backfill_members=("backfill_members", "sum"),
                daily_visitors=("daily_visitors", "sum"),
                product_units=("product_units", "sum"),
                days_recorded=("date", "count"),
            )
            .sort_values("month")
        )

        last_30 = daily[daily["date"] > (ref_date - timedelta(days=30))]
        prev_30 = daily[(daily["date"] <= (ref_date - timedelta(days=30))) & (daily["date"] > (ref_date - timedelta(days=60)))]
        rev_last_30 = int(last_30["total_revenue"].sum())
        rev_prev_30 = int(prev_30["total_revenue"].sum())
        growth_30d_pct = round(((rev_last_30 - rev_prev_30) / rev_prev_30 * 100), 2) if rev_prev_30 > 0 else 0.0

        # Active members & expiring soon: mencakup periode dari buku (is_backfill) selama voided_at IS NULL
        valid_ms = df_ms[df_ms["voided_at"].isna()].copy()
        valid_ms["start_dt"] = pd.to_datetime(valid_ms["start_date"]).dt.date
        valid_ms["end_dt"] = pd.to_datetime(valid_ms["end_date"]).dt.date
        active_member_ids = set(
            valid_ms[(valid_ms["start_dt"] <= ref_date) & (valid_ms["end_dt"] >= ref_date)]["member_id"]
        )
        expiring_soon_ids = set(
            valid_ms[(valid_ms["end_dt"] >= ref_date) & (valid_ms["end_dt"] <= ref_date + timedelta(days=7))]["member_id"]
        )

        # Payment method share (uang masuk di kasir: non-backfill payments + valid sales)
        df_pay["is_backfill"] = df_pay["is_backfill"].astype(str).str.lower().isin(["true", "1"])
        valid_pay = df_pay[(~df_pay["is_backfill"]) & (df_pay["membership_id"].isin(set(valid_ms["id"])))]
        valid_sales = df_sales[df_sales["voided_at"].isna()].copy()

        pm_pay = valid_pay.groupby("method")["amount"].sum()
        pm_sales = valid_sales.groupby("method")["total"].sum()
        pm_total = pm_pay.add(pm_sales, fill_value=0).astype(int)
        payment_methods_summary = {m: int(pm_total.get(m, 0)) for m in ["cash", "transfer", "qris"]}

        # 2. Top Products & Restock Priority (100% DINAMIS berbasis product_id)
        valid_sales["sold_wita"] = self._to_wita(valid_sales["sold_at"])
        valid_sales["date"] = valid_sales["sold_wita"].dt.date

        goods_catalog = df_prod[df_prod["kind"] == "goods"][["id", "name", "unit", "price", "is_active"]].copy()
        goods_catalog["unit"] = goods_catalog["unit"].fillna("pcs").replace("", "pcs")
        goods_catalog["is_active"] = goods_catalog["is_active"].astype(str).str.lower().isin(["true", "1"])

        items_goods = df_items.merge(
            valid_sales[["id", "date"]], left_on="sale_id", right_on="id", suffixes=("", "_sale")
        ).merge(
            goods_catalog[["id"]], left_on="product_id", right_on="id", suffixes=("", "_prod")
        )

        goods_all = items_goods.groupby("product_id", as_index=False).agg(
            total_qty=("quantity", "sum"),
            total_revenue=("subtotal", "sum"),
        )
        goods_30d = (
            items_goods[items_goods["date"] > (ref_date - timedelta(days=30))]
            .groupby("product_id", as_index=False)
            .agg(qty_last_30d=("quantity", "sum"), rev_last_30d=("subtotal", "sum"))
        )

        goods_summary = (
            goods_catalog.merge(goods_all, left_on="id", right_on="product_id", how="left")
            .merge(goods_30d, left_on="id", right_on="product_id", how="left", suffixes=("", "_30d"))
        )
        for col in ["total_qty", "total_revenue", "qty_last_30d", "rev_last_30d"]:
            goods_summary[col] = goods_summary[col].fillna(0).astype(int)

        goods_summary = goods_summary[(goods_summary["is_active"]) | (goods_summary["total_qty"] > 0)].copy()
        goods_summary["avg_daily_qty_30d"] = (goods_summary["qty_last_30d"] / 30.0).round(2)
        goods_summary["recommended_weekly_restock"] = np.ceil(goods_summary["avg_daily_qty_30d"] * 7 * 1.25).astype(int)
        goods_summary = goods_summary.sort_values(["qty_last_30d", "total_qty"], ascending=False)

        max_vel = goods_summary["avg_daily_qty_30d"].max() if not goods_summary.empty else 1.0
        def classify_restock(v):
            if v <= 0:
                return "BARU / BELUM ADA PENJUALAN 30 HARI"
            ratio = v / max_vel if max_vel > 0 else 0
            if ratio >= 0.65:
                return "PRIORITAS TINGGI (Cepat Habis)"
            elif ratio >= 0.35:
                return "SEDANG (Pantau Mingguan)"
            return "AMAN (Slow Moving)"

        goods_summary["restock_priority"] = goods_summary["avg_daily_qty_30d"].apply(classify_restock)
        goods_export_cols = [
            "id", "name", "unit", "price", "is_active",
            "total_qty", "total_revenue", "qty_last_30d", "rev_last_30d",
            "avg_daily_qty_30d", "recommended_weekly_restock", "restock_priority",
        ]

        # 3. Golden Hour / Jam Ramai (checkins + Tamu Harian)
        ci_wita = self._to_wita(df_ci["checked_in_at"]).dropna()
        ci_events = pd.DataFrame({
            "dow": ci_wita.dt.dayofweek,
            "hour": ci_wita.dt.hour,
            "count": 1,
            "source": "member_checkin",
        })

        visit_sales = (
            df_items.merge(df_prod[df_prod["kind"] == "visit"][["id"]], left_on="product_id", right_on="id", suffixes=("", "_p"))
            .merge(valid_sales[["id", "sold_wita"]], left_on="sale_id", right_on="id", suffixes=("", "_s"))
        )
        visit_events = pd.DataFrame({
            "dow": visit_sales["sold_wita"].dt.dayofweek,
            "hour": visit_sales["sold_wita"].dt.hour,
            "count": visit_sales["quantity"].astype(int),
            "source": "daily_visitor",
        })

        traffic = pd.concat([ci_events, visit_events], ignore_index=True)
        heatmap_df = traffic.groupby(["dow", "hour"], as_index=False)["count"].sum()
        heatmap_df["day_name"] = heatmap_df["dow"].map(DAY_NAMES_ID)

        top_slots = heatmap_df.sort_values("count", ascending=False).head(5)
        busiest_days = traffic.groupby("dow", as_index=False)["count"].sum().sort_values("count", ascending=False)
        busiest_days["day_name"] = busiest_days["dow"].map(DAY_NAMES_ID)
        busiest_hours = traffic.groupby("hour", as_index=False)["count"].sum().sort_values("count", ascending=False)

        # 4. Member Demographics
        active_dem = df_members[df_members["deleted_at"].isna()].copy()
        gender_counts = active_dem["gender"].value_counts().to_dict()
        ages = ref_date.year - pd.to_datetime(active_dem["birth_date"], errors="coerce").dt.year
        age_groups = pd.cut(ages, bins=[0, 24, 32, 40, 120], labels=["18-24", "25-32", "33-40", "41+"])
        age_counts = age_groups.value_counts().sort_index().to_dict()

        total_new_members = int(daily["new_members"].sum())
        total_renewals = int(daily["renewals"].sum())
        total_backfill_members = int(daily["backfill_members"].sum())

        return {
            "reference_date_wita": ref_date.isoformat(),
            "kpi_summary": {
                "total_revenue_all_time": int(daily["total_revenue"].sum()),
                "backfill_membership_revenue_all_time": int(daily["backfill_membership_revenue"].sum()),
                "revenue_last_30_days": rev_last_30,
                "revenue_prev_30_days": rev_prev_30,
                "growth_30d_pct": growth_30d_pct,
                "daily_revenue_mean": round(float(daily["total_revenue"].mean()), 2),
                "daily_revenue_std": round(float(daily["total_revenue"].std()), 2),
                "active_members_count": len(active_member_ids),
                "expiring_in_7_days_count": len(expiring_soon_ids),
                "total_members_registered": int(len(active_dem)),
                "total_new_members_all_time": total_new_members,
                "total_renewals_all_time": total_renewals,
                "total_backfill_entries_included": total_backfill_members,
                "active_goods_catalog_count": int(goods_catalog["is_active"].sum()),
                "renewal_rate_pct": round(
                    total_renewals / max(1, total_renewals + total_new_members) * 100, 2
                ),
                "revenue_composition": {
                    "membership": int(daily["membership_revenue"].sum()),
                    "daily_visit": int(daily["visit_revenue"].sum()),
                    "products_supplements": int(daily["product_revenue"].sum()),
                },
                "payment_methods": payment_methods_summary,
            },
            "monthly_trend": monthly.to_dict(orient="records"),
            "top_products_restock": goods_summary[goods_export_cols].to_dict(orient="records"),
            "golden_hour": {
                "peak_day": busiest_days.iloc[0]["day_name"] if not busiest_days.empty else "-",
                "peak_hour_wita": f"{int(busiest_hours.iloc[0]['hour']):02d}:00 - {int(busiest_hours.iloc[0]['hour'])+1:02d}:00 WITA" if not busiest_hours.empty else "-",
                "top_5_slots": [
                    {"day": r["day_name"], "hour_wita": f"{int(r['hour']):02d}:00", "total_traffic": int(r["count"])}
                    for _, r in top_slots.iterrows()
                ],
                "by_day": [
                    {"day": r["day_name"], "total_traffic": int(r["count"])}
                    for _, r in busiest_days.sort_values("dow").iterrows()
                ],
                "by_hour": [
                    {"hour_wita": f"{int(r['hour']):02d}:00", "total_traffic": int(r["count"])}
                    for _, r in busiest_hours.sort_values("hour").iterrows()
                ],
                "heatmap": [
                    {"day": r["day_name"], "dow": int(r["dow"]), "hour": int(r["hour"]), "traffic": int(r["count"])}
                    for _, r in heatmap_df.iterrows()
                ],
            },
            "demographics": {
                "gender": {str(k): int(v) for k, v in gender_counts.items()},
                "age_groups": {str(k): int(v) for k, v in age_counts.items()},
            },
        }

    @staticmethod
    def _create_ml_features(df_series: pd.DataFrame) -> pd.DataFrame:
        df = df_series[["date_dt", "total_revenue"]].copy().sort_values("date_dt").reset_index(drop=True)
        df["dow"] = df["date_dt"].dt.dayofweek
        df["day_of_month"] = df["date_dt"].dt.day
        df["month_num"] = df["date_dt"].dt.month
        df["is_weekend"] = (df["dow"] >= 5).astype(int)
        df["is_payday_window"] = ((df["day_of_month"] <= 5) | (df["day_of_month"] >= 25)).astype(int)
        df["trend_idx"] = np.arange(len(df))
        df["dow_sin"] = np.sin(2 * np.pi * df["dow"] / 7.0)
        df["dow_cos"] = np.cos(2 * np.pi * df["dow"] / 7.0)
        df["month_sin"] = np.sin(2 * np.pi * df["month_num"] / 12.0)
        df["month_cos"] = np.cos(2 * np.pi * df["month_num"] / 12.0)
        for lag in [1, 7, 14, 30]:
            df[f"lag_{lag}"] = df["total_revenue"].shift(lag)
        df["rolling_mean_7"] = df["total_revenue"].shift(1).rolling(7).mean()
        df["rolling_std_7"] = df["total_revenue"].shift(1).rolling(7).std()
        df["rolling_mean_30"] = df["total_revenue"].shift(1).rolling(30).mean()
        return df

    def train_and_forecast_next_month(self, daily: pd.DataFrame) -> dict:
        feat_df = self._create_ml_features(daily).dropna().reset_index(drop=True)
        feature_cols = [
            "dow", "day_of_month", "month_num", "is_weekend", "is_payday_window", "trend_idx",
            "dow_sin", "dow_cos", "month_sin", "month_cos",
            "lag_1", "lag_7", "lag_14", "lag_30",
            "rolling_mean_7", "rolling_std_7", "rolling_mean_30",
        ]

        test_horizon = min(30, max(7, len(feat_df) // 6))
        train_df = feat_df.iloc[:-test_horizon]
        test_df = feat_df.iloc[-test_horizon:]

        X_train, y_train = train_df[feature_cols], train_df["total_revenue"]
        X_test, y_test = test_df[feature_cols], test_df["total_revenue"]

        candidates = {
            "Ridge Regression": Ridge(alpha=500.0),
            "Random Forest": RandomForestRegressor(n_estimators=150, max_depth=8, random_state=42, n_jobs=-1),
            "Gradient Boosting": GradientBoostingRegressor(n_estimators=120, max_depth=3, learning_rate=0.06, random_state=42),
        }

        benchmark = []
        best_name = None
        best_mae = float("inf")
        best_model_cls = None

        for name, model in candidates.items():
            model.fit(X_train, y_train)
            preds = np.maximum(0, model.predict(X_test))
            mae = float(mean_absolute_error(y_test, preds))
            rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
            actual_sum = float(y_test.sum())
            pred_sum = float(preds.sum())
            agg_mape = abs(actual_sum - pred_sum) / max(1.0, actual_sum) * 100.0

            benchmark.append({
                "model": name,
                "daily_mae": round(mae, 2),
                "daily_rmse": round(rmse, 2),
                "horizon_total_error_pct": round(agg_mape, 2),
            })
            if mae < best_mae:
                best_mae = mae
                best_name = name
                best_model_cls = model

        best_model_cls.fit(feat_df[feature_cols], feat_df["total_revenue"])

        last_dt = daily["date_dt"].max()
        if last_dt.month == 12:
            next_month_start = pd.Timestamp(year=last_dt.year + 1, month=1, day=1)
        else:
            next_month_start = pd.Timestamp(year=last_dt.year, month=last_dt.month + 1, day=1)

        if next_month_start.month == 12:
            next_month_end = pd.Timestamp(year=next_month_start.year + 1, month=1, day=1) - pd.Timedelta(days=1)
        else:
            next_month_end = pd.Timestamp(year=next_month_start.year, month=next_month_start.month + 1, day=1) - pd.Timedelta(days=1)

        history = daily[["date_dt", "total_revenue"]].copy().sort_values("date_dt").reset_index(drop=True)
        forecast_rows = []
        cur_dt = last_dt + pd.Timedelta(days=1)
        max_hist_rev = float(daily["total_revenue"].max())
        upper_cap = max(max_hist_rev * 2.0, float(daily["total_revenue"].mean()) * 5.0)

        while cur_dt <= next_month_end:
            idx_t = len(history)
            rev_vals = history["total_revenue"].values
            dow = cur_dt.dayofweek
            dom = cur_dt.day
            mnum = cur_dt.month

            row_feat = pd.DataFrame([{
                "dow": dow,
                "day_of_month": dom,
                "month_num": mnum,
                "is_weekend": int(dow >= 5),
                "is_payday_window": int((dom <= 5) or (dom >= 25)),
                "trend_idx": idx_t,
                "dow_sin": np.sin(2 * np.pi * dow / 7.0),
                "dow_cos": np.cos(2 * np.pi * dow / 7.0),
                "month_sin": np.sin(2 * np.pi * mnum / 12.0),
                "month_cos": np.cos(2 * np.pi * mnum / 12.0),
                "lag_1": rev_vals[-1],
                "lag_7": rev_vals[-7] if len(rev_vals) >= 7 else rev_vals.mean(),
                "lag_14": rev_vals[-14] if len(rev_vals) >= 14 else rev_vals.mean(),
                "lag_30": rev_vals[-30] if len(rev_vals) >= 30 else rev_vals.mean(),
                "rolling_mean_7": float(np.mean(rev_vals[-7:])),
                "rolling_std_7": float(np.std(rev_vals[-7:], ddof=1)) if len(rev_vals) >= 7 else 0.0,
                "rolling_mean_30": float(np.mean(rev_vals[-30:])),
            }])

            raw_pred = float(best_model_cls.predict(row_feat[feature_cols])[0])
            pred_val = min(upper_cap, max(0.0, raw_pred))
            history = pd.concat([history, pd.DataFrame([{"date_dt": cur_dt, "total_revenue": pred_val}])], ignore_index=True)

            if cur_dt >= next_month_start:
                forecast_rows.append({"date": cur_dt.strftime("%Y-%m-%d"), "predicted_revenue": int(round(pred_val))})
            cur_dt += pd.Timedelta(days=1)

        next_month_total = int(sum(r["predicted_revenue"] for r in forecast_rows))
        margin_ratio = max(0.08, min(0.25, best_mae / max(1.0, float(daily["total_revenue"].mean())) * 0.35))

        return {
            "target_month": next_month_start.strftime("%Y-%m"),
            "best_model": best_name,
            "predicted_next_month_revenue": next_month_total,
            "confidence_interval": {
                "lower_bound": int(round(next_month_total * (1 - margin_ratio))),
                "upper_bound": int(round(next_month_total * (1 + margin_ratio))),
            },
            "model_benchmark": benchmark,
            "daily_forecast": forecast_rows,
        }

    def run(self, force: bool = False) -> dict:
        fp = self.compute_data_fingerprint()
        if (not force) and (fp == self.last_fingerprint) and os.path.exists(self.output_path):
            with open(self.output_path, "r", encoding="utf-8") as f:
                return json.load(f)

        tables = self.load_tables()
        daily = self.build_daily_revenue_series(tables)
        bi_payload = self.compute_business_intelligence(tables, daily)
        ml_payload = self.train_and_forecast_next_month(daily)

        payload = {
            "schema_version": "gopa-gym-bi-ml-v1.2-backfill-aware",
            "updated_at": datetime.now(WITA_OFFSET).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "data_fingerprint_sha256": fp,
            "business_intelligence": bi_payload,
            "ml_forecast": ml_payload,
        }

        with open(self.output_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)

        self.last_fingerprint = fp
        return payload

    def watch(self, interval_seconds: int = 5):
        print(f"[WATCH] Memantau perubahan data di '{self.data_dir}' setiap {interval_seconds} detik...")
        try:
            while True:
                fp = self.compute_data_fingerprint()
                if fp != self.last_fingerprint:
                    print(f"[{datetime.now(WITA_OFFSET).strftime('%H:%M:%S WITA')}] Perubahan data terdeteksi! Memperbarui BI & ML...")
                    res = self.run(force=True)
                    pred = res["ml_forecast"]["predicted_next_month_revenue"]
                    tmonth = res["ml_forecast"]["target_month"]
                    n_prod = res["business_intelligence"]["kpi_summary"]["active_goods_catalog_count"]
                    print(f"  -> Selesai! Produk aktif: {n_prod} | Prediksi {tmonth}: Rp {pred:,.0f} | Output: {self.output_path}")
                time.sleep(interval_seconds)
        except KeyboardInterrupt:
            print("\n[WATCH] Dihentikan oleh pengguna.")

    def run_demo_update(self):
        sim_dir = f"{self.data_dir}_demo_tmp"
        sim_out = "demo_update_output.json"
        if os.path.exists(sim_dir):
            shutil.rmtree(sim_dir)
        shutil.copytree(self.data_dir, sim_dir)

        try:
            sim_engine = GopaGymAnalyticsEngine(data_dir=sim_dir, output_path=sim_out)
            before = sim_engine.run(force=True)
            b_bi = before["business_intelligence"]
            b_ml = before["ml_forecast"]

            print("=== [DEMO-UPDATE] SEBELUM PENAMBAHAN PRODUK & TRANSAKSI BARU ===")
            print(f"  Jumlah Produk Goods : {b_bi['kpi_summary']['active_goods_catalog_count']} item")
            print(f"  Total Pendapatan    : Rp {b_bi['kpi_summary']['total_revenue_all_time']:,.0f}")
            print(f"  Prediksi {b_ml['target_month']}    : Rp {b_ml['predicted_next_month_revenue']:,.0f}")

            df_prod = pd.read_csv(os.path.join(sim_dir, "products.csv"))
            df_sales = pd.read_csv(os.path.join(sim_dir, "sales.csv"))
            df_items = pd.read_csv(os.path.join(sim_dir, "sale_items.csv"))
            df_users = pd.read_csv(os.path.join(sim_dir, "users.csv"))

            now_iso = datetime(2026, 12, 16, 18, 30, tzinfo=WITA_OFFSET).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
            new_p1_id = str(uuid.uuid4())
            new_p2_id = str(uuid.uuid4())

            new_products = pd.DataFrame([
                {
                    "id": new_p1_id, "name": "Whey Isolate Pro (Baru)", "kind": "goods",
                    "unit": "sachet", "price": 18000, "is_active": True,
                    "created_at": now_iso, "updated_at": now_iso,
                },
                {
                    "id": new_p2_id, "name": "Air Mineral Le Minerale 600ml", "kind": "goods",
                    "unit": "botol", "price": 6000, "is_active": True,
                    "created_at": now_iso, "updated_at": now_iso,
                },
            ])
            pd.concat([df_prod, new_products], ignore_index=True).to_csv(os.path.join(sim_dir, "products.csv"), index=False)

            sale_id = str(uuid.uuid4())
            admin_id = df_users.iloc[0]["id"]
            new_sale = pd.DataFrame([{
                "id": sale_id, "total": (18000 * 40) + (6000 * 50), "method": "qris",
                "sold_at": now_iso, "recorded_by": admin_id,
                "note": "Demo penjualan produk baru", "voided_at": None, "voided_by": None, "void_reason": None,
            }])
            new_items = pd.DataFrame([
                {"id": str(uuid.uuid4()), "sale_id": sale_id, "product_id": new_p1_id, "quantity": 40, "unit_price": 18000, "subtotal": 720000},
                {"id": str(uuid.uuid4()), "sale_id": sale_id, "product_id": new_p2_id, "quantity": 50, "unit_price": 6000, "subtotal": 300000},
            ])
            pd.concat([df_sales, new_sale], ignore_index=True).to_csv(os.path.join(sim_dir, "sales.csv"), index=False)
            pd.concat([df_items, new_items], ignore_index=True).to_csv(os.path.join(sim_dir, "sale_items.csv"), index=False)

            after = sim_engine.run(force=False)
            a_bi = after["business_intelligence"]
            a_ml = after["ml_forecast"]

            print("\n=== [DEMO-UPDATE] SESUDAH PRODUK BARU DITAMBAHKAN (AUTO-DETECTED) ===")
            print(f"  Jumlah Produk Goods : {a_bi['kpi_summary']['active_goods_catalog_count']} item (+2 produk baru)")
            print(f"  Total Pendapatan    : Rp {a_bi['kpi_summary']['total_revenue_all_time']:,.0f} (+Rp {a_bi['kpi_summary']['total_revenue_all_time'] - b_bi['kpi_summary']['total_revenue_all_time']:,.0f})")
            print(f"  Prediksi {a_ml['target_month']}    : Rp {a_ml['predicted_next_month_revenue']:,.0f}")
            print("  Produk baru langsung terbaca di Restock & Top Products:")
            for p in a_bi["top_products_restock"]:
                if p["name"] in ["Whey Isolate Pro (Baru)", "Air Mineral Le Minerale 600ml"]:
                    print(f"    - {p['name']} (Rp {p['price']:,}/{p['unit']}) | Terjual 30h: {p['qty_last_30d']} | Status: {p['restock_priority']}")
        finally:
            if os.path.exists(sim_dir):
                shutil.rmtree(sim_dir)
            if os.path.exists(sim_out):
                os.remove(sim_out)

def run_bi_pipeline(db_url: str | None = None) -> dict:
    """Menarik 9 tabel dari Supabase PostgreSQL lalu menjalankan pipeline BI & ML."""
    import re
    from sqlalchemy import create_engine

    url = db_url or os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL belum diatur.")

    clean_url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", url)
    db_engine = create_engine(clean_url, pool_pre_ping=True)

    tables = {}
    with db_engine.connect() as conn:
        for tbl in REQUIRED_TABLES:
            tables[tbl] = pd.read_sql(f'SELECT * FROM public."{tbl}"', conn)

    analytics = GopaGymAnalyticsEngine()
    daily = analytics.build_daily_revenue_series(tables)
    bi_payload = analytics.compute_business_intelligence(tables, daily)
    ml_payload = analytics.train_and_forecast_next_month(daily)

    return {
        "schema_version": "gopa-gym-bi-ml-v1.3-supabase",
        "updated_at": datetime.now(WITA_OFFSET).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "business_intelligence": bi_payload,
        "ml_forecast": ml_payload,
    }

def main():
    parser = argparse.ArgumentParser(description="Gopa Gym BI & ML Dynamic Auto-Update Pipeline")
    parser.add_argument("--data-dir", default="gopa_gym_data", help="Folder berisi 9 file CSV tabel Gopa Gym")
    parser.add_argument("--output", default="bi_dashboard_output.json", help="Path output JSON payload")
    parser.add_argument("--watch", action="store_true", help="Aktifkan mode pantau otomatis saat data diupdate")
    parser.add_argument("--interval", type=int, default=5, help="Interval pengecekan dalam detik (untuk --watch)")
    parser.add_argument("--demo-update", action="store_true", help="Jalankan simulasi tambah produk baru & auto-update")
    args = parser.parse_args()

    engine = GopaGymAnalyticsEngine(data_dir=args.data_dir, output_path=args.output)
    if args.demo_update:
        engine.run_demo_update()
    elif args.watch:
        engine.watch(interval_seconds=args.interval)
    else:
        payload = engine.run(force=True)
        bi = payload["business_intelligence"]
        ml = payload["ml_forecast"]
        print("=== GOPA GYM BI & ML PIPELINE SELESAI ===")
        print(f"Tanggal Referensi  : {bi['reference_date_wita']} (WITA)")
        print(f"Produk Aktif Goods : {bi['kpi_summary']['active_goods_catalog_count']} item")
        print(f"Total Pendapatan   : Rp {bi['kpi_summary']['total_revenue_all_time']:,.0f}")
        print(f"Member Baru / Perpanjang (All-Time, incl. backfill): {bi['kpi_summary']['total_new_members_all_time']} baru / {bi['kpi_summary']['total_renewals_all_time']} perpanjang (dari buku: {bi['kpi_summary']['total_backfill_entries_included']})")
        print(f"Member Aktif       : {bi['kpi_summary']['active_members_count']} orang")
        print(f"Golden Hour        : Hari {bi['golden_hour']['peak_day']} | {bi['golden_hour']['peak_hour_wita']}")
        print(f"Model ML Terbaik   : {ml['best_model']}")
        print(f"Prediksi {ml['target_month']}   : Rp {ml['predicted_next_month_revenue']:,.0f}")
        print(f"Output JSON        : {args.output}")


if __name__ == "__main__":
    main()
