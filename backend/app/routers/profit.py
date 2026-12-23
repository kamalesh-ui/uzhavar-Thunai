from typing import Literal
from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from app.distance import (
    DEFAULT_RATE_PER_KM_PER_TON,
    estimate_road_distance_km,
    estimate_transport_cost,
)

router = APIRouter(prefix="/api/profit", tags=["profit"])


class ProfitOptionInput(BaseModel):
    label: str = Field(..., min_length=1, max_length=120)
    option_type: Literal["buyer", "market"] = "buyer"
    district: str | None = Field(default=None, max_length=100)
    price_per_kg: float = Field(..., gt=0)
    transport_cost: float | None = Field(default=None, ge=0)
    loading_unloading_cost: float = Field(default=0, ge=0)
    commission_percent: float = Field(default=0, ge=0, le=50)
    other_expenses: float = Field(default=0, ge=0)


class ProfitCalculateRequest(BaseModel):
    crop_name: str = Field(default="Crop", max_length=100)
    quantity_kg: float = Field(..., gt=0)
    farmer_district: str | None = Field(default=None, max_length=100)
    transport_rate_per_km_ton: float = Field(default=DEFAULT_RATE_PER_KM_PER_TON, gt=0, le=200)
    options: list[ProfitOptionInput] = Field(..., min_length=1, max_length=20)


@router.get("/estimate-transport")
async def get_transport_estimate(
    origin: str = Query(..., min_length=1),
    destination: str = Query(..., min_length=1),
    quantity_kg: float = Query(..., gt=0),
    rate_per_km_ton: float = Query(default=DEFAULT_RATE_PER_KM_PER_TON, gt=0, le=200),
):
    """Estimate road distance and transport cost between two Tamil Nadu districts."""
    dist_km = estimate_road_distance_km(origin, destination)
    cost = estimate_transport_cost(dist_km, quantity_kg, rate_per_km_ton)
    return {
        "origin": origin,
        "destination": destination,
        "estimated_distance_km": dist_km,
        "estimated_transport_cost": cost,
        "rate_per_km_ton": rate_per_km_ton,
        "is_estimate": True,
    }


@router.post("/calculate")
async def calculate_profit(payload: ProfitCalculateRequest):
    """
    Calculate estimated net earnings for each buyer/market option.
    If transport_cost is omitted and both districts are provided, estimates it automatically.
    Formula:
      Estimated Net Earnings = Total Selling Amount - Transportation Costs - Other Applicable Expenses
    """
    results = []
    for opt in payload.options:
        dist_km = estimate_road_distance_km(payload.farmer_district, opt.district)
        transport_is_estimated = False
        if opt.transport_cost is None:
            auto_cost = estimate_transport_cost(
                dist_km, payload.quantity_kg, payload.transport_rate_per_km_ton
            )
            transport_cost = auto_cost if auto_cost is not None else 0.0
            transport_is_estimated = auto_cost is not None
        else:
            transport_cost = opt.transport_cost

        gross = round(payload.quantity_kg * opt.price_per_kg, 2)
        commission_amount = round(gross * (opt.commission_percent / 100.0), 2)
        other_total = round(
            opt.loading_unloading_cost + commission_amount + opt.other_expenses, 2
        )
        net = round(gross - transport_cost - other_total, 2)
        effective_price = round(net / payload.quantity_kg, 2)

        results.append(
            {
                "label": opt.label,
                "option_type": opt.option_type,
                "district": opt.district,
                "estimated_distance_km": dist_km,
                "price_per_kg": opt.price_per_kg,
                "gross_amount": gross,
                "transport_cost": round(transport_cost, 2),
                "transport_is_estimated": transport_is_estimated,
                "loading_unloading_cost": round(opt.loading_unloading_cost, 2),
                "commission_percent": opt.commission_percent,
                "commission_amount": commission_amount,
                "other_expenses": round(opt.other_expenses, 2),
                "total_deductions": round(transport_cost + other_total, 2),
                "estimated_net_earnings": net,
                "effective_price_per_kg": effective_price,
            }
        )

    results.sort(key=lambda x: x["estimated_net_earnings"], reverse=True)
    best = results[0]

    explanation_en = (
        f"For {payload.quantity_kg:g} kg of {payload.crop_name}, '{best['label']}' "
        f"gives the highest estimated net earnings of ₹{best['estimated_net_earnings']:,.2f} "
        f"(Gross ₹{best['gross_amount']:,.2f} − Transport ₹{best['transport_cost']:,.2f} "
        f"− Other Expenses ₹{best['total_deductions'] - best['transport_cost']:,.2f})."
    )
    explanation_ta = (
        f"{payload.quantity_kg:g} கிலோ {payload.crop_name}-க்கு '{best['label']}' "
        f"அதிகபட்ச மதிப்பிடப்பட்ட நிகர வருமானமான ₹{best['estimated_net_earnings']:,.2f} தருகிறது "
        f"(மொத்த விற்பனை ₹{best['gross_amount']:,.2f} − போக்குவரத்து ₹{best['transport_cost']:,.2f} "
        f"− பிற செலவுகள் ₹{best['total_deductions'] - best['transport_cost']:,.2f})."
    )

    return {
        "is_estimate": True,
        "disclaimer_en": "These calculations are estimates only and not guaranteed earnings.",
        "disclaimer_ta": "இந்த கணக்கீடுகள் மதிப்பீடுகள் மட்டுமே; உத்தரவாதமான வருமானம் அல்ல.",
        "recommended": best,
        "results": results,
        "explanation_en": explanation_en,
        "explanation_ta": explanation_ta,
    }
