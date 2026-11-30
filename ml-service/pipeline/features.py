from datetime import datetime
from typing import Dict, List
import numpy as np
import pandas as pd

CAT_COLS = ["hallId", "mealType", "dayType", "weather"]
NUM_COLS = [
    "dayOfWeek",
    "isWeekend",
    "registeredStudents",
    "pollYesCount",
    "pollNoCount",
    "noResponseCount",
    "learnedShowUpRate",
    "pollEstimate",
    "pollYesRatio",
    "noResponseRatio",
    "meanDishRating",
    "menuDemandScore",
    "menuPopularityMultiplier",
]


def compute_dish_taste_map(
    dish_df: pd.DataFrame, window: int = 6
) -> Dict[str, Dict[str, float | str]]:
    """Stage 6: 5-to-6 meal rolling plate-waste ratio -> Stage 2 menu demand."""
    if dish_df.empty:
        return {}
    df = dish_df.sort_values(["scheduleDate", "mealType"]).copy()
    df["foodServedKg"] = np.maximum(0.0, df["foodMadeKg"] - df["kitchenSurplusKg"])

    taste_map: Dict[str, Dict[str, float | str]] = {}
    for dish_name, grp in df.groupby("dishName"):
        recent = grp.tail(window)
        served_sum = float(recent["foodServedKg"].sum())
        waste_sum = float(recent["plateWasteKg"].sum())
        waste_pct = (waste_sum / max(0.01, served_sum)) * 100.0 if served_sum > 0 else 10.0

        if waste_pct >= 18.0:
            signal = "DISLIKED"
            demand_score = 0.88
        elif waste_pct <= 9.0:
            signal = "LIKED"
            demand_score = 1.10
        else:
            signal = "NEUTRAL"
            demand_score = 1.00

        taste_map[str(dish_name)] = {
            "wastePct": round(waste_pct, 2),
            "signal": signal,
            "demandScore": demand_score,
        }
    return taste_map


def compute_showup_rates(meal_df: pd.DataFrame) -> Dict[str, float]:
    """Learn show-up rate per hallId::mealType plus a __GLOBAL__ fallback."""
    if meal_df.empty:
        return {"__GLOBAL__": 0.92}

    rates: Dict[str, float] = {}
    total_yes = max(1, int(meal_df["pollYesCount"].sum()))
    global_rate = float(np.clip(meal_df["actualGateScanHeadcount"].sum() / total_yes, 0.50, 1.25))
    rates["__GLOBAL__"] = round(global_rate, 4)

    for (hall_id, meal_type), grp in meal_df.groupby(["hallId", "mealType"]):
        yes_sum = max(1, int(grp["pollYesCount"].sum()))
        rate = float(np.clip(grp["actualGateScanHeadcount"].sum() / yes_sum, 0.50, 1.25))
        rates[f"{hall_id}::{meal_type}"] = round(rate, 4)
    return rates


def build_meal_feature_frame(
    records: List[dict],
    showup_rates: Dict[str, float],
    dish_taste_map: Dict[str, Dict[str, float | str]],
    dish_rating_averages: Dict[str, float],
) -> pd.DataFrame:
    rows = []
    global_rate = showup_rates.get("__GLOBAL__", 0.92)

    for rec in records:
        dt = datetime.strptime(rec["scheduleDate"], "%Y-%m-%d")
        key = f"{rec['hallId']}::{rec['mealType']}"
        learned_rate = float(showup_rates.get(key, global_rate))

        poll_yes = int(rec["pollYesCount"])
        poll_no = int(rec["pollNoCount"])
        no_resp = int(rec["noResponseCount"])
        reg = max(1, int(rec["registeredStudents"]))

        dish_names = rec.get("dishNames") or []
        if rec.get("meanDishRating") is not None:
            mean_rating = float(rec["meanDishRating"])
        elif dish_names:
            r_vals = [dish_rating_averages.get(d, 3.5) for d in dish_names]
            mean_rating = float(np.mean(r_vals))
        else:
            mean_rating = 3.5

        if dish_names:
            demand_vals = [float(dish_taste_map.get(d, {}).get("demandScore", 1.0)) for d in dish_names]
            menu_demand_score = float(np.mean(demand_vals))
        else:
            menu_demand_score = 1.0

        feedback_factor = 0.88 + 0.04 * mean_rating  # 1.0 -> 0.92, 5.0 -> 1.08
        popularity_mult = float(np.clip(0.55 * feedback_factor + 0.45 * menu_demand_score, 0.80, 1.20))

        rows.append(
            {
                "hallId": rec["hallId"],
                "mealType": rec["mealType"],
                "dayType": rec["dayType"],
                "weather": rec["weather"],
                "dayOfWeek": dt.weekday(),
                "isWeekend": 1 if dt.weekday() >= 5 else 0,
                "registeredStudents": reg,
                "pollYesCount": poll_yes,
                "pollNoCount": poll_no,
                "noResponseCount": no_resp,
                "learnedShowUpRate": learned_rate,
                "pollEstimate": round(poll_yes * learned_rate, 2),
                "pollYesRatio": round(poll_yes / reg, 4),
                "noResponseRatio": round(no_resp / reg, 4),
                "meanDishRating": round(mean_rating, 3),
                "menuDemandScore": round(menu_demand_score, 4),
                "menuPopularityMultiplier": round(popularity_mult, 4),
            }
        )

    return pd.DataFrame(rows)


def compute_ewma_kg_per_head(dish_df: pd.DataFrame, span: int = 6) -> Dict[str, float]:
    """Stage 3: EWMA(foodServedKg / actualHeadcount) per dish (and hall::dish)."""
    if dish_df.empty:
        return {"__DEFAULT__": 0.18}

    df = dish_df.sort_values(["scheduleDate", "mealType"]).copy()
    df["foodServedKg"] = np.maximum(0.0, df["foodMadeKg"] - df["kitchenSurplusKg"])
    df["kgPerHead"] = df["foodServedKg"] / np.maximum(1, df["actualHeadcount"])

    norms: Dict[str, float] = {
        "__DEFAULT__": round(float(np.clip(df["kgPerHead"].median(), 0.05, 0.45)), 4)
    }

    for dish_name, grp in df.groupby("dishName"):
        ewma_val = float(grp["kgPerHead"].ewm(span=span, adjust=True).mean().iloc[-1])
        norms[str(dish_name)] = round(float(np.clip(ewma_val, 0.03, 0.60)), 4)

    for (hall_id, dish_name), grp in df.groupby(["hallId", "dishName"]):
        ewma_val = float(grp["kgPerHead"].ewm(span=span, adjust=True).mean().iloc[-1])
        norms[f"{hall_id}::{dish_name}"] = round(float(np.clip(ewma_val, 0.03, 0.60)), 4)

    return norms
