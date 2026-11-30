from pathlib import Path
from typing import Any, Dict, Tuple
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.model_selection import KFold
from sklearn.preprocessing import OneHotEncoder

from models.schemas import TrainRequest, TrainResponse
from pipeline.features import (
    CAT_COLS,
    NUM_COLS,
    build_meal_feature_frame,
    compute_dish_taste_map,
    compute_ewma_kg_per_head,
    compute_showup_rates,
)

ARTIFACT_PATH = Path(__file__).resolve().parent.parent / "artifacts" / "headcount_bundle.joblib"


def _make_regressor():
    try:
        from xgboost import XGBRegressor

        return (
            XGBRegressor(
                n_estimators=180,
                max_depth=4,
                learning_rate=0.07,
                subsample=0.9,
                colsample_bytree=0.9,
                objective="reg:squarederror",
                random_state=42,
            ),
            "XGBRegressor",
        )
    except ImportError:
        from sklearn.ensemble import HistGradientBoostingRegressor

        return (
            HistGradientBoostingRegressor(
                max_depth=4, learning_rate=0.08, max_iter=150, random_state=42
            ),
            "HistGradientBoostingRegressor",
        )


def _build_preproc_and_model() -> Tuple[ColumnTransformer, Any, str]:
    reg, backend = _make_regressor()
    preproc = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT_COLS),
            ("num", "passthrough", NUM_COLS),
        ]
    )
    return preproc, reg, backend


def train_and_save(req: TrainRequest) -> TrainResponse:
    if len(req.mealHistory) < 5:
        raise ValueError("Need at least 5 historical meal records to train the headcount model.")

    meal_dicts = [m.model_dump() for m in req.mealHistory]
    dish_dicts = [d.model_dump() for d in req.dishHistory]

    meal_df = pd.DataFrame(meal_dicts)
    dish_df = pd.DataFrame(dish_dicts) if dish_dicts else pd.DataFrame()

    showup_rates = compute_showup_rates(meal_df)
    dish_taste_map = compute_dish_taste_map(dish_df, window=6)
    ewma_kg_per_head = compute_ewma_kg_per_head(dish_df, span=6)

    dish_rating_averages: Dict[str, float] = {}
    if not dish_df.empty and "dishRating" in dish_df.columns:
        rated = dish_df.dropna(subset=["dishRating"])
        if not rated.empty:
            dish_rating_averages = {
                str(k): round(float(v), 3)
                for k, v in rated.groupby("dishName")["dishRating"].mean().items()
            }

    X = build_meal_feature_frame(meal_dicts, showup_rates, dish_taste_map, dish_rating_averages)
    y = meal_df["actualGateScanHeadcount"].astype(float).reset_index(drop=True)

    # Out-of-fold CV predictions for honest metrics & Stage 5 -> 2 90th-percentile residuals
    n_samples = len(X)
    if n_samples >= 10:
        n_splits = min(5, max(2, n_samples // 5))
        kf = KFold(n_splits=n_splits, shuffle=True, random_state=42)
        oof_preds = np.zeros(n_samples)
        for tr_idx, va_idx in kf.split(X):
            fold_prep, fold_reg, _ = _build_preproc_and_model()
            X_tr = fold_prep.fit_transform(X.iloc[tr_idx])
            X_va = fold_prep.transform(X.iloc[va_idx])
            fold_reg.fit(X_tr, y.iloc[tr_idx])
            oof_preds[va_idx] = np.clip(np.round(fold_reg.predict(X_va)), 1, None)
    else:
        tmp_prep, tmp_reg, _ = _build_preproc_and_model()
        X_all = tmp_prep.fit_transform(X)
        tmp_reg.fit(X_all, y)
        oof_preds = np.clip(np.round(tmp_reg.predict(X_all)), 1, None)

    residuals = y.values - oof_preds  # actual - predicted
    abs_pct_errors = (np.abs(residuals) / np.maximum(1.0, y.values)) * 100.0

    cv_mae = float(mean_absolute_error(y, oof_preds))
    cv_rmse = float(root_mean_squared_error(y, oof_preds))
    cv_mape = float(np.mean(abs_pct_errors))

    # Stage 5 -> Stage 2: 90th percentile of residual errors sliced by (hallId, mealType) and dayType
    res_df = meal_df[["hallId", "mealType", "dayType"]].copy()
    res_df["residual"] = residuals

    margins_by_slice: Dict[str, float] = {
        "__GLOBAL__": round(max(0.0, float(np.percentile(residuals, 90))), 2)
    }
    for (hall_id, meal_type), grp in res_df.groupby(["hallId", "mealType"]):
        margins_by_slice[f"{hall_id}::{meal_type}"] = round(
            max(0.0, float(np.percentile(grp["residual"], 90))), 2
        )
    for dtype, grp in res_df.groupby("dayType"):
        margins_by_slice[f"DAYTYPE::{dtype}"] = round(
            max(0.0, float(np.percentile(grp["residual"], 90))), 2
        )

    final_prep, final_reg, backend = _build_preproc_and_model()
    X_final = final_prep.fit_transform(X)
    final_reg.fit(X_final, y)

    ARTIFACT_PATH.parent.mkdir(parents=True, exist_ok=True)
    bundle: Dict[str, Any] = {
        "preproc": final_prep,
        "reg": final_reg,
        "backend": backend,
        "showup_rates": showup_rates,
        "dish_taste_map": dish_taste_map,
        "dish_rating_averages": dish_rating_averages,
        "ewma_kg_per_head": ewma_kg_per_head,
        "margins_by_slice": margins_by_slice,
        "cv_metrics": {"mae": cv_mae, "rmse": cv_rmse, "mape": cv_mape},
    }
    joblib.dump(bundle, ARTIFACT_PATH)

    return TrainResponse(
        status="trained",
        trainedSamples=n_samples,
        cvMae=round(cv_mae, 2),
        cvRmse=round(cv_rmse, 2),
        cvMapePct=round(cv_mape, 2),
        modelBackend=backend,
        learnedShowUpRates=showup_rates,
        dishCount=len([k for k in ewma_kg_per_head.keys() if "::" not in k and k != "__DEFAULT__"]),
    )


def load_bundle() -> Dict[str, Any]:
    if not ARTIFACT_PATH.exists():
        raise FileNotFoundError("ML model artifact not found. Call POST /train first.")
    return joblib.load(ARTIFACT_PATH)
