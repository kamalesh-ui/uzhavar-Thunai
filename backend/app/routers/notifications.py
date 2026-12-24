from fastapi import APIRouter, Depends, HTTPException
from app.auth import get_current_user, get_supabase_admin

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def create_notification(user_id: str | None, title: str, body: str) -> None:
    """Best-effort helper to insert an in-app notification without failing the caller."""
    if not user_id:
        return
    try:
        client = get_supabase_admin()
        client.table("notifications").insert(
            {"user_id": user_id, "title": title, "body": body, "is_read": False}
        ).execute()
    except Exception:
        pass


@router.get("")
async def list_notifications(current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    resp = (
        client.table("notifications")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .limit(30)
        .execute()
    )
    items = resp.data or []
    unread = sum(1 for n in items if not n.get("is_read"))
    return {"notifications": items, "unread_count": unread}


@router.patch("/{notification_id}/read")
async def mark_read(notification_id: str, current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    resp = (
        client.table("notifications")
        .update({"is_read": True})
        .eq("id", notification_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return {"notification": resp.data[0]}


@router.patch("/read-all")
async def mark_all_read(current_user: dict = Depends(get_current_user)):
    client = get_supabase_admin()
    client.table("notifications").update({"is_read": True}).eq(
        "user_id", current_user["id"]
    ).eq("is_read", False).execute()
    return {"ok": True}
