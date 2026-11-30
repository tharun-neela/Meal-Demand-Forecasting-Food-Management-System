from typing import Dict, List
import numpy as np
import pandas as pd

from models.schemas import DishPrepPlan, PredictRequest, PredictResponse
from pipeline.features import build_meal_feature_frame, compute_dish_taste_map
from pipeline.trainer import load_bundle


def _closed_loop_adjustment(req: PredictRequest) -> float:
    """
    Stage 6 -> Stage 2 closed-loop safety margin rule:
    recent kitchen excess lowers safety margin; recent shortage raises it.
    """
    if not req.recentDishLogs:
        return 1.0

    relevant = [
        d for d in req.recentDishLogs if d.hallId == req.hallId and d.mealType == req.mealType
    ]
    if not relevant:
        relevant = req.recentDishLogs

    total_made = sum(d.foodMadeKg for d in relevant)
    total_surplus = sum(d.kitchenSurplusKg for d in relevant)
    total_shortage = sum(d.shortageKg for d in relevant)
    if total_made <= 0:
        return 1.0

    net_excess_ratio = (total_surplus - total_shortage) / total_made
    return round(float(np.clip(1.0 - 1.5 * net_excess_ratio, 0.75, 1.25)), 3)


def predict_meal(req: PredictRequest) -> PredictResponse:
    bundle = load_bundle()
    preproc = bundle["preproc"]
    reg = bundle["reg"]
    showup_rates: Dict[str, float] = bundle["showup_rates"]
    dish_taste_map: Dict[str, Dict] = dict(bundle.get("dish_taste_map", {}))
    dish_rating_averages: Dict[str, float] = dict(bundle.get("dish_rating_averages", {}))
    ewma_kg_per_head: Dict[str, float] = bundle.get("ewma_kg_per_head", {"__DEFAULT__": 0.18})
    margins_by_slice: Dict[str, float] = bundle.get("margins_by_slice", {"__GLOBAL__": 12.0})

    # Refresh taste signals & dish ratings if recent logs / ratings were passed at inference time
    if req.recentDishLogs:
        recent_df = pd.DataFrame([d.model_dump() for d in req.recentDishLogs])
        fresh_taste = compute_dish_taste_map(recent_df, window=6)
        dish_taste_map.update(fresh_taste)

    dish_names = [d.dishName for d in req.dishes]
    all_ratings: List[float] = []
    for d in req.dishes:
        if d.historicalRatings:
            avg_r = float(np.mean(d.historicalRatings))
            dish_rating_averages[d.dishName] = avg_r
            all_ratings.append(avg_r)

    mean_rating = float(np.mean(all_ratings)) if all_ratings else None

    feat_df = build_meal_feature_frame(
        [
            {
                "hallId": req.hallId,
                "scheduleDate": req.scheduleDate,
                "mealType": req.mealType,
                "dayType": req.dayType,
                "weather": req.weather,
                "registeredStudents": req.registeredStudents,
                "pollYesCount": req.pollYesCount,
                "pollNoCount": req.pollNoCount,
                "noResponseCount": req.noResponseCount,
                "meanDishRating": mean_rating,
                "dishNames": dish_names,
            }
        ],
        showup_rates=showup_rates,
        dish_taste_map=dish_taste_map,
        dish_rating_averages=dish_rating_averages,
    )

    X_trans = preproc.transform(feat_df)
    raw_pred = float(reg.predict(X_trans)[0])
    predicted_headcount = int(np.clip(round(raw_pred), 1, req.registeredStudents))

    # Stage 2 + 5 + 6 Uncertainty Margin
    hm_margin = margins_by_slice.get(f"{req.hallId}::{req.mealType}")
    dt_margin = margins_by_slice.get(f"DAYTYPE::{req.dayType}")
    global_margin = margins_by_slice.get("__GLOBAL__", 12.0)

    candidates = [m for m in [hm_margin, dt_margin] if m is not None]
    base_margin_90 = float(np.mean(candidates)) if candidates else float(global_margin)

    adj_factor = _closed_loop_adjustment(req)
    uncertainty_margin = int(np.ceil(base_margin_90 * adj_factor))
    headcount_to_cook_for = min(req.registeredStudents, predicted_headcount + uncertainty_margin)

    # Stage 3 & Stage 4: Per-dish preparation guidance
    dish_plans: List[DishPrepPlan] = []
    for d in req.dishes:
        kg_head = float(
            ewma_kg_per_head.get(
                f"{req.hallId}::{d.dishName}",
                ewma_kg_per_head.get(d.dishName, ewma_kg_per_head.get("__DEFAULT__", 0.18)),
            )
        )
        predicted_food_kg = round(headcount_to_cook_for * kg_head * d.safetyBufferRatio, 2)
        t_info = dish_taste_map.get(d.dishName, {})
        dish_plans.append(
            DishPrepPlan(
                dishName=d.dishName,
                foodQuantityPerHeadKg=round(kg_head, 4),
                safetyBufferRatio=d.safetyBufferRatio,
                predictedFoodKg=predicted_food_kg,
                tasteSignal=str(t_info.get("signal", "NEUTRAL")),  # type: ignore[arg-type]
                avgPlateWastePct=float(t_info.get("wastePct", 10.0)),
            )
        )

    row0 = feat_df.iloc[0]
    explanations = {
        "pollEstimate": float(row0["pollEstimate"]),
        "learnedShowUpRate": float(row0["learnedShowUpRate"]),
        "menuDemandScore": float(row0["menuDemandScore"]),
        "meanDishRating": float(row0["meanDishRating"]),
        "menuPopularityMultiplier": float(row0["menuPopularityMultiplier"]),
        "modelDeltaOverPoll": round(float(predicted_headcount - float(row0["pollEstimate"])), 2),
    }

    return PredictResponse(
        hallId=req.hallId,
        scheduleDate=req.scheduleDate,
        mealType=req.mealType,
        learnedShowUpRate=float(row0["learnedShowUpRate"]),
        pollEstimate=float(row0["pollEstimate"]),
        menuPopularityMultiplier=float(row0["menuPopularityMultiplier"]),
        predictedHeadcount=predicted_headcount,
        baseUncertaintyMargin90=round(base_margin_90, 2),
        closedLoopAdjustmentFactor=adj_factor,
        uncertaintyMargin=uncertainty_margin,
        headcountToCookFor=headcount_to_cook_for,
        dishPrepPlans=dish_plans,
        explanations=explanations,
        modelBackend=bundle.get("backend", "XGBRegressor"),
    )
