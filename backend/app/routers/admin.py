from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.auth import get_supabase_admin, require_role

router = APIRouter(prefix="/api/admin", tags=["admin"])


class UserVerifyUpdate(BaseModel):
    is_verified: bool


class UserBlockUpdate(BaseModel):
    is_blocked: bool


class ListingStatusUpdate(BaseModel):
    status: Literal["active", "expired", "closed"]


class EquipmentAvailabilityUpdate(BaseModel):
    is_available: bool


@router.get("/overview")
def get_overview(current_user: dict = Depends(require_role("admin"))):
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
def list_users(current_user: dict = Depends(require_role("admin"))):
    client = get_supabase_admin()
    try:
        resp = (
            client.table("profiles")
            .select("id, full_name, role, phone, district, state, is_verified, is_blocked, created_at")
            .order("created_at", desc=True)
            .limit(200)
            .execute()
        )
    except Exception:
        resp = (
            client.table("profiles")
            .select("id, full_name, role, phone, district, state, is_verified, created_at")
            .order("created_at", desc=True)
            .limit(200)
            .execute()
        )
    users = resp.data or []

    # Attach complaint count & accepted-deal count per user (safe if complaints table not yet created)
    complaint_counts: dict[str, int] = {}
    try:
        cmps = client.table("complaints").select("reported_user_id").execute().data or []
        for c in cmps:
            uid = c.get("reported_user_id")
            if uid:
                complaint_counts[uid] = complaint_counts.get(uid, 0) + 1
    except Exception:
        pass

    deal_counts: dict[str, int] = {}
    try:
        enqs = client.table("enquiries").select("buyer_id").eq("status", "accepted").execute().data or []
        for e in enqs:
            uid = e.get("buyer_id")
            if uid:
                deal_counts[uid] = deal_counts.get(uid, 0) + 1
    except Exception:
        pass

    prefix_map = {"buyer": "UT-B", "farmer": "UT-F", "equipment_owner": "UT-E", "admin": "UT-A"}
    for u in users:
        uid = u["id"]
        pref = prefix_map.get(u.get("role") or "", "UT-U")
        u["user_code"] = f"{pref}-{uid.replace('-', '')[:6].upper()}"
        u["complaint_count"] = complaint_counts.get(uid, 0)
        u["completed_deals"] = deal_counts.get(uid, 0)

    return {"users": users}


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


@router.patch("/users/{user_id}/block")
def set_user_blocked(
    user_id: str,
    payload: UserBlockUpdate,
    current_user: dict = Depends(require_role("admin")),
):
    if user_id == current_user["id"]:
        raise HTTPException(status_code=400, detail="Admins cannot block their own account.")
    client = get_supabase_admin()
    existing = client.table("profiles").select("id, role").eq("id", user_id).maybe_single().execute()
    if not existing.data:
        raise HTTPException(status_code=404, detail="User not found.")
    if existing.data.get("role") == "admin":
        raise HTTPException(status_code=400, detail="Cannot block another admin account.")

    resp = (
        client.table("profiles")
        .update({"is_blocked": payload.is_blocked, "updated_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", user_id)
        .execute()
    )

    # Auto-close active buyer listings & pause equipment when blocked
    if payload.is_blocked:
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            client.table("buyer_listings").update(
                {"status": "closed", "updated_at": now_iso}
            ).eq("buyer_id", user_id).eq("status", "active").execute()
        except Exception:
            pass
        try:
            client.table("equipment_listings").update(
                {"is_available": False, "updated_at": now_iso}
            ).eq("owner_id", user_id).eq("is_available", True).execute()
        except Exception:
            pass

    return {"user": resp.data[0] if resp.data else None}


@router.get("/listings")
def list_all_listings(current_user: dict = Depends(require_role("admin"))):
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
