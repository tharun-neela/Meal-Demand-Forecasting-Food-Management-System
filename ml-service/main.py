from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from models.schemas import (
    EvaluateRequest,
    EvaluateResponse,
    PredictRequest,
    PredictResponse,
    TrainRequest,
    TrainResponse,
)
from pipeline.evaluator import evaluate_system
from pipeline.predictor import predict_meal
from pipeline.trainer import ARTIFACT_PATH, train_and_save

app = FastAPI(title="LPU Mess Demand Forecasting & Waste ML Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "modelTrained": ARTIFACT_PATH.exists()}


@app.post("/train", response_model=TrainResponse)
def train_endpoint(req: TrainRequest):
    try:
        return train_and_save(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/predict", response_model=PredictResponse)
def predict_endpoint(req: PredictRequest):
    try:
        return predict_meal(req)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/evaluate", response_model=EvaluateResponse)
def evaluate_endpoint(req: EvaluateRequest):
    return evaluate_system(req)
