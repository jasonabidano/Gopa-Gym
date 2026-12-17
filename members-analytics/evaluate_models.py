import argparse
import json
import os
from datetime import datetime

import numpy as np
import pandas as pd
from dotenv import load_dotenv
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    mean_absolute_error,
    mean_absolute_percentage_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)

from pipeline import clean_member_name, load_data_from_csv, load_data_from_db

FEATURE_COLS = ["frequency", "recency_months", "active_prev_month", "near_gym"]
TOP_VILLAGES = {"Manggis", "Buitan", "Ulakan", "Sengkidu"}


def prepare_dataset(db_url: str | None, csv_path: str) -> tuple[pd.DataFrame, str]:
    """Load dan bersihkan dataset transaksi valid."""
    if db_url:
        df = load_data_from_db(db_url)
        source = "Supabase PostgreSQL (Live)"
    else:
        df = load_data_from_csv(csv_path)
        source = f"Local CSV ({csv_path})"

    if df.empty:
        raise ValueError("Dataset kosong, evaluasi dibatalkan.")

    df = df.copy()
    df["tanggal_bayar"] = pd.to_datetime(df["tanggal_bayar"])
    df["bulan"] = df["tanggal_bayar"].dt.to_period("M")
    df["member_name"] = df["nama"].apply(clean_member_name)
    df = df.sort_values(["tanggal_bayar", "id"]).reset_index(drop=True)
    return df, source


def evaluate_forecasting_model(df_valid: pd.DataFrame) -> dict:
    """Evaluasi Model 1 (Linear Regression Trend) dengan in-sample & walk-forward validation."""
    monthly_agg = (
        df_valid.groupby("bulan")
        .agg(total_transaksi=("id", "count"))
        .reset_index()
        .sort_values("bulan")
    )

    latest_period = monthly_agg["bulan"].max()
    is_latest_partial = df_valid["tanggal_bayar"].max().day < 25
    if is_latest_partial and len(monthly_agg) > 3:
        complete_months = monthly_agg[monthly_agg["bulan"] < latest_period].copy()
    else:
        complete_months = monthly_agg.copy()

    complete_months = complete_months.reset_index(drop=True)
    complete_months["t"] = np.arange(1, len(complete_months) + 1)

    X_all = complete_months[["t"]]
    y_all = complete_months["total_transaksi"]
    full_model = LinearRegression().fit(X_all, y_all)
    y_pred_in = full_model.predict(X_all)

    in_sample = {
        "jumlah_bulan_lengkap": int(len(complete_months)),
        "mae": round(float(mean_absolute_error(y_all, y_pred_in)), 2),
        "rmse": round(float(root_mean_squared_error(y_all, y_pred_in)), 2),
        "mape_persen": round(float(mean_absolute_percentage_error(y_all, y_pred_in) * 100), 2),
        "r2": round(float(r2_score(y_all, y_pred_in)), 3),
        "slope_per_bulan": round(float(full_model.coef_[0]), 3),
        "intercept": round(float(full_model.intercept_), 3),
    }

    # Walk-forward (expanding window) out-of-sample validation: minimal 3 bulan latih
    wf_rows = []
    min_train = 3
    for i in range(min_train, len(complete_months)):
        train_df = complete_months.iloc[:i]
        test_row = complete_months.iloc[i]

        lr = LinearRegression().fit(train_df[["t"]], train_df["total_transaksi"])
        pred_lr = float(lr.predict(pd.DataFrame({"t": [test_row["t"]]}))[0])
        pred_naive = float(train_df["total_transaksi"].iloc[-1])
        pred_ma3 = float(train_df["total_transaksi"].tail(3).mean())
        actual = float(test_row["total_transaksi"])

        wf_rows.append(
            {
                "bulan": str(test_row["bulan"]),
                "aktual": int(actual),
                "pred_linear": round(pred_lr, 1),
                "pred_naive": round(pred_naive, 1),
                "pred_ma3": round(pred_ma3, 1),
                "error_linear": round(abs(actual - pred_lr), 2),
            }
        )

    if wf_rows:
        y_true = [r["aktual"] for r in wf_rows]
        p_lr = [r["pred_linear"] for r in wf_rows]
        p_naive = [r["pred_naive"] for r in wf_rows]
        p_ma3 = [r["pred_ma3"] for r in wf_rows]

        walk_forward = {
            "jumlah_fold": len(wf_rows),
            "linear_regression": {
                "mae": round(float(mean_absolute_error(y_true, p_lr)), 2),
                "rmse": round(float(root_mean_squared_error(y_true, p_lr)), 2),
                "mape_persen": round(float(mean_absolute_percentage_error(y_true, p_lr) * 100), 2),
            },
            "baseline_naive_last_month": {
                "mae": round(float(mean_absolute_error(y_true, p_naive)), 2),
                "rmse": round(float(root_mean_squared_error(y_true, p_naive)), 2),
                "mape_persen": round(float(mean_absolute_percentage_error(y_true, p_naive) * 100), 2),
            },
            "baseline_moving_avg_3m": {
                "mae": round(float(mean_absolute_error(y_true, p_ma3)), 2),
                "rmse": round(float(root_mean_squared_error(y_true, p_ma3)), 2),
                "mape_persen": round(float(mean_absolute_percentage_error(y_true, p_ma3) * 100), 2),
            },
            "detail_per_bulan": wf_rows,
        }
    else:
        walk_forward = {"catatan": "Jumlah bulan lengkap kurang dari 4 untuk walk-forward."}

    return {
        "model": "Linear Regression (Trend)",
        "catatan_bulan_parsial": (
            f"Bulan {latest_period} dikecualikan karena tanggal maks < 25"
            if is_latest_partial and len(monthly_agg) > 3
            else "Semua bulan dimasukkan"
        ),
        "in_sample": in_sample,
        "walk_forward_out_of_sample": walk_forward,
    }


def build_renewal_panel(df_valid: pd.DataFrame) -> tuple[pd.DataFrame, list]:
    """Bangun panel RFM bulanan sesuai logika pipeline.py."""
    monthly_periods = sorted(df_valid["bulan"].unique())
    is_latest_partial = df_valid["tanggal_bayar"].max().day < 25
    if is_latest_partial and len(monthly_periods) > 3:
        months_sorted = monthly_periods[:-1]
    else:
        months_sorted = monthly_periods

    latest_per_member = (
        df_valid.sort_values("tanggal_bayar").groupby("member_name").last().reset_index()
    )
    member_address_map = latest_per_member.set_index("member_name")["alamat"].to_dict()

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
            near_gym = 1 if member_address_map.get(m, "") in TOP_VILLAGES else 0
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

    return pd.DataFrame(panel_rows), months_sorted


def compute_classification_metrics(y_true: np.ndarray, probs: np.ndarray, threshold: float = 0.5) -> dict:
    """Hitung metrik klasifikasi & kalibrasi probabilitas."""
    preds = (probs >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, preds, labels=[0, 1]).ravel()
    has_both_classes = len(np.unique(y_true)) == 2
    return {
        "jumlah_sampel": int(len(y_true)),
        "positif_aktual": int(np.sum(y_true)),
        "rasio_positif": round(float(np.mean(y_true)), 3),
        "roc_auc": round(float(roc_auc_score(y_true, probs)), 3) if has_both_classes else None,
        "f1_score": round(float(f1_score(y_true, preds, zero_division=0)), 3),
        "precision": round(float(precision_score(y_true, preds, zero_division=0)), 3),
        "recall": round(float(recall_score(y_true, preds, zero_division=0)), 3),
        "accuracy": round(float(accuracy_score(y_true, preds)), 3),
        "log_loss": round(float(log_loss(y_true, probs, labels=[0, 1])), 3),
        "brier_score": round(float(brier_score_loss(y_true, probs)), 3),
        "confusion_matrix": {
            "tp": int(tp),
            "fp": int(fp),
            "tn": int(tn),
            "fn": int(fn),
        },
    }


def evaluate_renewal_model(df_valid: pd.DataFrame) -> dict:
    """Evaluasi Model 2 (Logistic Regression RFM) dengan expanding-window & threshold analysis."""
    panel_df, months_sorted = build_renewal_panel(df_valid)
    panel_months = sorted(panel_df["target_bulan"].unique())

    if len(panel_months) < 2:
        return {"error": "Bulan panel tidak cukup untuk evaluasi temporal."}

    # 1. Holdout bulan terakhir (sama seperti pipeline.py)
    last_eval_m = panel_months[-1]
    train_last = panel_df[panel_df["target_bulan"] < last_eval_m]
    test_last = panel_df[panel_df["target_bulan"] == last_eval_m]
    clf_last = LogisticRegression(random_state=42).fit(
        train_last[FEATURE_COLS], train_last["target_renew"]
    )
    probs_last = clf_last.predict_proba(test_last[FEATURE_COLS])[:, 1]
    holdout_metrics = compute_classification_metrics(
        test_last["target_renew"].to_numpy(), probs_last, threshold=0.5
    )

    # 2. Analisis threshold sesuai segmentasi bisnis (0.40, 0.50, 0.70)
    threshold_analysis = {}
    y_last = test_last["target_renew"].to_numpy()
    for th in [0.40, 0.50, 0.70]:
        preds_th = (probs_last >= th).astype(int)
        threshold_analysis[f"threshold_{th:.2f}"] = {
            "precision": round(float(precision_score(y_last, preds_th, zero_division=0)), 3),
            "recall": round(float(recall_score(y_last, preds_th, zero_division=0)), 3),
            "f1_score": round(float(f1_score(y_last, preds_th, zero_division=0)), 3),
            "prediksi_positif": int(np.sum(preds_th)),
        }

    # 3. Expanding-window temporal validation across all testable months (minimal 2 bulan panel latih)
    expanding_rows = []
    all_y_true = []
    all_probs = []
    for idx in range(2, len(panel_months)):
        m_test = panel_months[idx]
        tr = panel_df[panel_df["target_bulan"] < m_test]
        te = panel_df[panel_df["target_bulan"] == m_test]
        if len(np.unique(tr["target_renew"])) < 2:
            continue
        clf_i = LogisticRegression(random_state=42).fit(tr[FEATURE_COLS], tr["target_renew"])
        p_i = clf_i.predict_proba(te[FEATURE_COLS])[:, 1]
        y_i = te["target_renew"].to_numpy()
        m_metrics = compute_classification_metrics(y_i, p_i, threshold=0.5)
        m_metrics["target_bulan"] = str(m_test)
        expanding_rows.append(m_metrics)
        all_y_true.extend(y_i.tolist())
        all_probs.extend(p_i.tolist())

    pooled_metrics = (
        compute_classification_metrics(np.array(all_y_true), np.array(all_probs), threshold=0.5)
        if all_y_true
        else None
    )

    # 4. Koefisien model final untuk interpretabilitas fitur
    final_clf = LogisticRegression(random_state=42).fit(
        panel_df[FEATURE_COLS], panel_df["target_renew"]
    )
    coefficients = {
        feat: round(float(coef), 4)
        for feat, coef in zip(FEATURE_COLS, final_clf.coef_[0])
    }
    coefficients["intercept"] = round(float(final_clf.intercept_[0]), 4)

    return {
        "model": "Logistic Regression (RFM Behavior)",
        "total_panel_rows": int(len(panel_df)),
        "holdout_bulan_terakhir": {
            "target_bulan": str(last_eval_m),
            **holdout_metrics,
        },
        "analisis_threshold_holdout": threshold_analysis,
        "expanding_window_cv": {
            "pooled_metrics": pooled_metrics,
            "per_bulan": expanding_rows,
        },
        "koefisien_fitur": coefficients,
    }


def print_summary(report: dict) -> None:
    """Cetak ringkasan evaluasi yang mudah dibaca di terminal."""
    print("=" * 64)
    print("EVALUASI MODEL MACHINE LEARNING - GOPA GYM ANALYTICS")
    print("=" * 64)
    print(f"Sumber Data : {report['sumber_data']}")
    print(f"Total Baris : {report['total_baris_valid']} transaksi valid")

    f_eval = report["evaluasi_forecasting"]
    print("\n[1] MODEL FORECASTING: Linear Regression (Trend)")
    ins = f_eval["in_sample"]
    print(
        f"  - In-Sample ({ins['jumlah_bulan_lengkap']} bln): "
        f"MAE={ins['mae']} | RMSE={ins['rmse']} | MAPE={ins['mape_persen']}% | R2={ins['r2']}"
    )
    wf = f_eval["walk_forward_out_of_sample"]
    if "linear_regression" in wf:
        lr = wf["linear_regression"]
        nv = wf["baseline_naive_last_month"]
        ma = wf["baseline_moving_avg_3m"]
        print(f"  - Walk-Forward Out-of-Sample ({wf['jumlah_fold']} fold):")
        print(f"      Linear Regression : MAE={lr['mae']} | RMSE={lr['rmse']} | MAPE={lr['mape_persen']}%")
        print(f"      Baseline Naive    : MAE={nv['mae']} | RMSE={nv['rmse']} | MAPE={nv['mape_persen']}%")
        print(f"      Baseline MA(3)    : MAE={ma['mae']} | RMSE={ma['rmse']} | MAPE={ma['mape_persen']}%")

    r_eval = report["evaluasi_renewal_propensity"]
    print("\n[2] MODEL RENEWAL PROPENSITY: Logistic Regression (RFM)")
    ho = r_eval["holdout_bulan_terakhir"]
    cm = ho["confusion_matrix"]
    print(
        f"  - Holdout ({ho['target_bulan']}, n={ho['jumlah_sampel']}): "
        f"AUC={ho['roc_auc']} | F1={ho['f1_score']} | "
        f"Precision={ho['precision']} | Recall={ho['recall']} | Acc={ho['accuracy']}"
    )
    print(
        f"    Kalibrasi: LogLoss={ho['log_loss']} | Brier={ho['brier_score']} | "
        f"CM(TP={cm['tp']}, FP={cm['fp']}, TN={cm['tn']}, FN={cm['fn']})"
    )
    pooled = r_eval["expanding_window_cv"]["pooled_metrics"]
    if pooled:
        print(
            f"  - Expanding-Window CV (Pooled, n={pooled['jumlah_sampel']}): "
            f"AUC={pooled['roc_auc']} | F1={pooled['f1_score']} | "
            f"Precision={pooled['precision']} | Recall={pooled['recall']} | Acc={pooled['accuracy']}"
        )
    print("  - Koefisien Fitur:")
    for k, v in r_eval["koefisien_fitur"].items():
        print(f"      {k:<20}: {v:+.4f}")
    print("=" * 64)


def main():
    parser = argparse.ArgumentParser(description="Evaluasi komprehensif model ML Gopa Gym.")
    parser.add_argument("--db", action="store_true", help="Gunakan DATABASE_URL dari .env (live Supabase)")
    parser.add_argument(
        "--csv",
        default="data/data_member_gopa_gym_2026-v2.csv",
        help="Path CSV lokal jika tidak memakai --db",
    )
    parser.add_argument(
        "--out",
        default="evaluation_report.json",
        help="Path file output JSON laporan evaluasi",
    )
    args = parser.parse_args()

    load_dotenv()
    db_url = os.getenv("DATABASE_URL") if args.db else None
    df_valid, source = prepare_dataset(db_url=db_url, csv_path=args.csv)

    report = {
        "generated_at": datetime.now().strftime("%Y-%m-%dT%H:%M:%S+08:00"),
        "sumber_data": source,
        "total_baris_valid": int(len(df_valid)),
        "evaluasi_forecasting": evaluate_forecasting_model(df_valid),
        "evaluasi_renewal_propensity": evaluate_renewal_model(df_valid),
    }

    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    print_summary(report)
    print(f"Laporan lengkap tersimpan di: {args.out}")


if __name__ == "__main__":
    main()
