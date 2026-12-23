from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.auth import get_supabase_admin, require_role

router = APIRouter(prefix="/api/admin", tags=["admin"])


class UserVerifyUpdate(BaseModel):
    is_verified: bool


class ListingStatusUpdate(BaseModel):
    status: Literal["active", "expired", "closed"]


class EquipmentAvailabilityUpdate(BaseModel):
    is_available: bool


@router.get("/overview")
async def get_overview(current_user: dict = Depends(require_role("admin"))):
    """Return platform activity counts for the admin dashboard."""
    client = get_supabase_admin()
    users = len(client.table("profiles").select("id").execute().data or [])
    buyer_listings = len(
        client.table("buyer_listings").select("id").eq("status", "active").execute().data or []
    )
    equipment_listings = len(
        client.table("equipment_listings").select("id").execute().data or []
    )
    rental_requests = len(
        client.table("rental_requests").select("id").execute().data or []
    )
    pending_reviews = len(
        client.table("price_submissions")
        .select("id")
        .in_("status", ["pending", "flagged"])
        .execute()
        .data
        or []
    )
    return {
        "total_users": users,
        "active_buyer_listings": buyer_listings,
        "total_equipment_listings": equipment_listings,
        "total_rental_requests": rental_requests,
        "pending_price_reviews": pending_reviews,
    }


@router.get("/users")
async def list_users(current_user: dict = Depends(require_role("admin"))):
    client = get_supabase_admin()
    resp = (
        client.table("profiles")
        .select("id, full_name, role, phone, district, state, is_verified, created_at")
        .order("created_at", desc=True)
        .limit(200)
        .execute()
    )
    return {"users": resp.data or []}


@router.patch("/users/{user_id}/verify")
async def set_user_verification(
    user_id: str,
    payload: UserVerifyUpdate,
    current_user: dict = Depends(require_role("admin")),
):
    client = get_supabase_admin()
    existing = client.table("profiles").select("id").eq("id", user_id).maybe_single().execute()
    if not existing.data:
        raise HTTPException(status_code=404, detail="User not found.")
    resp = (
        client.table("profiles")
        .update({"is_verified": payload.is_verified, "updated_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", user_id)
        .execute()
    )
    return {"user": resp.data[0] if resp.data else None}


@router.get("/listings")
async def list_all_listings(current_user: dict = Depends(require_role("admin"))):
    client = get_supabase_admin()
    buyers = (
        client.table("buyer_listings")
        .select("id, crop_name, quantity_kg, offered_price_per_kg, district, status, created_at, profiles!buyer_listings_buyer_id_fkey(full_name)")
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    equipment = (
        client.table("equipment_listings")
        .select("id, title, equipment_type, district, is_available, created_at, profiles!equipment_listings_owner_id_fkey(full_name)")
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    return {
        "buyer_listings": buyers.data or [],
        "equipment_listings": equipment.data or [],
    }


@router.patch("/buyer-listings/{listing_id}/status")
async def moderate_buyer_listing(
    listing_id: str,
    payload: ListingStatusUpdate,
    current_user: dict = Depends(require_role("admin")),
):
    client = get_supabase_admin()
    resp = (
        client.table("buyer_listings")
        .update({"status": payload.status, "updated_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", listing_id)
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=404, detail="Buyer listing not found.")
    return {"listing": resp.data[0]}


@router.patch("/equipment-listings/{equipment_id}/availability")
async def moderate_equipment_listing(
    equipment_id: str,
    payload: EquipmentAvailabilityUpdate,
    current_user: dict = Depends(require_role("admin")),
):
    client = get_supabase_admin()
    resp = (
        client.table("equipment_listings")
        .update({"is_available": payload.is_available, "updated_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", equipment_id)
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=404, detail="Equipment listing not found.")
    return {"listing": resp.data[0]}
