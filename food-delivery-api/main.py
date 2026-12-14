from pathlib import Path
from typing import Literal

import pandas as pd
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from xgboost import XGBRegressor

BASE = Path(__file__).parent
model = XGBRegressor()
model.load_model(BASE / "models" / "xgb_best.json")
FEATURES = list(model.get_booster().feature_names)

from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
# The model's tree splits are on raw values (age 20-50, km 1.5-21), so
# standard_scaler.pkl must NOT be applied: scaled input gives wrong results.

TRAFFIC = {"Low": 0, "Medium": 1, "High": 2, "Jam": 3}


class Order(BaseModel):
    age: int = Field(29, ge=18, le=60)
    rating: float = Field(4.6, ge=1, le=5)
    distance_km: float = Field(9, gt=0, le=30)
    order_hour: int = Field(18, ge=0, le=23)
    traffic: Literal["Low", "Medium", "High", "Jam"] = "Medium"
    weather: Literal["Cloudy", "Fog", "Sandstorms", "Stormy", "Sunny", "Windy"] = "Sunny"
    order_type: Literal["Buffet", "Drinks", "Meal", "Snack"] = "Meal"
    vehicle: Literal["bicycle", "electric_scooter", "motorcycle", "scooter"] = "motorcycle"
    vehicle_condition: int = Field(1, ge=0, le=3)
    multiple_deliveries: int = Field(1, ge=0, le=3)
    festival: Literal["No", "Yes"] = "No"
    city: Literal["Metropolitan", "Semi-Urban", "Urban"] = "Metropolitan"


def to_features(o: Order) -> pd.DataFrame:
    row = dict.fromkeys(FEATURES, 0)
    row.update(
        Delivery_person_Age=o.age,
        Delivery_person_Ratings=o.rating,
        distance_km=o.distance_km,
        order_hour=o.order_hour,
        Road_traffic_density=TRAFFIC[o.traffic],
        Vehicle_condition=o.vehicle_condition,
        multiple_deliveries=o.multiple_deliveries,
    )
    # One-hot columns. Cloudy, Buffet, bicycle, No and Metropolitan are the
    # dropped baseline categories, so they stay all zeros.
    for name in (
        f"Weatherconditions_{o.weather}",
        f"Type_of_order_{o.order_type}",
        f"Type_of_vehicle_{o.vehicle}",
        f"Festival_{o.festival}",
        f"City_{o.city}",
    ):
        if name in row:
            row[name] = 1
    return pd.DataFrame([row], columns=FEATURES)


app = FastAPI(title="Food Delivery Time API")
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


@app.get("/")
def home():
    return FileResponse(BASE / "static" / "index.html")


@app.get("/health")
def health():
    return {"status": "ok", "features": len(FEATURES)}


@app.post("/predict")
def predict(order: Order):
    minutes = float(model.predict(to_features(order))[0])
    return {"predicted_minutes": round(minutes, 1)}