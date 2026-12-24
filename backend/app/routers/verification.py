from datetime import date, datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from app.auth import get_current_user, get_supabase_admin, require_role
from app.routers.notifications import create_notification

router = APIRouter(prefix="/api/verification", tags=["verification"])


class PriceSubmissionCreate(BaseModel):
    crop_name: str = Field(..., min_length=1, max_length=100)
    quantity_kg: float = Field(..., gt=0)
    selling_price_per_kg: float = Field(..., gt=0)
    sale_date: date
    buyer_id: str | None = None
    buyer_code: str | None = Field(default=None, max_length=32)
    buyer_name: str | None = Field(default=None, max_length=120)
    district: str = Field(..., min_length=1, max_length=100)
    evidence_type: Literal["receipt", "upi_screenshot", "handwritten_slip", "no_bill"] = "receipt"
    evidence_url: str | None = Field(default=None, max_length=500)
    farmer_notes: str | None = Field(default=None, max_length=500)


class ComplaintCreate(BaseModel):
    reported_user_id: str | None = None
    reported_code: str | None = Field(default=None, max_length=32)
    reported_name: str | None = Field(default=None, max_length=120)
    reason: str = Field(..., min_length=2, max_length=120)
    details: str = Field(..., min_length=5, max_length=1000)
    evidence_url: str | None = Field(default=None, max_length=500)


class AdminReviewUpdate(BaseModel):
    status: Literal["verified", "rejected", "flagged"]
    notes: str | None = Field(default=None, max_length=500)


class AdminComplaintUpdate(BaseModel):
    status: Literal["reviewing", "resolved", "dismissed"]
    admin_notes: str | None = Field(default=None, max_length=500)


def _run_consistency_checks(client, payload: PriceSubmissionCreate) -> tuple[str, str]:
    """
    Deterministic consistency checks. Never claims to prove receipt authenticity.
    Returns (initial_status, notes).
    """
    flags: list[str] = []

    if payload.sale_date > date.today():
        flags.append("Sale date is in the future.")
    if not payload.evidence_url:
        flags.append("No supporting receipt/document uploaded.")
    if not payload.buyer_name or not payload.buyer_name.strip():
        flags.append("Buyer name is missing.")

    # Compare against cached real market prices if available
    try:
        mp = (
            client.table("market_prices")
            .select("modal_price_per_kg")
            .ilike("crop_name", f"%{payload.crop_name.strip()}%")
            .order("price_date", desc=True)
            .limit(5)
            .execute()
        )
        modals = [float(r["modal_price_per_kg"]) for r in (mp.data or []) if r.get("modal_price_per_kg")]
        if modals:
            avg_modal = sum(modals) / len(modals)
            if avg_modal > 0:
                diff_ratio = abs(payload.selling_price_per_kg - avg_modal) / avg_modal
                if diff_ratio > 0.5:
                    flags.append(
                        f"Submitted price (₹{payload.selling_price_per_kg}/kg) differs by "
                        f"{diff_ratio * 100:.0f}% from recent market average (₹{avg_modal:.2f}/kg)."
                    )
    except Exception:
        pass

    if flags:
        return "flagged", "Human review required: " + " ".join(flags)
    return (
        "pending",
        "Initial completeness checks passed. Pending human administrator verification "
        "(automated checks cannot prove a receipt is genuine).",
    )


@router.post("/submissions", status_code=status.HTTP_201_CREATED)
async def create_submission(
    payload: PriceSubmissionCreate,
    current_user: dict = Depends(require_role("farmer", "admin")),
):
    client = get_supabase_admin()
    initial_status, ai_notes = _run_consistency_checks(client, payload)
    record = {
        "farmer_id": current_user["id"],
        "crop_name": payload.crop_name.strip(),
        "quantity_kg": payload.quantity_kg,
        "selling_price_per_kg": payload.selling_price_per_kg,
        "sale_date": payload.sale_date.isoformat(),
        "buyer_name": payload.buyer_name.strip() if payload.buyer_name else None,
        "district": payload.district.strip(),
        "evidence_url": payload.evidence_url,
        "status": initial_status,
        "ai_notes": ai_notes,
    }
    # Optional new columns (included when present; safe if DB hasn't been re-migrated yet)
    extra = {
        "buyer_id": payload.buyer_id,
        "buyer_code": payload.buyer_code.strip() if payload.buyer_code else None,
        "evidence_type": payload.evidence_type,
        "farmer_notes": payload.farmer_notes.strip() if payload.farmer_notes else None,
    }
    try:
        resp = client.table("price_submissions").insert({**record, **extra}).execute()
    except Exception:
        resp = client.table("price_submissions").insert(record).execute()
    return {"submission": resp.data[0] if resp.data else None}


@router.get("/my-submissions")
async def list_my_submissions(current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    resp = (
        client.table("price_submissions")
        .select("*")
        .eq("farmer_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return {"submissions": resp.data or []}


@router.get("/verified")
async def list_verified_submissions():
    """Publicly readable list of admin-verified actual selling prices."""
    client = get_supabase_admin()
    resp = (
        client.table("price_submissions")
        .select("crop_name, quantity_kg, selling_price_per_kg, sale_date, district, created_at")
        .eq("status", "verified")
        .order("sale_date", desc=True)
        .limit(50)
        .execute()
    )
    return {"verified_prices": resp.data or []}


@router.get("/admin/queue")
async def list_admin_queue(current_user: dict = Depends(require_role("admin"))):
    client = get_supabase_admin()
    resp = (
        client.table("price_submissions")
        .select("*, farmer:profiles!price_submissions_farmer_id_fkey(full_name, phone, district)")
        .in_("status", ["pending", "flagged"])
        .order("created_at", desc=True)
        .execute()
    )
    return {"submissions": resp.data or []}


@router.patch("/admin/{submission_id}")
async def review_submission(
    submission_id: str,
    payload: AdminReviewUpdate,
    current_user: dict = Depends(require_role("admin")),
):
    client = get_supabase_admin()
    existing = (
        client.table("price_submissions")
        .select("id")
        .eq("id", submission_id)
        .maybe_single()
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Submission not found.")

    updates = {
        "status": payload.status,
        "reviewed_by": current_user["id"],
        "reviewed_at": datetime.now(timezone.utc).isoformat(),
    }
    if payload.notes:
        updates["ai_notes"] = payload.notes.strip()

    resp = (
        client.table("price_submissions")
        .update(updates)
        .eq("id", submission_id)
        .execute()
    )
    updated = resp.data[0] if resp.data else None

    # Store verified records separately in public.verified_prices
    if updated and payload.status == "verified":
        try:
            client.table("verified_prices").upsert(
                {
                    "submission_id": updated["id"],
                    "crop_name": updated["crop_name"],
                    "quantity_kg": updated["quantity_kg"],
                    "selling_price_per_kg": updated["selling_price_per_kg"],
                    "sale_date": updated["sale_date"],
                    "district": updated.get("district"),
                    "verified_by": current_user["id"],
                    "verified_at": updates["reviewed_at"],
                },
                on_conflict="submission_id",
            ).execute()
        except Exception:
            pass

    if updated and updated.get("farmer_id"):
        create_notification(
            updated["farmer_id"],
            f"Sale Submission {payload.status.title()}",
            f"Your {updated.get('crop_name', 'crop')} sale submission is now {payload.status}.",
        )

    return {"submission": updated}


@router.post("/complaints", status_code=status.HTTP_201_CREATED)
async def create_complaint(
    payload: ComplaintCreate,
    current_user: dict = Depends(require_role("farmer", "buyer", "equipment_owner", "admin")),
):
    """Raise a complaint linked to a unique Buyer/User ID (works even without a printed bill)."""
    if not any([payload.reported_user_id, payload.reported_code, payload.reported_name]):
        raise HTTPException(
            status_code=400,
            detail="Provide a Buyer ID or buyer name to file a complaint.",
        )
    client = get_supabase_admin()
    record = {
        "reporter_id": current_user["id"],
        "reported_user_id": payload.reported_user_id,
        "reported_code": payload.reported_code.strip().upper() if payload.reported_code else None,
        "reported_name": payload.reported_name.strip() if payload.reported_name else None,
        "reason": payload.reason.strip(),
        "details": payload.details.strip(),
        "evidence_url": payload.evidence_url,
        "status": "open",
    }
    resp = client.table("complaints").insert(record).execute()
    return {"complaint": resp.data[0] if resp.data else None}


@router.get("/my-complaints")
async def list_my_complaints(current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    try:
        resp = (
            client.table("complaints")
            .select("*")
            .eq("reporter_id", current_user["id"])
            .order("created_at", desc=True)
            .execute()
        )
        return {"complaints": resp.data or []}
    except Exception:
        return {"complaints": []}


@router.get("/admin/complaints")
async def list_admin_complaints(current_user: dict = Depends(require_role("admin"))):
    client = get_supabase_admin()
    try:
        resp = (
            client.table("complaints")
            .select("*")
            .order("created_at", desc=True)
            .limit(100)
            .execute()
        )
        return {"complaints": resp.data or []}
    except Exception:
        return {"complaints": []}


@router.patch("/admin/complaints/{complaint_id}")
async def update_complaint_status(
    complaint_id: str,
    payload: AdminComplaintUpdate,
    current_user: dict = Depends(require_role("admin")),
):
    client = get_supabase_admin()
    updates = {
        "status": payload.status,
        "reviewed_by": current_user["id"],
        "reviewed_at": datetime.now(timezone.utc).isoformat(),
    }
    if payload.admin_notes:
        updates["admin_notes"] = payload.admin_notes.strip()
    resp = client.table("complaints").update(updates).eq("id", complaint_id).execute()
    if not resp.data:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    create_notification(
        resp.data[0].get("reporter_id"),
        f"Complaint {payload.status.title()}",
        f"Your complaint ({resp.data[0].get('reported_code') or 'Buyer'}) is now {payload.status}.",
    )
    return {"complaint": resp.data[0]}
