from typing import List
import numpy as np
import pandas as pd

from models.schemas import (
    BreakdownMetric,
    DishTasteSignal,
    DishWasteAnalysis,
    EvaluateRequest,
    EvaluateResponse,
    WorstMealEntry,
)
from pipeline.features import compute_dish_taste_map, compute_ewma_kg_per_head


def _group_breakdown(df: pd.DataFrame, col: str) -> List[BreakdownMetric]:
    out: List[BreakdownMetric] = []
    for grp_val, grp in df.groupby(col):
        out.append(
            BreakdownMetric(
                group=str(grp_val),
                count=int(len(grp)),
                mapePct=round(float(grp["absPctError"].mean()), 2),
                meanSignedError=round(float(grp["forecastError"].mean()), 2),
                overPredictedPct=round(float((grp["forecastError"] < 0).mean() * 100.0), 1),
                underPredictedPct=round(float((grp["forecastError"] > 0).mean() * 100.0), 1),
            )
        )
    return sorted(out, key=lambda x: x.mapePct, reverse=True)


def evaluate_system(req: EvaluateRequest) -> EvaluateResponse:
    # Stage 5: Forecast accuracy (comparing saved base prediction before margin vs actual gate scan)
    scored = [
        m.model_dump()
        for m in req.mealHistory
        if m.predictedHeadcount is not None and m.actualGateScanHeadcount > 0
    ]

    if scored:
        mdf = pd.DataFrame(scored)
        # Positive error => actual > predicted (under-count); negative => over-count
        mdf["forecastError"] = mdf["actualGateScanHeadcount"] - mdf["predictedHeadcount"]
        mdf["absPctError"] = (
            mdf["forecastError"].abs() / np.maximum(1, mdf["actualGateScanHeadcount"])
        ) * 100.0

        overall_mape = round(float(mdf["absPctError"].mean()), 2)
        over_pct = round(float((mdf["forecastError"] < 0).mean() * 100.0), 1)
        under_pct = round(float((mdf["forecastError"] > 0).mean() * 100.0), 1)
        mean_signed = round(float(mdf["forecastError"].mean()), 2)

        by_meal = _group_breakdown(mdf, "mealType")
        by_hall = _group_breakdown(mdf, "hallId")
        by_day = _group_breakdown(mdf, "dayType")

        worst_df = mdf.sort_values("absPctError", ascending=False).head(5)
        worst5 = [
            WorstMealEntry(
                scheduleDate=str(r.scheduleDate),
                hallId=str(r.hallId),
                mealType=str(r.mealType),
                dayType=str(r.dayType),
                predictedHeadcount=int(r.predictedHeadcount),
                actualGateScanHeadcount=int(r.actualGateScanHeadcount),
                forecastError=int(r.forecastError),
                absPctError=round(float(r.absPctError), 2),
            )
            for r in worst_df.itertuples()
        ]
    else:
        overall_mape, over_pct, under_pct, mean_signed = 0.0, 0.0, 0.0, 0.0
        by_meal, by_hall, by_day, worst5 = [], [], [], []

    # Stage 6: Waste analysis, Food consumed, Portion check, & 5-6 meal rolling Taste signal
    alerts: List[str] = []
    recent_waste_entries: List[DishWasteAnalysis] = []
    taste_signals: List[DishTasteSignal] = []

    if req.dishHistory:
        ddf = pd.DataFrame([d.model_dump() for d in req.dishHistory]).sort_values(
            ["scheduleDate", "mealType"]
        )
        norms = compute_ewma_kg_per_head(ddf, span=6)
        taste_map = compute_dish_taste_map(ddf, window=req.rollingWindowMeals)

        for d_name, info in sorted(taste_map.items()):
            meals_eval = min(req.rollingWindowMeals, int((ddf["dishName"] == d_name).sum()))
            sig = str(info["signal"])
            waste_pct = float(info["wastePct"])
            alert_msg = None
            if sig == "DISLIKED":
                alert_msg = (
                    f"Taste Alert: '{d_name}' averaged {waste_pct:.1f}% plate waste over "
                    f"last {meals_eval} meals (DISLIKED) — review recipe or reduce prep factor."
                )
                alerts.append(alert_msg)
            taste_signals.append(
                DishTasteSignal(
                    dishName=d_name,
                    mealsEvaluated=meals_eval,
                    rollingPlateWastePct=waste_pct,
                    tasteSignal=sig,  # type: ignore[arg-type]
                    alert=alert_msg,
                )
            )

        for r in ddf.tail(25).itertuples():
            food_served = max(0.0, float(r.foodMadeKg - r.kitchenSurplusKg))
            food_consumed = max(0.0, float(food_served - r.plateWasteKg))
            needed = r.predictedNeededKg

            if needed is not None and needed > 0:
                diff = float(r.foodMadeKg - needed)
                if diff > max(2.0, 0.08 * needed):
                    ex_status = "EXCESS"
                elif r.shortageKg > 0 or diff < -max(2.0, 0.08 * needed):
                    ex_status = "SHORTAGE"
                else:
                    ex_status = "BALANCED"
            else:
                diff = float(r.kitchenSurplusKg - r.shortageKg)
                ex_status = (
                    "SHORTAGE"
                    if r.shortageKg > 0
                    else ("EXCESS" if r.kitchenSurplusKg > 3.0 else "BALANCED")
                )

            served_per_head = food_served / max(1, int(r.actualHeadcount))
            norm_per_head = norms.get(
                f"{r.hallId}::{r.dishName}", norms.get(str(r.dishName), norms["__DEFAULT__"])
            )
            portion_dev = ((served_per_head - norm_per_head) / max(0.001, norm_per_head)) * 100.0
            if portion_dev >= 15.0:
                p_status = "OVER_PORTION"
                alerts.append(
                    f"Portion Check ({r.scheduleDate} {r.hallId} {r.mealType}): '{r.dishName}' served "
                    f"+{portion_dev:.1f}% above norm ({served_per_head:.3f} vs {norm_per_head:.3f} kg/head)."
                )
            elif portion_dev <= -15.0:
                p_status = "UNDER_PORTION"
                alerts.append(
                    f"Portion Check ({r.scheduleDate} {r.hallId} {r.mealType}): '{r.dishName}' served "
                    f"{portion_dev:.1f}% below norm ({served_per_head:.3f} vs {norm_per_head:.3f} kg/head)."
                )
            else:
                p_status = "NORMAL"

            recent_waste_entries.append(
                DishWasteAnalysis(
                    dishName=str(r.dishName),
                    hallId=str(r.hallId),
                    scheduleDate=str(r.scheduleDate),
                    mealType=str(r.mealType),
                    foodMadeKg=round(float(r.foodMadeKg), 2),
                    foodServedKg=round(food_served, 2),
                    foodConsumedKg=round(food_consumed, 2),
                    predictedNeededKg=round(float(needed), 2) if needed is not None else None,
                    excessOrShortageStatus=ex_status,  # type: ignore[arg-type]
                    excessOrShortageKg=round(diff, 2),
                    servedPerHeadKg=round(served_per_head, 4),
                    normPerHeadKg=round(norm_per_head, 4),
                    portionStatus=p_status,  # type: ignore[arg-type]
                    portionDeviationPct=round(portion_dev, 2),
                )
            )

    return EvaluateResponse(
        overallMapePct=overall_mape,
        overPredictedPct=over_pct,
        underPredictedPct=under_pct,
        meanSignedError=mean_signed,
        byMealType=by_meal,
        byHall=by_hall,
        byDayType=by_day,
        worst5Meals=worst5,
        recentWasteEntries=list(reversed(recent_waste_entries)),
        tasteSignals=taste_signals,
        alerts=alerts[:15],
    )
