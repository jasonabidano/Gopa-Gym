"""
Gopa Gym Business Intelligence & Machine Learning Pipeline (Supabase + Local CSV)
=================================================================================
Disesuaikan mengikuti pola `members-analytics/pipeline.py` tanpa overlap:
- Sumber data:
  1. Mode Live (Render / Supabase): membaca 9 tabel ERD v0.5 langsung dari PostgreSQL (`DATABASE_URL`).
  2. Mode Lokal (Offline / Testing): membaca 9 file CSV di folder `--data-dir`.
- Target penyimpanan Supabase:
  Tabel `public.dashboard_analytics` pada baris `id = 2` (baris `id = 1` khusus `members-analytics`).
- Aturan bisnis Gopa Gym v0.5:
  - `is_backfill = True` TETAP dihitung untuk jumlah member baru (`activation`), perpanjangan (`renewal`),
    member aktif, dan rasio retensi; namun dikecualikan dari rekap omzet kasir.
  - 100% dinamis terhadap produk baru (`products.kind` = 'goods' / 'visit').
  - Zona waktu: WITA (`Asia/Makassar`).
  - Fallback aman jika data produksi di Supabase masih < 45 hari.
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import time
import uuid
import warnings
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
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
    """Engine BI & ML reaktif dan dinamis untuk Gopa Gym (Supabase & CSV)."""

    def __init__(self, data_dir: str = "gopa_gym_data", output_path: str = "bi_dashboard_output.json"):
        self.data_dir = data_dir
        self.output_path = output_path
        self.last_fingerprint = None

    def compute_data_fingerprint(self) -> str:
        """Menghitung SHA-256 gabungan seluruh file CSV lokal untuk mode --watch."""
        hasher = hashlib.sha256()
        for tbl in REQUIRED_TABLES:
            fpath = os.path.join(self.data_dir, f"{tbl}.csv")
            if not os.path.exists(fpath):
                raise FileNotFoundError(
                    f"File tabel tidak ditemukan: {fpath}\n"
                    f"Pastikan folder --data-dir berisi 9 file CSV tabel ERD v0.5."
                )
            hasher.update(tbl.encode("utf-8"))
            with open(fpath, "rb") as f:
                while True:
                    chunk = f.read(65536)
                    if not chunk:
                        break
                    hasher.update(chunk)
        return hasher.hexdigest()

    @staticmethod
    def compute_tables_fingerprint(tables: dict) -> str:
        """Menghitung SHA-256 fingerprint dari DataFrame live Supabase."""
        hasher = hashlib.sha256()
        for tbl in REQUIRED_TABLES:
            df = tables[tbl]
            hasher.update(tbl.encode("utf-8"))
            hasher.update(str(len(df)).encode("utf-8"))
            if not df.empty:
                hasher.update(pd.util.hash_pandas_object(df, index=False).values.tobytes())
        return hasher.hexdigest()

    def load_tables_from_csv(self) -> dict:
        """Memuat 9 tabel CSV lokal."""
        return {tbl: pd.read_csv(os.path.join(self.data_dir, f"{tbl}.csv")) for tbl in REQUIRED_TABLES}

    @staticmethod
    def load_tables_from_supabase(db_url: str) -> dict:
        """Memuat 9 tabel ERD v0.5 langsung dari PostgreSQL Supabase (driver psycopg v3)."""
        from sqlalchemy import create_engine, text

        clean_url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", db_url)
        engine = create_engine(clean_url, pool_pre_ping=True)
        tables = {}
        with engine.connect() as conn:
            for tbl in REQUIRED_TABLES:
                tables[tbl] = pd.read_sql_query(text(f'SELECT * FROM public."{tbl}"'), conn)
        return tables

    @staticmethod
    def _to_wita(series: pd.Series) -> pd.Series:
        return pd.to_datetime(series, utc=True, errors="coerce").dt.tz_convert(WITA_TZ)

    def build_daily_revenue_series(self, tables: dict) -> pd.DataFrame:
        """
        Menyusun deret waktu harian (WITA):
        - `new_members` & `renewals`: SEMUA periode valid (`voided_at IS NULL`), TERMASUK `is_backfill = True`.
        - `membership_revenue`: hanya `voided_at IS NULL` dan `is_backfill == False`.
        - `backfill_membership_revenue`: dicatat terpisah sebagai referensi buku lama.
        - `visit_revenue` & `product_revenue`: dinamis dari `sales` (`voided_at IS NULL`) & `products.kind`.
        """
        df_ms = tables["memberships"].copy()
        df_pay = tables["payments"].copy()
        df_sales = tables["sales"].copy()
        df_items = tables["sale_items"].copy()
        df_prod = tables["products"].copy()

        valid_ms = df_ms[df_ms["voided_at"].isna()].copy()
        valid_ms_ids = set(valid_ms["id"])

        if not df_pay.empty:
            df_pay["is_backfill"] = df_pay["is_backfill"].astype(str).str.lower().isin(["true", "1"])
            all_valid_pay = df_pay[df_pay["membership_id"].isin(valid_ms_ids)].copy()
            all_valid_pay["paid_wita"] = self._to_wita(all_valid_pay["paid_at"])
            all_valid_pay["date"] = all_valid_pay["paid_wita"].dt.date
            all_valid_pay = all_valid_pay.merge(
                valid_ms[["id", "type"]], left_on="membership_id", right_on="id", suffixes=("", "_ms")
            )
        else:
            all_valid_pay = pd.DataFrame(columns=["date", "type", "is_backfill", "amount"])

        if not all_valid_pay.empty:
            daily_member_counts = all_valid_pay.groupby("date").agg(
                new_members=("type", lambda s: int((s == "activation").sum())),
                renewals=("type", lambda s: int((s == "renewal").sum())),
                backfill_members=("is_backfill", lambda s: int(s.sum())),
            )
            daily_ms_rev = all_valid_pay[~all_valid_pay["is_backfill"]].groupby("date").agg(
                membership_revenue=("amount", "sum")
            )
            daily_backfill_rev = all_valid_pay[all_valid_pay["is_backfill"]].groupby("date").agg(
                backfill_membership_revenue=("amount", "sum")
            )
        else:
            daily_member_counts = pd.DataFrame(columns=["new_members", "renewals", "backfill_members"])
            daily_ms_rev = pd.DataFrame(columns=["membership_revenue"])
            daily_backfill_rev = pd.DataFrame(columns=["backfill_membership_revenue"])

        valid_sales = df_sales[df_sales["voided_at"].isna()].copy() if not df_sales.empty else pd.DataFrame()
        if not valid_sales.empty and not df_items.empty and not df_prod.empty:
            valid_sales["sold_wita"] = self._to_wita(valid_sales["sold_at"])
            valid_sales["date"] = valid_sales["sold_wita"].dt.date
            items_joined = (
                df_items.merge(valid_sales[["id", "date", "method"]], left_on="sale_id", right_on="id", suffixes=("", "_sale"))
                .merge(df_prod[["id", "name", "kind", "unit"]], left_on="product_id", right_on="id", suffixes=("", "_prod"))
            )
            daily_visit = items_joined[items_joined["kind"] == "visit"].groupby("date").agg(
                visit_revenue=("subtotal", "sum"),
                daily_visitors=("quantity", "sum"),
            )
            daily_goods = items_joined[items_joined["kind"] == "goods"].groupby("date").agg(
                product_revenue=("subtotal", "sum"),
                product_units=("quantity", "sum"),
            )
        else:
            daily_visit = pd.DataFrame(columns=["visit_revenue", "daily_visitors"])
            daily_goods = pd.DataFrame(columns=["product_revenue", "product_units"])

        all_dates = []
        if not all_valid_pay.empty:
            all_dates.extend([all_valid_pay["date"].min(), all_valid_pay["date"].max()])
        if not valid_sales.empty:
            all_dates.extend([valid_sales["date"].min(), valid_sales["date"].max()])

        if not all_dates:
            today_wita = datetime.now(WITA_OFFSET).date()
            all_dates = [today_wita, today_wita]

        full_idx = pd.date_range(min(all_dates), max(all_dates), freq="D").date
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
            "membership_revenue", "backfill_membership_revenue", "visit_revenue", "product_revenue",
            "new_members", "renewals", "backfill_members", "daily_visitors", "product_units",
        ]
        for col in int_cols:
            daily[col] = daily[col].astype(int)

        daily["total_revenue"] = daily["membership_revenue"] + daily["visit_revenue"] + daily["product_revenue"]
        daily = daily.reset_index()
        daily["date_dt"] = pd.to_datetime(daily["date"])
        daily["month"] = daily["date_dt"].dt.strftime("%Y-%m")
        return daily

    def compute_business_intelligence(self, tables: dict, daily: pd.DataFrame) -> dict:
        """Menghitung KPI BI operasional, tren pendapatan, restock produk, dan Golden Hour."""
        df_members = tables["members"].copy()
        df_ms = tables["memberships"].copy()
        df_pay = tables["payments"].copy()
        df_sales = tables["sales"].copy()
        df_items = tables["sale_items"].copy()
        df_prod = tables["products"].copy()
        df_ci = tables["checkins"].copy()

        ref_date = daily["date"].max()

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

        valid_ms = df_ms[df_ms["voided_at"].isna()].copy() if not df_ms.empty else pd.DataFrame()
        if not valid_ms.empty:
            valid_ms["start_dt"] = pd.to_datetime(valid_ms["start_date"]).dt.date
            valid_ms["end_dt"] = pd.to_datetime(valid_ms["end_date"]).dt.date
            active_member_ids = set(valid_ms[(valid_ms["start_dt"] <= ref_date) & (valid_ms["end_dt"] >= ref_date)]["member_id"])
            expiring_soon_ids = set(valid_ms[(valid_ms["end_dt"] >= ref_date) & (valid_ms["end_dt"] <= ref_date + timedelta(days=7))]["member_id"])
        else:
            active_member_ids, expiring_soon_ids = set(), set()

        if not df_pay.empty and not valid_ms.empty:
            df_pay["is_backfill"] = df_pay["is_backfill"].astype(str).str.lower().isin(["true", "1"])
            valid_pay = df_pay[(~df_pay["is_backfill"]) & (df_pay["membership_id"].isin(set(valid_ms["id"])))]
            pm_pay = valid_pay.groupby("method")["amount"].sum()
        else:
            pm_pay = pd.Series(dtype=float)

        valid_sales = df_sales[df_sales["voided_at"].isna()].copy() if not df_sales.empty else pd.DataFrame()
        pm_sales = valid_sales.groupby("method")["total"].sum() if not valid_sales.empty else pd.Series(dtype=float)
        pm_total = pm_pay.add(pm_sales, fill_value=0).astype(int)
        payment_methods_summary = {m: int(pm_total.get(m, 0)) for m in ["cash", "transfer", "qris"]}

        # Top Products & Restock Priority (100% dinamis)
        goods_catalog = df_prod[df_prod["kind"] == "goods"][["id", "name", "unit", "price", "is_active"]].copy() if not df_prod.empty else pd.DataFrame()
        goods_export = []
        active_goods_count = 0

        if not goods_catalog.empty:
            goods_catalog["unit"] = goods_catalog["unit"].fillna("pcs").replace("", "pcs")
            goods_catalog["is_active"] = goods_catalog["is_active"].astype(str).str.lower().isin(["true", "1"])
            active_goods_count = int(goods_catalog["is_active"].sum())

            if not valid_sales.empty and not df_items.empty:
                valid_sales["sold_wita"] = self._to_wita(valid_sales["sold_at"])
                valid_sales["date"] = valid_sales["sold_wita"].dt.date
                items_goods = df_items.merge(
                    valid_sales[["id", "date"]], left_on="sale_id", right_on="id", suffixes=("", "_sale")
                ).merge(goods_catalog[["id"]], left_on="product_id", right_on="id", suffixes=("", "_prod"))
                goods_all = items_goods.groupby("product_id", as_index=False).agg(total_qty=("quantity", "sum"), total_revenue=("subtotal", "sum"))
                goods_30d = items_goods[items_goods["date"] > (ref_date - timedelta(days=30))].groupby("product_id", as_index=False).agg(
                    qty_last_30d=("quantity", "sum"), rev_last_30d=("subtotal", "sum")
                )
            else:
                goods_all = pd.DataFrame(columns=["product_id", "total_qty", "total_revenue"])
                goods_30d = pd.DataFrame(columns=["product_id", "qty_last_30d", "rev_last_30d"])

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
            goods_export = goods_summary[[
                "id", "name", "unit", "price", "is_active",
                "total_qty", "total_revenue", "qty_last_30d", "rev_last_30d",
                "avg_daily_qty_30d", "recommended_weekly_restock", "restock_priority",
            ]].to_dict(orient="records")

        # Golden Hour / Jam Ramai (checkins + Tamu Harian)
        traffic_parts = []
        if not df_ci.empty:
            ci_wita = self._to_wita(df_ci["checked_in_at"]).dropna()
            traffic_parts.append(pd.DataFrame({"dow": ci_wita.dt.dayofweek, "hour": ci_wita.dt.hour, "count": 1}))

        if not valid_sales.empty and not df_items.empty and not df_prod.empty:
            if "sold_wita" not in valid_sales.columns:
                valid_sales["sold_wita"] = self._to_wita(valid_sales["sold_at"])
            visit_sales = (
                df_items.merge(df_prod[df_prod["kind"] == "visit"][["id"]], left_on="product_id", right_on="id", suffixes=("", "_p"))
                .merge(valid_sales[["id", "sold_wita"]], left_on="sale_id", right_on="id", suffixes=("", "_s"))
            )
            if not visit_sales.empty:
                traffic_parts.append(pd.DataFrame({
                    "dow": visit_sales["sold_wita"].dt.dayofweek,
                    "hour": visit_sales["sold_wita"].dt.hour,
                    "count": visit_sales["quantity"].astype(int),
                }))

        if traffic_parts:
            traffic = pd.concat(traffic_parts, ignore_index=True)
            heatmap_df = traffic.groupby(["dow", "hour"], as_index=False)["count"].sum()
            heatmap_df["day_name"] = heatmap_df["dow"].map(DAY_NAMES_ID)
            top_slots = heatmap_df.sort_values("count", ascending=False).head(5)
            busiest_days = traffic.groupby("dow", as_index=False)["count"].sum().sort_values("count", ascending=False)
            busiest_days["day_name"] = busiest_days["dow"].map(DAY_NAMES_ID)
            busiest_hours = traffic.groupby("hour", as_index=False)["count"].sum().sort_values("count", ascending=False)

            golden_hour_obj = {
                "peak_day": busiest_days.iloc[0]["day_name"],
                "peak_hour_wita": f"{int(busiest_hours.iloc[0]['hour']):02d}:00 - {int(busiest_hours.iloc[0]['hour'])+1:02d}:00 WITA",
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
            }
        else:
            golden_hour_obj = {"peak_day": "-", "peak_hour_wita": "-", "top_5_slots": [], "by_day": [], "by_hour": []}

        total_new_members = int(daily["new_members"].sum())
        total_renewals = int(daily["renewals"].sum())
        total_backfill_members = int(daily["backfill_members"].sum())
        active_dem = df_members[df_members["deleted_at"].isna()] if not df_members.empty else pd.DataFrame()

        return {
            "reference_date_wita": ref_date.isoformat(),
            "kpi_summary": {
                "total_revenue_all_time": int(daily["total_revenue"].sum()),
                "backfill_membership_revenue_all_time": int(daily["backfill_membership_revenue"].sum()),
                "revenue_last_30_days": rev_last_30,
                "revenue_prev_30_days": rev_prev_30,
                "growth_30d_pct": growth_30d_pct,
                "daily_revenue_mean": round(float(daily["total_revenue"].mean()), 2),
                "daily_revenue_std": round(float(daily["total_revenue"].std(ddof=0)), 2),
                "active_members_count": len(active_member_ids),
                "expiring_in_7_days_count": len(expiring_soon_ids),
                "total_members_registered": int(len(active_dem)),
                "total_new_members_all_time": total_new_members,
                "total_renewals_all_time": total_renewals,
                "total_backfill_entries_included": total_backfill_members,
                "active_goods_catalog_count": active_goods_count,
                "renewal_rate_pct": round(total_renewals / max(1, total_renewals + total_new_members) * 100, 2),
                "revenue_composition": {
                    "membership": int(daily["membership_revenue"].sum()),
                    "daily_visit": int(daily["visit_revenue"].sum()),
                    "products_supplements": int(daily["product_revenue"].sum()),
                },
                "payment_methods": payment_methods_summary,
            },
            "monthly_trend": monthly.to_dict(orient="records"),
            "top_products_restock": goods_export,
            "golden_hour": golden_hour_obj,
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
        """Prediksi pendapatan bulan depan (dengan fallback otomatis jika data < 45 hari)."""
        last_dt = daily["date_dt"].max()
        next_month_start = pd.Timestamp(year=last_dt.year + (1 if last_dt.month == 12 else 0), month=(1 if last_dt.month == 12 else last_dt.month + 1), day=1)
        next_month_end = pd.Timestamp(year=next_month_start.year + (1 if next_month_start.month == 12 else 0), month=(1 if next_month_start.month == 12 else next_month_start.month + 1), day=1) - pd.Timedelta(days=1)

        if len(daily) < 45:
            avg_daily = float(daily["total_revenue"].mean()) if not daily.empty else 0.0
            forecast_rows = [
                {"date": d.strftime("%Y-%m-%d"), "predicted_revenue": int(round(avg_daily))}
                for d in pd.date_range(next_month_start, next_month_end, freq="D")
            ]
            total_pred = int(sum(r["predicted_revenue"] for r in forecast_rows))
            return {
                "target_month": next_month_start.strftime("%Y-%m"),
                "best_model": "Moving Average Fallback (data < 45 hari)",
                "predicted_next_month_revenue": total_pred,
                "confidence_interval": {
                    "lower_bound": int(round(total_pred * 0.85)),
                    "upper_bound": int(round(total_pred * 1.15)),
                },
                "model_benchmark": [],
                "daily_forecast": forecast_rows,
            }

        feat_df = self._create_ml_features(daily).dropna().reset_index(drop=True)
        feature_cols = [
            "dow", "day_of_month", "month_num", "is_weekend", "is_payday_window", "trend_idx",
            "dow_sin", "dow_cos", "month_sin", "month_cos",
            "lag_1", "lag_7", "lag_14", "lag_30",
            "rolling_mean_7", "rolling_std_7", "rolling_mean_30",
        ]

        test_horizon = min(30, max(7, len(feat_df) // 6))
        train_df, test_df = feat_df.iloc[:-test_horizon], feat_df.iloc[-test_horizon:]
        X_train, y_train = train_df[feature_cols], train_df["total_revenue"]
        X_test, y_test = test_df[feature_cols], test_df["total_revenue"]

        candidates = {
            "Ridge Regression": Ridge(alpha=10.0),
            "Random Forest": RandomForestRegressor(n_estimators=150, max_depth=8, random_state=42, n_jobs=-1),
            "Gradient Boosting": GradientBoostingRegressor(n_estimators=120, max_depth=3, learning_rate=0.06, random_state=42),
        }

        benchmark, best_name, best_mae, best_model_cls = [], None, float("inf"), None
        for name, model in candidates.items():
            model.fit(X_train, y_train)
            preds = np.maximum(0, model.predict(X_test))
            mae = float(mean_absolute_error(y_test, preds))
            rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
            agg_mape = abs(float(y_test.sum()) - float(preds.sum())) / max(1.0, float(y_test.sum())) * 100.0
            benchmark.append({"model": name, "daily_mae": round(mae, 2), "daily_rmse": round(rmse, 2), "horizon_total_error_pct": round(agg_mape, 2)})
            if mae < best_mae:
                best_mae, best_name, best_model_cls = mae, name, model

        best_model_cls.fit(feat_df[feature_cols], feat_df["total_revenue"])

        history = daily[["date_dt", "total_revenue"]].copy().sort_values("date_dt").reset_index(drop=True)
        forecast_rows = []
        cur_dt = last_dt + pd.Timedelta(days=1)

        while cur_dt <= next_month_end:
            idx_t = len(history)
            rev_vals = history["total_revenue"].values
            dow, dom, mnum = cur_dt.dayofweek, cur_dt.day, cur_dt.month
            row_feat = pd.DataFrame([{
                "dow": dow, "day_of_month": dom, "month_num": mnum,
                "is_weekend": int(dow >= 5), "is_payday_window": int((dom <= 5) or (dom >= 25)),
                "trend_idx": idx_t,
                "dow_sin": np.sin(2 * np.pi * dow / 7.0), "dow_cos": np.cos(2 * np.pi * dow / 7.0),
                "month_sin": np.sin(2 * np.pi * mnum / 12.0), "month_cos": np.cos(2 * np.pi * mnum / 12.0),
                "lag_1": rev_vals[-1],
                "lag_7": rev_vals[-7] if len(rev_vals) >= 7 else rev_vals.mean(),
                "lag_14": rev_vals[-14] if len(rev_vals) >= 14 else rev_vals.mean(),
                "lag_30": rev_vals[-30] if len(rev_vals) >= 30 else rev_vals.mean(),
                "rolling_mean_7": float(np.mean(rev_vals[-7:])),
                "rolling_std_7": float(np.std(rev_vals[-7:], ddof=1)) if len(rev_vals) >= 7 else 0.0,
                "rolling_mean_30": float(np.mean(rev_vals[-30:])),
            }])
            pred_val = max(0.0, float(best_model_cls.predict(row_feat[feature_cols])[0]))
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

        tables = self.load_tables_from_csv()
        daily = self.build_daily_revenue_series(tables)
        payload = {
            "schema_version": "gopa-gym-bi-ml-v1.3-supabase-ready",
            "source": "Local CSV",
            "updated_at": datetime.now(WITA_OFFSET).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "data_fingerprint_sha256": fp,
            "business_intelligence": self.compute_business_intelligence(tables, daily),
            "ml_forecast": self.train_and_forecast_next_month(daily),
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
                    res = self.run(force=True)
                    print(f"[{datetime.now(WITA_OFFSET).strftime('%H:%M:%S WITA')}] Updated! Prediksi {res['ml_forecast']['target_month']}: Rp {res['ml_forecast']['predicted_next_month_revenue']:,.0f}")
                time.sleep(interval_seconds)
        except KeyboardInterrupt:
            print("\n[WATCH] Dihentikan.")


def run_bi_pipeline(db_url: str | None = None, data_dir: str = "gopa_gym_data") -> dict:
    """
    Entrypoint utama (meniru `run_full_pipeline` di `members-analytics/pipeline.py`).
    - Jika `db_url` diisi: membaca langsung dari PostgreSQL Supabase.
    - Jika `db_url` None: membaca dari folder CSV lokal (`data_dir`).
    """
    engine = GopaGymAnalyticsEngine(data_dir=data_dir)
    if db_url:
        tables = engine.load_tables_from_supabase(db_url)
        source_label = "Supabase PostgreSQL (Live)"
        fp = engine.compute_tables_fingerprint(tables)
    else:
        tables = engine.load_tables_from_csv()
        source_label = "Local CSV"
        fp = engine.compute_data_fingerprint()

    daily = engine.build_daily_revenue_series(tables)
    return {
        "schema_version": "gopa-gym-bi-ml-v1.3-supabase-ready",
        "source": source_label,
        "updated_at": datetime.now(WITA_OFFSET).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "data_fingerprint_sha256": fp,
        "business_intelligence": engine.compute_business_intelligence(tables, daily),
        "ml_forecast": engine.train_and_forecast_next_month(daily),
    }


def main():
    parser = argparse.ArgumentParser(description="Gopa Gym BI & ML Pipeline (Supabase & Local CSV)")
    parser.add_argument("--data-dir", default="gopa_gym_data", help="Folder berisi 9 file CSV tabel Gopa Gym")
    parser.add_argument("--output", default="bi_dashboard_output.json", help="Path output JSON payload")
    parser.add_argument("--watch", action="store_true", help="Mode pantau otomatis untuk CSV lokal")
    parser.add_argument("--interval", type=int, default=5, help="Interval pengecekan detik (untuk --watch)")
    args = parser.parse_args()

    engine = GopaGymAnalyticsEngine(data_dir=args.data_dir, output_path=args.output)
    if args.watch:
        engine.watch(interval_seconds=args.interval)
    else:
        payload = engine.run(force=True)
        bi, ml = payload["business_intelligence"], payload["ml_forecast"]
        print("=== GOPA GYM BI & ML PIPELINE SELESAI ===")
        print(f"Total Pendapatan   : Rp {bi['kpi_summary']['total_revenue_all_time']:,.0f}")
        print(f"Golden Hour        : {bi['golden_hour']['peak_day']} | {bi['golden_hour']['peak_hour_wita']}")
        print(f"Prediksi {ml['target_month']}   : Rp {ml['predicted_next_month_revenue']:,.0f} ({ml['best_model']})")
        print(f"Output JSON        : {args.output}")


if __name__ == "__main__":
    main()
