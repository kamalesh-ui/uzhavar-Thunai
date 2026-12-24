from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.auth import get_current_user, get_supabase_admin, require_role
from app.routers.notifications import create_notification

router = APIRouter(prefix="/api/equipment", tags=["equipment"])

EquipmentType = Literal["tractor", "drone", "harvester", "rotavator", "cultivator", "other"]
RentalType = Literal["hourly", "half_day", "full_day"]


class EquipmentCreate(BaseModel):
    equipment_type: EquipmentType
    title: str = Field(..., min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    state: str = Field(default="Tamil Nadu", max_length=100)
    district: str = Field(..., min_length=1, max_length=100)
    hourly_rate: float | None = Field(default=None, gt=0)
    half_day_rate: float | None = Field(default=None, gt=0)
    full_day_rate: float | None = Field(default=None, gt=0)


class EquipmentUpdate(BaseModel):
    is_available: bool | None = None
    hourly_rate: float | None = Field(default=None, gt=0)
    half_day_rate: float | None = Field(default=None, gt=0)
    full_day_rate: float | None = Field(default=None, gt=0)


class RentalRequestCreate(BaseModel):
    equipment_id: str
    rental_type: RentalType
    start_time: datetime
    end_time: datetime


class RentalStatusUpdate(BaseModel):
    status: Literal["confirmed", "rejected", "cancelled"]


def _has_confirmed_overlap(client, equipment_id: str, start_iso: str, end_iso: str, exclude_id: str | None = None) -> bool:
    """Return True if any confirmed booking overlaps [start_iso, end_iso)."""
    query = (
        client.table("rental_requests")
        .select("id")
        .eq("equipment_id", equipment_id)
        .eq("status", "confirmed")
        .lt("start_time", end_iso)
        .gt("end_time", start_iso)
    )
    if exclude_id:
        query = query.neq("id", exclude_id)
    resp = query.execute()
    return bool(resp.data)


def _compute_cost(listing: dict, rental_type: RentalType, start_dt: datetime, end_dt: datetime) -> float:
    hours = max((end_dt - start_dt).total_seconds() / 3600.0, 0)
    if rental_type == "hourly":
        rate = listing.get("hourly_rate")
        if not rate:
            raise HTTPException(status_code=400, detail="Hourly rate is not offered for this equipment.")
        return round(float(rate) * max(hours, 1), 2)
    if rental_type == "half_day":
        rate = listing.get("half_day_rate")
        if not rate:
            raise HTTPException(status_code=400, detail="Half-day rate is not offered for this equipment.")
        return round(float(rate), 2)
    rate = listing.get("full_day_rate")
    if not rate:
        raise HTTPException(status_code=400, detail="Full-day rate is not offered for this equipment.")
    days = max(hours / 24.0, 1)
    return round(float(rate) * round(days, 2), 2)


@router.get("/listings")
async def list_equipment(
    equipment_type: EquipmentType | None = Query(default=None),
    district: str | None = Query(default=None),
    only_available: bool = Query(default=True),
):
    client = get_supabase_admin()
    query = (
        client.table("equipment_listings")
        .select("*, profiles!equipment_listings_owner_id_fkey(full_name, phone, district, is_verified)")
        .order("created_at", desc=True)
    )
    if only_available:
        query = query.eq("is_available", True)
    if equipment_type:
        query = query.eq("equipment_type", equipment_type)
    if district:
        query = query.ilike("district", f"%{district.strip()}%")
    resp = query.execute()
    return {"listings": resp.data or []}


@router.get("/my-listings")
async def list_my_equipment(current_user: dict = Depends(require_role("equipment_owner", "admin"))):
    client = get_supabase_admin()
    resp = (
        client.table("equipment_listings")
        .select("*")
        .eq("owner_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return {"listings": resp.data or []}


@router.post("/listings", status_code=status.HTTP_201_CREATED)
async def create_equipment(
    payload: EquipmentCreate,
    current_user: dict = Depends(require_role("equipment_owner", "admin")),
):
    if not any([payload.hourly_rate, payload.half_day_rate, payload.full_day_rate]):
        raise HTTPException(
            status_code=400,
            detail="Provide at least one rate (hourly, half-day, or full-day).",
        )
    client = get_supabase_admin()
    record = {
        "owner_id": current_user["id"],
        "equipment_type": payload.equipment_type,
        "title": payload.title.strip(),
        "description": payload.description.strip() if payload.description else None,
        "state": payload.state.strip(),
        "district": payload.district.strip(),
        "hourly_rate": payload.hourly_rate,
        "half_day_rate": payload.half_day_rate,
        "full_day_rate": payload.full_day_rate,
        "is_available": True,
    }
    resp = client.table("equipment_listings").insert(record).execute()
    return {"listing": resp.data[0] if resp.data else None}


@router.patch("/listings/{equipment_id}")
async def update_equipment(
    equipment_id: str,
    payload: EquipmentUpdate,
    current_user: dict = Depends(require_role("equipment_owner", "admin")),
):
    client = get_supabase_admin()
    existing = (
        client.table("equipment_listings")
        .select("id, owner_id")
        .eq("id", equipment_id)
        .maybe_single()
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Equipment not found.")
    if (
        existing.data["owner_id"] != current_user["id"]
        and current_user.get("profile", {}).get("role") != "admin"
    ):
        raise HTTPException(status_code=403, detail="Not authorized.")

    updates = payload.model_dump(exclude_unset=True)
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    resp = client.table("equipment_listings").update(updates).eq("id", equipment_id).execute()
    return {"listing": resp.data[0] if resp.data else None}


@router.post("/requests", status_code=status.HTTP_201_CREATED)
async def create_rental_request(
    payload: RentalRequestCreate,
    current_user: dict = Depends(require_role("farmer", "admin")),
):
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=400, detail="End time must be after start time.")

    client = get_supabase_admin()
    listing = (
        client.table("equipment_listings")
        .select("*")
        .eq("id", payload.equipment_id)
        .maybe_single()
        .execute()
    )
    if not listing.data or not listing.data["is_available"]:
        raise HTTPException(status_code=400, detail="Equipment is not currently available.")

    start_iso = payload.start_time.astimezone(timezone.utc).isoformat()
    end_iso = payload.end_time.astimezone(timezone.utc).isoformat()

    if _has_confirmed_overlap(client, payload.equipment_id, start_iso, end_iso):
        raise HTTPException(
            status_code=409,
            detail="This equipment already has a confirmed booking during the selected time.",
        )

    total_cost = _compute_cost(listing.data, payload.rental_type, payload.start_time, payload.end_time)
    record = {
        "equipment_id": payload.equipment_id,
        "farmer_id": current_user["id"],
        "owner_id": listing.data["owner_id"],
        "rental_type": payload.rental_type,
        "start_time": start_iso,
        "end_time": end_iso,
        "total_cost": total_cost,
        "status": "pending",
    }
    resp = client.table("rental_requests").insert(record).execute()
    create_notification(
        listing.data["owner_id"],
        "New Equipment Rental Request",
        f"A farmer requested {listing.data.get('title', 'your equipment')} (₹{total_cost:g}).",
    )
    return {"request": resp.data[0] if resp.data else None}


@router.get("/requests")
async def list_rental_requests(current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    role = (current_user.get("profile") or {}).get("role")
    query = client.table("rental_requests").select(
        "*, equipment_listings(title, equipment_type, district), "
        "farmer:profiles!rental_requests_farmer_id_fkey(full_name, phone, district), "
        "owner:profiles!rental_requests_owner_id_fkey(full_name, phone, district)"
    )
    if role == "farmer":
        query = query.eq("farmer_id", current_user["id"])
    elif role == "equipment_owner":
        query = query.eq("owner_id", current_user["id"])
    resp = query.order("created_at", desc=True).execute()
    return {"requests": resp.data or []}


@router.patch("/requests/{request_id}")
async def update_rental_status(
    request_id: str,
    payload: RentalStatusUpdate,
    current_user: dict = Depends(get_current_user),
):
    client = get_supabase_admin()
    existing = (
        client.table("rental_requests")
        .select("*")
        .eq("id", request_id)
        .maybe_single()
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Rental request not found.")

    req = existing.data
    role = (current_user.get("profile") or {}).get("role")
    is_owner = req["owner_id"] == current_user["id"]
    is_farmer = req["farmer_id"] == current_user["id"]

    if payload.status in ("confirmed", "rejected") and not (is_owner or role == "admin"):
        raise HTTPException(status_code=403, detail="Only the equipment owner can confirm or reject.")
    if payload.status == "cancelled" and not (is_farmer or is_owner or role == "admin"):
        raise HTTPException(status_code=403, detail="Not authorized to cancel this booking.")

    if payload.status == "confirmed":
        if _has_confirmed_overlap(
            client, req["equipment_id"], req["start_time"], req["end_time"], exclude_id=request_id
        ):
            raise HTTPException(
                status_code=409,
                detail="Cannot confirm: overlaps with an existing confirmed booking.",
            )

    resp = (
        client.table("rental_requests")
        .update({"status": payload.status})
        .eq("id", request_id)
        .execute()
    )
    target_user = req["farmer_id"] if payload.status in ("confirmed", "rejected") else req["owner_id"]
    create_notification(
        target_user,
        f"Rental Request {payload.status.title()}",
        f"Your equipment rental request was {payload.status}.",
    )
    return {"request": resp.data[0] if resp.data else None}
