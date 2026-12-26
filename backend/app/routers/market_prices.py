from datetime import date, datetime, timezone
from typing import Any
import httpx
from fastapi import APIRouter, Query
from app.auth import get_supabase_admin
from app.config import settings

router = APIRouter(prefix="/api/market-prices", tags=["market-prices"])

# Official Data.gov.in Agmarknet daily commodity prices resource ID
DATA_GOV_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"
DATA_GOV_BASE_URL = f"https://api.data.gov.in/resource/{DATA_GOV_RESOURCE_ID}"


def _parse_price_per_kg(raw_quintal: Any) -> float | None:
    """Data.gov.in returns prices per quintal (100 kg). Convert to per kg."""
    if raw_quintal in (None, "", "NA"):
        return None
    try:
        return round(float(raw_quintal) / 100.0, 2)
    except (TypeError, ValueError):
        return None


def _parse_date(raw_date: str | None) -> str:
    if not raw_date:
        return date.today().isoformat()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw_date.strip(), fmt).date().isoformat()
        except ValueError:
            continue
    return date.today().isoformat()


def _is_stale(price_date_str: str | None, max_days: int = 3) -> bool:
    if not price_date_str:
        return True
    try:
        d = date.fromisoformat(price_date_str[:10])
        return (date.today() - d).days > max_days
    except ValueError:
        return True


def _format_record(row: dict[str, Any]) -> dict[str, Any]:
    p_date = row.get("price_date")
    return {
        "crop_name": row.get("crop_name"),
        "state": row.get("state"),
        "district": row.get("district"),
        "market_name": row.get("market_name"),
        "variety": row.get("variety"),
        "grade": row.get("grade"),
        "min_price_per_kg": row.get("min_price_per_kg"),
        "max_price_per_kg": row.get("max_price_per_kg"),
        "modal_price_per_kg": row.get("modal_price_per_kg"),
        "price_date": p_date,
        "source": row.get("source", "data.gov.in"),
        "is_stale": _is_stale(p_date),
    }


# Common spelling differences between UI labels and Data.gov.in Agmarknet records
_DISTRICT_AGMARKNET_ALIASES = {
    "tiruvannamalai": "Thiruvannamalai",
    "tiruchirappalli": "Thiruchirappalli",
    "tiruvallur": "Thiruvallur",
    "tiruvarur": "Thiruvarur",
    "sivaganga": "Sivagangai",
    "viluppuram": "Villupuram",
    "thoothukudi": "Tuticorin",
}


def _normalize_district_for_api(district: str) -> str:
    clean = district.strip()
    return _DISTRICT_AGMARKNET_ALIASES.get(clean.lower(), clean.title())


@router.get("")
async def get_market_prices(
    crop: str | None = Query(default=None),
    state: str = Query(default="Tamil Nadu"),
    district: str | None = Query(default=None),
    market: str | None = Query(default=None),
    refresh: bool = Query(default=False),
):
    """
    Fetch real agricultural market prices from Data.gov.in (Agmarknet)
    and/or cached records in Supabase market_prices.
    Never fabricates missing prices.
    """
    fetched_records: list[dict[str, Any]] = []
    api_status = "not_configured"
    api_message: str | None = None

    # 1. Serve cached records first unless refresh=True
    cached_rows: list[dict[str, Any]] = []
    if not refresh and settings.supabase_url and settings.supabase_service_role_key:
        try:
            client = get_supabase_admin()
            query = (
                client.table("market_prices")
                .select("*")
                .ilike("state", f"%{state.strip()}%")
                .order("price_date", desc=True)
                .limit(200)
            )
            if crop:
                query = query.ilike("crop_name", f"%{crop.strip()}%")
            if district:
                query = query.ilike("district", f"%{district.strip()}%")
            if market:
                query = query.ilike("market_name", f"%{market.strip()}%")
            cached_rows = query.execute().data or []
        except Exception as exc:
            api_message = f"Database read error: {exc}"

    if cached_rows and not refresh:
        return {
            "prices": [_format_record(r) for r in cached_rows],
            "source": "supabase_cache",
            "api_status": "cached",
            "message": api_message,
        }

    # 2. Fetch live from Data.gov.in if API key is configured
    if settings.data_gov_in_api_key:
        params: dict[str, Any] = {
            "api-key": settings.data_gov_in_api_key,
            "format": "json",
            "limit": 500,
            "filters[state.keyword]": state.strip(),
        }
        if crop:
            params["filters[commodity]"] = crop.strip().title()
        if district:
            params["filters[district]"] = _normalize_district_for_api(district)
        if market:
            params["filters[market]"] = market.strip()

        try:
            async with httpx.AsyncClient(
                timeout=25.0,
                headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"},
            ) as http:
                resp = await http.get(DATA_GOV_BASE_URL, params=params)
                resp.raise_for_status()
                payload = resp.json()
                raw_records = payload.get("records") or []

                # Substring fallback if exact commodity filter returned 0 (e.g. "Onion" -> "Onion Green")
                if not raw_records and crop:
                    fallback_params = {k: v for k, v in params.items() if k != "filters[commodity]"}
                    fb_resp = await http.get(DATA_GOV_BASE_URL, params=fallback_params)
                    if fb_resp.status_code == 200:
                        needle = crop.strip().lower()
                        raw_records = [
                            r
                            for r in (fb_resp.json().get("records") or [])
                            if needle in str(r.get("commodity", "")).lower()
                        ]

                now_iso = datetime.now(timezone.utc).isoformat()
                db_records: list[dict[str, Any]] = []

                for r in raw_records:
                    db_rec = {
                        "crop_name": str(r.get("commodity", "")).strip(),
                        "state": str(r.get("state", state)).strip(),
                        "district": str(r.get("district", "")).strip(),
                        "market_name": str(r.get("market", "")).strip(),
                        "min_price_per_kg": _parse_price_per_kg(r.get("min_price")),
                        "max_price_per_kg": _parse_price_per_kg(r.get("max_price")),
                        "modal_price_per_kg": _parse_price_per_kg(r.get("modal_price")),
                        "price_date": _parse_date(r.get("arrival_date")),
                        "source": "data.gov.in",
                        "fetched_at": now_iso,
                    }
                    if db_rec["crop_name"] and db_rec["market_name"]:
                        db_records.append(db_rec)
                        fetched_records.append(
                            {
                                **db_rec,
                                "variety": r.get("variety"),
                                "grade": r.get("grade"),
                            }
                        )

                api_status = "ok"

                # Best-effort cache into Supabase if configured
                if db_records and settings.supabase_url and settings.supabase_service_role_key:
                    try:
                        client = get_supabase_admin()
                        client.table("market_prices").upsert(
                            db_records,
                            on_conflict="crop_name,state,district,market_name,price_date,source",
                        ).execute()
                    except Exception:
                        pass
        except httpx.HTTPError as exc:
            api_status = "error"
            detail = str(exc).strip() or f"Government API timed out ({type(exc).__name__})."
            api_message = f"Unable to fetch live data from Data.gov.in: {detail}"
    else:
        api_message = (
            "DATA_GOV_IN_API_KEY is not set in backend/.env. "
            "Showing cached database records only (no fabricated prices)."
        )

    if fetched_records:
        return {
            "prices": [_format_record(r) for r in fetched_records],
            "source": "data.gov.in",
            "api_status": api_status,
            "message": api_message,
        }

    # Fallback: read cached real records from Supabase (if not already loaded)
    if not cached_rows and settings.supabase_url and settings.supabase_service_role_key:
        try:
            client = get_supabase_admin()
            query = (
                client.table("market_prices")
                .select("*")
                .ilike("state", f"%{state.strip()}%")
                .order("price_date", desc=True)
                .limit(200)
            )
            if crop:
                query = query.ilike("crop_name", f"%{crop.strip()}%")
            if district:
                query = query.ilike("district", f"%{district.strip()}%")
            if market:
                query = query.ilike("market_name", f"%{market.strip()}%")
            resp = query.execute()
            cached_rows = resp.data or []
        except Exception as exc:
            api_message = f"{api_message or ''} Database read error: {exc}".strip()

    return {
        "prices": [_format_record(r) for r in cached_rows],
        "source": "supabase_cache" if cached_rows else "unavailable",
        "api_status": api_status,
        "message": api_message
        or (
            None
            if cached_rows
            else "No government market price records are available for these filters."
        ),
    }
