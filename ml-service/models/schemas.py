from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

DayType = Literal["REGULAR", "WEEKEND", "EXAM", "EVENT", "HOLIDAY"]
WeatherType = Literal["CLEAR", "RAINY", "HOT", "COLD"]


class DishHistoryRecord(BaseModel):
    hallId: str
    scheduleDate: str  # YYYY-MM-DD
    mealType: str
    dishName: str
    foodMadeKg: float = Field(ge=0)
    kitchenSurplusKg: float = Field(ge=0, default=0.0)
    shortageKg: float = Field(ge=0, default=0.0)
    plateWasteKg: float = Field(ge=0, default=0.0)
    actualHeadcount: int = Field(gt=0)
    predictedNeededKg: Optional[float] = None
    dishRating: Optional[float] = Field(default=None, ge=1.0, le=5.0)


class MealHistoryRecord(BaseModel):
    hallId: str
    scheduleDate: str  # YYYY-MM-DD
    mealType: str
    dayType: DayType = "REGULAR"
    weather: WeatherType = "CLEAR"
    registeredStudents: int = Field(gt=0)
    pollYesCount: int = Field(ge=0)
    pollNoCount: int = Field(ge=0)
    noResponseCount: int = Field(ge=0)
    actualGateScanHeadcount: int = Field(gt=0)
    predictedHeadcount: Optional[int] = None  # saved before uncertainty margin
    meanDishRating: Optional[float] = Field(default=None, ge=1.0, le=5.0)
    dishNames: List[str] = Field(default_factory=list)


class TrainRequest(BaseModel):
    mealHistory: List[MealHistoryRecord]
    dishHistory: List[DishHistoryRecord] = Field(default_factory=list)


class TrainResponse(BaseModel):
    status: str
    trainedSamples: int
    cvMae: float
    cvRmse: float
    cvMapePct: float
    modelBackend: str
    learnedShowUpRates: Dict[str, float]
    dishCount: int


class DishInput(BaseModel):
    dishName: str
    historicalRatings: List[float] = Field(default_factory=list)
    safetyBufferRatio: float = Field(default=1.08, ge=1.0, le=1.5)


class PredictRequest(BaseModel):
    hallId: str
    scheduleDate: str  # YYYY-MM-DD
    mealType: str
    dayType: DayType = "REGULAR"
    weather: WeatherType = "CLEAR"
    registeredStudents: int = Field(gt=0)
    pollYesCount: int = Field(ge=0)
    pollNoCount: int = Field(ge=0)
    noResponseCount: int = Field(ge=0)
    dishes: List[DishInput] = Field(default_factory=list)
    recentDishLogs: List[DishHistoryRecord] = Field(default_factory=list)


class DishPrepPlan(BaseModel):
    dishName: str
    foodQuantityPerHeadKg: float
    safetyBufferRatio: float
    predictedFoodKg: float
    tasteSignal: Literal["LIKED", "NEUTRAL", "DISLIKED"]
    avgPlateWastePct: float


class PredictResponse(BaseModel):
    hallId: str
    scheduleDate: str
    mealType: str
    learnedShowUpRate: float
    pollEstimate: float
    menuPopularityMultiplier: float
    predictedHeadcount: int
    baseUncertaintyMargin90: float
    closedLoopAdjustmentFactor: float
    uncertaintyMargin: int
    headcountToCookFor: int
    dishPrepPlans: List[DishPrepPlan]
    explanations: Dict[str, float]
    modelBackend: str


class EvaluateRequest(BaseModel):
    mealHistory: List[MealHistoryRecord]
    dishHistory: List[DishHistoryRecord] = Field(default_factory=list)
    rollingWindowMeals: int = Field(default=6, ge=5, le=10)


class BreakdownMetric(BaseModel):
    group: str
    count: int
    mapePct: float
    meanSignedError: float
    overPredictedPct: float
    underPredictedPct: float


class WorstMealEntry(BaseModel):
    scheduleDate: str
    hallId: str
    mealType: str
    dayType: str
    predictedHeadcount: int
    actualGateScanHeadcount: int
    forecastError: int
    absPctError: float


class DishWasteAnalysis(BaseModel):
    dishName: str
    hallId: str
    scheduleDate: str
    mealType: str
    foodMadeKg: float
    foodServedKg: float
    foodConsumedKg: float
    predictedNeededKg: Optional[float]
    excessOrShortageStatus: Literal["EXCESS", "SHORTAGE", "BALANCED"]
    excessOrShortageKg: float
    servedPerHeadKg: float
    normPerHeadKg: float
    portionStatus: Literal["OVER_PORTION", "UNDER_PORTION", "NORMAL"]
    portionDeviationPct: float


class DishTasteSignal(BaseModel):
    dishName: str
    mealsEvaluated: int
    rollingPlateWastePct: float
    tasteSignal: Literal["LIKED", "NEUTRAL", "DISLIKED"]
    alert: Optional[str] = None


class EvaluateResponse(BaseModel):
    overallMapePct: float
    overPredictedPct: float
    underPredictedPct: float
    meanSignedError: float
    byMealType: List[BreakdownMetric]
    byHall: List[BreakdownMetric]
    byDayType: List[BreakdownMetric]
    worst5Meals: List[WorstMealEntry]
    recentWasteEntries: List[DishWasteAnalysis]
    tasteSignals: List[DishTasteSignal]
    alerts: List[str]
