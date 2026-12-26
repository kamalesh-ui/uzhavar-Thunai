from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.auth import get_current_user, get_supabase_admin, require_role
from app.routers.notifications import create_notification

router = APIRouter(prefix="/api/marketplace", tags=["marketplace"])


class BuyerListingCreate(BaseModel):
    crop_name: str = Field(..., min_length=1, max_length=100)
    quantity_kg: float = Field(..., gt=0)
    offered_price_per_kg: float = Field(..., gt=0)
    state: str = Field(default="Tamil Nadu", max_length=100)
    district: str = Field(..., min_length=1, max_length=100)
    location_area: str | None = Field(default=None, max_length=180)
    pickup_available: bool = False
    conditions: str | None = Field(default=None, max_length=500)
    expires_at: datetime | None = None


class BuyerListingUpdate(BaseModel):
    quantity_kg: float | None = Field(default=None, gt=0)
    offered_price_per_kg: float | None = Field(default=None, gt=0)
    location_area: str | None = Field(default=None, max_length=180)
    pickup_available: bool | None = None
    conditions: str | None = Field(default=None, max_length=500)
    status: Literal["active", "expired", "closed"] | None = None
    expires_at: datetime | None = None


class EnquiryCreate(BaseModel):
    listing_id: str
    quantity_kg: float = Field(..., gt=0)
    message: str | None = Field(default=None, max_length=500)


class EnquiryStatusUpdate(BaseModel):
    status: Literal["accepted", "rejected"]


def _format_user_code(role: str | None, user_id: str | None) -> str | None:
    if not user_id:
        return None
    prefix = {"buyer": "UT-B", "farmer": "UT-F", "equipment_owner": "UT-E", "admin": "UT-A"}.get(
        role or "", "UT-U"
    )
    return f"{prefix}-{user_id.replace('-', '')[:6].upper()}"


def _get_buyer_deal_counts(client) -> dict[str, int]:
    """Count accepted enquiries + verified sales per buyer_id for trust badges."""
    counts: dict[str, int] = {}
    try:
        enq = client.table("enquiries").select("buyer_id").eq("status", "accepted").execute()
        for r in enq.data or []:
            bid = r.get("buyer_id")
            if bid:
                counts[bid] = counts.get(bid, 0) + 1
    except Exception:
        pass
    try:
        ver = client.table("price_submissions").select("buyer_id").eq("status", "verified").execute()
        for r in ver.data or []:
            bid = r.get("buyer_id")
            if bid:
                counts[bid] = counts.get(bid, 0) + 1
    except Exception:
        pass
    return counts


@router.get("/buyers")
async def list_registered_buyers():
    """Public directory of registered buyers with their unique Buyer ID (no private phone leaked)."""
    client = get_supabase_admin()
    deal_counts = _get_buyer_deal_counts(client)
    resp = (
        client.table("profiles")
        .select("id, full_name, district, is_verified, role")
        .eq("role", "buyer")
        .order("full_name")
        .limit(200)
        .execute()
    )
    buyers = []
    for row in resp.data or []:
        buyers.append(
            {
                "id": row["id"],
                "buyer_code": _format_user_code("buyer", row["id"]),
                "full_name": row.get("full_name") or "Buyer",
                "district": row.get("district") or "",
                "is_verified": bool(row.get("is_verified")),
                "completed_deals": deal_counts.get(row["id"], 0),
            }
        )
    return {"buyers": buyers}


@router.get("/listings")
async def list_active_buyer_listings(
    crop: str | None = Query(default=None),
    district: str | None = Query(default=None),
    min_quantity: float | None = Query(default=None, gt=0),
):
    client = get_supabase_admin()
    query = (
        client.table("buyer_listings")
        .select("*, profiles!buyer_listings_buyer_id_fkey(full_name, phone, district, is_verified)")
        .eq("status", "active")
        .order("created_at", desc=True)
    )
    if crop:
        query = query.ilike("crop_name", f"%{crop.strip()}%")
    if district:
        query = query.ilike("district", f"%{district.strip()}%")
    if min_quantity is not None:
        query = query.gte("quantity_kg", min_quantity)

    resp = query.execute()
    deal_counts = _get_buyer_deal_counts(client)
    now_iso = datetime.now(timezone.utc).isoformat()
    active_rows = []
    for row in resp.data or []:
        expires_at = row.get("expires_at")
        if expires_at and expires_at <= now_iso:
            continue
        row["buyer_code"] = _format_user_code("buyer", row.get("buyer_id"))
        row["completed_deals"] = deal_counts.get(row.get("buyer_id"), 0)
        active_rows.append(row)
    return {"listings": active_rows}


@router.get("/my-listings")
async def list_my_listings(current_user: dict = Depends(require_role("buyer", "admin"))):
    client = get_supabase_admin()
    resp = (
        client.table("buyer_listings")
        .select("*")
        .eq("buyer_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return {"listings": resp.data or []}


@router.post("/listings", status_code=status.HTTP_201_CREATED)
async def create_listing(
    payload: BuyerListingCreate,
    current_user: dict = Depends(require_role("buyer", "admin")),
):
    client = get_supabase_admin()
    record = {
        "buyer_id": current_user["id"],
        "crop_name": payload.crop_name.strip(),
        "quantity_kg": payload.quantity_kg,
        "offered_price_per_kg": payload.offered_price_per_kg,
        "state": payload.state.strip(),
        "district": payload.district.strip(),
        "conditions": payload.conditions.strip() if payload.conditions else None,
        "status": "active",
        "expires_at": payload.expires_at.isoformat() if payload.expires_at else None,
    }
    extra = {
        "location_area": payload.location_area.strip() if payload.location_area else None,
        "pickup_available": payload.pickup_available,
    }
    try:
        resp = client.table("buyer_listings").insert({**record, **extra}).execute()
    except Exception:
        resp = client.table("buyer_listings").insert(record).execute()
    if not resp.data:
        raise HTTPException(status_code=500, detail="Failed to create listing.")
    return {"listing": resp.data[0]}


@router.patch("/listings/{listing_id}")
async def update_listing(
    listing_id: str,
    payload: BuyerListingUpdate,
    current_user: dict = Depends(require_role("buyer", "admin")),
):
    client = get_supabase_admin()
    existing = (
        client.table("buyer_listings")
        .select("id, buyer_id")
        .eq("id", listing_id)
        .maybe_single()
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Listing not found.")
    if (
        existing.data["buyer_id"] != current_user["id"]
        and current_user.get("profile", {}).get("role") != "admin"
    ):
        raise HTTPException(status_code=403, detail="Not authorized to update this listing.")

    updates = payload.model_dump(exclude_unset=True)
    if updates.get("expires_at") is not None:
        updates["expires_at"] = updates["expires_at"].isoformat()
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()

    resp = client.table("buyer_listings").update(updates).eq("id", listing_id).execute()
    return {"listing": resp.data[0] if resp.data else None}


@router.post("/enquiries", status_code=status.HTTP_201_CREATED)
async def create_enquiry(
    payload: EnquiryCreate,
    current_user: dict = Depends(require_role("farmer", "admin")),
):
    client = get_supabase_admin()
    listing = (
        client.table("buyer_listings")
        .select("id, buyer_id, status, expires_at")
        .eq("id", payload.listing_id)
        .maybe_single()
        .execute()
    )
    if not listing.data or listing.data["status"] != "active":
        raise HTTPException(status_code=400, detail="This buyer listing is not active.")
    if listing.data.get("expires_at") and listing.data["expires_at"] <= datetime.now(timezone.utc).isoformat():
        raise HTTPException(status_code=400, detail="This buyer listing has expired.")

    record = {
        "listing_id": listing.data["id"],
        "farmer_id": current_user["id"],
        "buyer_id": listing.data["buyer_id"],
        "quantity_kg": payload.quantity_kg,
        "message": payload.message.strip() if payload.message else None,
        "status": "pending",
    }
    resp = client.table("enquiries").insert(record).execute()
    if not resp.data:
        raise HTTPException(status_code=500, detail="Failed to send enquiry.")
    create_notification(
        listing.data["buyer_id"],
        "New Farmer Enquiry",
        f"A farmer sent an enquiry for {payload.quantity_kg:g} kg.",
    )
    return {"enquiry": resp.data[0]}


@router.get("/enquiries")
async def list_enquiries(current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    role = (current_user.get("profile") or {}).get("role")
    query = client.table("enquiries").select(
        "*, buyer_listings(crop_name, offered_price_per_kg, district), "
        "farmer:profiles!enquiries_farmer_id_fkey(full_name, phone, district), "
        "buyer:profiles!enquiries_buyer_id_fkey(full_name, phone, district)"
    )
    if role == "farmer":
        query = query.eq("farmer_id", current_user["id"])
    elif role == "buyer":
        query = query.eq("buyer_id", current_user["id"])

    resp = query.order("created_at", desc=True).execute()
    return {"enquiries": resp.data or []}


@router.patch("/enquiries/{enquiry_id}")
async def update_enquiry_status(
    enquiry_id: str,
    payload: EnquiryStatusUpdate,
    current_user: dict = Depends(require_role("buyer", "admin")),
):
    client = get_supabase_admin()
    existing = (
        client.table("enquiries")
        .select("id, buyer_id, farmer_id")
        .eq("id", enquiry_id)
        .maybe_single()
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Enquiry not found.")
    if (
        existing.data["buyer_id"] != current_user["id"]
        and current_user.get("profile", {}).get("role") != "admin"
    ):
        raise HTTPException(status_code=403, detail="Not authorized to update this enquiry.")

    resp = (
        client.table("enquiries")
        .update({"status": payload.status})
        .eq("id", enquiry_id)
        .execute()
    )
    create_notification(
        existing.data.get("farmer_id"),
        f"Enquiry {payload.status.title()}",
        f"Your crop enquiry was {payload.status} by the buyer.",
    )
    return {"enquiry": resp.data[0] if resp.data else None}
