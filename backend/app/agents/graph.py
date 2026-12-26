import logging
from datetime import date
from typing import Any, Literal, TypedDict
from app.auth import get_supabase_admin
from app.config import settings
from app.routers.market_prices import get_market_prices
from app.routers.profit import ProfitCalculateRequest, ProfitOptionInput, calculate_profit
from app.routers.schemes import EligibilityProfile, SchemeQueryRequest, search_schemes
from langgraph.graph import END, START, StateGraph

logger = logging.getLogger(__name__)
GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODEL = "gemini-3.8-flash"


def _call_gemini(prompt: str) -> str:
    from google import genai

    client = genai.Client(api_key=settings.gemini_api_key)
    last_err: Exception | None = None
    for model_name in (GEMINI_MODEL, GEMINI_FALLBACK_MODEL):
        try:
            resp = client.models.generate_content(model=model_name, contents=prompt)
            if resp.text:
                return resp.text.strip()
        except Exception as exc:
            last_err = exc
            logger.warning("Gemini model %s failed: %s", model_name, exc)
    raise last_err or RuntimeError("Gemini returned empty response")


AgentName = Literal[
    "buyer_matching",
    "market_intelligence",
    "profit_recommendation",
    "equipment_rental",
    "verification",
    "schemes_loans",
]


class AgentState(TypedDict):
    query: str
    language: str
    crop: str | None
    district: str | None
    quantity_kg: float | None
    equipment_type: str | None
    selected_agent: AgentName
    tool_data: dict[str, Any]
    response_text: str


def _detect_intent_rule_based(query: str) -> AgentName:
    import re

    q = query.lower()
    if any(
        k in q
        for k in [
            "loan", "scheme", "subsidy", "kcc", "pm-kisan", "pmkisan", "pmfby", "kusum",
            "insurance", "nabard", "bank", "money", "finance", "credit", "fund",
            "கடன்", "திட்டம்", "மானியம்", "காப்பீடு", "கூட்டுறவு",
            "kadan", "thittam", "maniyam", "kappidu",
        ]
    ):
        return "schemes_loans"
    if any(
        k in q
        for k in [
            "வியாபாரி", "buyer", "sell to", "selling", "வாங்கும்", "offer", "கொள்முதல்",
            "viyabari", "vikira", "vikra", "vikkira", "vikram", "vikkuranga", "vaangura", "vaanga",
        ]
    ) or re.search(r"\bsell\b", q):
        return "buyer_matching"
    if any(k in q for k in ["லாப", "profit", "earn", "அதிக லாபம்", "net", "laabam", "labam"]):
        return "profit_recommendation"
    if any(
        k in q
        for k in [
            "டிராக்டர்", "tractor", "drone", "ட்ரோன்", "harvester", "rotavator",
            "வாடகை", "equipment", "vadagai", "vadakai", "iyanthiram",
        ]
    ) or re.search(r"\b(rent|rental)\b", q):
        return "equipment_rental"
    if any(
        k in q
        for k in [
            "பதிவு", "verify", "receipt", "விற்ற", "submit", "ரசீது", "சரிபார்",
            "pathivu", "raseedhu", "raseedu", "vittha", "vitha",
        ]
    ):
        return "verification"
    if re.search(r"\bbest\b", q):
        return "profit_recommendation"
    return "market_intelligence"


_CROP_KEYWORDS: dict[str, str] = {
    "tomato": "Tomato",
    "தக்காளி": "Tomato",
    "thakkali": "Tomato",
    "onion": "Onion",
    "வெங்காயம்": "Onion",
    "vengayam": "Onion",
    "potato": "Potato",
    "உருளைக்கிழங்கு": "Potato",
    "wheat": "Wheat",
    "veet": "Wheat",
    "கோதுமை": "Wheat",
    "godhumai": "Wheat",
    "paddy": "Paddy",
    "rice": "Rice",
    "நெல்": "Paddy",
    "nel": "Paddy",
    "banana": "Banana",
    "வாழை": "Banana",
    "vazhai": "Banana",
    "chilli": "Chilli",
    "மிளகாய்": "Chilli",
    "milagai": "Chilli",
    "brinjal": "Brinjal",
    "கத்திரிக்காய்": "Brinjal",
    "sugarcane": "Sugarcane",
    "கரும்பு": "Sugarcane",
    "cotton": "Cotton",
    "பருத்தி": "Cotton",
    "maize": "Maize",
    "மக்காச்சோளம்": "Maize",
}


def _extract_crop_rule_based(query: str) -> str | None:
    q = query.lower()
    for kw, commodity in _CROP_KEYWORDS.items():
        if kw in q:
            return commodity
    return None


def _is_thanglish(query: str) -> bool:
    """Detect Tamil written in English letters (Thanglish)."""
    q = query.lower()
    markers = (
        "enaku", "enakku", "pakkathu", "pakkathile", "pakkathula", "yaravathu", "yaaravathu",
        "iruka", "irukka", "irukanga", "irukaanga", "vilai", "vellai", "enna", "entha",
        "engayum", "enga", "vendam", "vendum", "venum", "thara", "thanga", "kaattu", "kattu",
        "laabam", "labam", "viyabari", "vadagai", "vadakai", "pathivu", "sandhai", "santhai",
        "thakkali", "vengayam", "vikra", "vikira", "vikram", "vikkira", "vaanga",
    )
    return any(m in q for m in markers)


def _extract_entities_with_gemini(query: str) -> dict[str, Any]:
    """Use Gemini (when API key is set) to route intent and extract crop/district/qty/equipment."""
    if not settings.gemini_api_key:
        return {
            "selected_agent": _detect_intent_rule_based(query),
            "crop": _extract_crop_rule_based(query),
        }

    try:
        import json

        prompt = (
            "You are a router for an Indian Tamil agricultural platform. "
            "The user may speak in Tamil, English, or Thanglish (Tamil written in English letters, "
            "possibly with minor speech-to-text typos like 'veet'->'wheat', 'vikram'/'vikra'->selling, "
            "'pakkathile'->near me, 'vilai'->price, 'vadagai'->rent, 'laabam'->profit). "
            "Extract JSON ONLY (no markdown) with keys: "
            "selected_agent (one of: buyer_matching, market_intelligence, profit_recommendation, equipment_rental, verification, schemes_loans), "
            "crop (English commodity name or null), "
            "district (Tamil Nadu district in English or null), "
            "quantity_kg (number or null), "
            "equipment_type (tractor/drone/harvester/rotavator/cultivator/other or null). "
            f"User query: {query}"
        )
        raw = _call_gemini(prompt).strip("`")
        if raw.startswith("json"):
            raw = raw[4:].strip()
        parsed = json.loads(raw)
        if parsed.get("selected_agent") not in (
            "buyer_matching",
            "market_intelligence",
            "profit_recommendation",
            "equipment_rental",
            "verification",
            "schemes_loans",
        ):
            parsed["selected_agent"] = _detect_intent_rule_based(query)
        return parsed
    except Exception as exc:
        logger.warning("Router Gemini fallback triggered: %s", exc)
        return {
            "selected_agent": _detect_intent_rule_based(query),
            "crop": _extract_crop_rule_based(query),
        }


def router_node(state: AgentState) -> dict[str, Any]:
    extracted = _extract_entities_with_gemini(state["query"])
    return {
        "selected_agent": extracted.get("selected_agent", "market_intelligence"),
        "crop": state.get("crop") or extracted.get("crop") or _extract_crop_rule_based(state["query"]),
        "district": state.get("district") or extracted.get("district"),
        "quantity_kg": state.get("quantity_kg") or extracted.get("quantity_kg"),
        "equipment_type": state.get("equipment_type") or extracted.get("equipment_type"),
    }


def _route_edge(state: AgentState) -> AgentName:
    return state["selected_agent"]


def buyer_matching_agent(state: AgentState) -> dict[str, Any]:
    """Agent 1: Search real registered buyer listings in Supabase."""
    listings: list[dict[str, Any]] = []
    if settings.supabase_url and settings.supabase_service_role_key:
        try:
            client = get_supabase_admin()
            q = (
                client.table("buyer_listings")
                .select("crop_name, quantity_kg, offered_price_per_kg, district, conditions, profiles!buyer_listings_buyer_id_fkey(full_name)")
                .eq("status", "active")
                .order("offered_price_per_kg", desc=True)
                .limit(10)
            )
            if state.get("crop"):
                q = q.ilike("crop_name", f"%{state['crop']}%")
            if state.get("district"):
                q = q.ilike("district", f"%{state['district']}%")
            if state.get("quantity_kg"):
                q = q.gte("quantity_kg", state["quantity_kg"])
            listings = q.execute().data or []
        except Exception as exc:
            return {"tool_data": {"error": str(exc), "listings": []}}

    return {"tool_data": {"agent": "buyer_matching", "listings": listings}}


async def market_intelligence_agent(state: AgentState) -> dict[str, Any]:
    """Agent 2: Retrieve real Data.gov.in / cached Supabase market prices."""
    data = await get_market_prices(
        crop=state.get("crop"),
        state="Tamil Nadu",
        district=state.get("district"),
        market=None,
        refresh=False,
    )
    return {"tool_data": {"agent": "market_intelligence", **data}}


async def profit_recommendation_agent(state: AgentState) -> dict[str, Any]:
    """Agent 3: Combine real buyer offers & market prices and compute net earnings."""
    qty = float(state.get("quantity_kg") or 500)
    crop = state.get("crop") or "Tomato"
    options: list[ProfitOptionInput] = []

    buyer_data = buyer_matching_agent(state)["tool_data"]
    for b in (buyer_data.get("listings") or [])[:5]:
        buyer_name = (b.get("profiles") or {}).get("full_name") or "Buyer"
        options.append(
            ProfitOptionInput(
                label=f"{buyer_name} ({b.get('district', '')})",
                option_type="buyer",
                district=b.get("district"),
                price_per_kg=float(b["offered_price_per_kg"]),
            )
        )

    market_data = await get_market_prices(
        crop=state.get("crop"),
        state="Tamil Nadu",
        district=state.get("district"),
        market=None,
        refresh=False,
    )
    for m in (market_data.get("prices") or [])[:5]:
        if m.get("modal_price_per_kg"):
            options.append(
                ProfitOptionInput(
                    label=f"{m.get('market_name')} ({m.get('district')})",
                    option_type="market",
                    district=m.get("district"),
                    price_per_kg=float(m["modal_price_per_kg"]),
                )
            )

    if not options:
        return {
            "tool_data": {
                "agent": "profit_recommendation",
                "message": "No live buyer offers or government market prices found to calculate profit.",
            }
        }

    calc = await calculate_profit(
        ProfitCalculateRequest(
            crop_name=crop,
            quantity_kg=qty,
            farmer_district=state.get("district"),
            options=options,
        )
    )
    return {"tool_data": {"agent": "profit_recommendation", **calc}}


def equipment_rental_agent(state: AgentState) -> dict[str, Any]:
    """Agent 4: Search real agricultural equipment listings in Supabase."""
    listings: list[dict[str, Any]] = []
    if settings.supabase_url and settings.supabase_service_role_key:
        try:
            client = get_supabase_admin()
            q = (
                client.table("equipment_listings")
                .select("title, equipment_type, district, hourly_rate, half_day_rate, full_day_rate, profiles!equipment_listings_owner_id_fkey(full_name)")
                .eq("is_available", True)
                .limit(10)
            )
            if state.get("equipment_type"):
                q = q.eq("equipment_type", state["equipment_type"])
            if state.get("district"):
                q = q.ilike("district", f"%{state['district']}%")
            listings = q.execute().data or []
        except Exception as exc:
            return {"tool_data": {"error": str(exc), "listings": []}}

    return {"tool_data": {"agent": "equipment_rental", "listings": listings}}


def schemes_loans_agent(state: AgentState) -> dict[str, Any]:
    """Retrieve official India & Tamil Nadu schemes / bank loans via Hybrid RAG + Eligibility Engine."""
    res = search_schemes(
        SchemeQueryRequest(
            query=state.get("query") or "",
            language="ta" if state.get("language", "ta") == "ta" else "en",
            level="all",
            profile=EligibilityProfile(state="Tamil Nadu"),
        )
    )
    top = [
        {
            "id": s["id"],
            "name_en": s["name_en"],
            "name_ta": s["name_ta"],
            "level": s["level"],
            "benefits_en": s["benefits_en"],
            "benefits_ta": s["benefits_ta"],
            "eligibility": s["eligibility"]["status"],
            "official_url": s["official_url"],
        }
        for s in (res.get("schemes") or [])[:3]
    ]
    return {
        "tool_data": {
            "agent": "schemes_loans",
            "retrieval_mode": res.get("retrieval_mode"),
            "top_schemes": top,
            "ai_answer": res.get("ai_answer"),
        }
    }


def verification_agent(state: AgentState) -> dict[str, Any]:
    """Agent 5: Inspect recent price submissions / market benchmarks (never claims AI alone proves authenticity)."""
    recent_verified: list[dict[str, Any]] = []
    market_avg: float | None = None
    if settings.supabase_url and settings.supabase_service_role_key:
        try:
            client = get_supabase_admin()
            vq = (
                client.table("price_submissions")
                .select("crop_name, selling_price_per_kg, sale_date, district, status")
                .eq("status", "verified")
                .order("sale_date", desc=True)
                .limit(5)
            )
            if state.get("crop"):
                vq = vq.ilike("crop_name", f"%{state['crop']}%")
            recent_verified = vq.execute().data or []

            if state.get("crop"):
                mp = (
                    client.table("market_prices")
                    .select("modal_price_per_kg")
                    .ilike("crop_name", f"%{state['crop']}%")
                    .order("price_date", desc=True)
                    .limit(5)
                    .execute()
                )
                modals = [float(r["modal_price_per_kg"]) for r in (mp.data or []) if r.get("modal_price_per_kg")]
                if modals:
                    market_avg = round(sum(modals) / len(modals), 2)
        except Exception as exc:
            return {"tool_data": {"agent": "verification", "error": str(exc)}}

    return {
        "tool_data": {
            "agent": "verification",
            "today": date.today().isoformat(),
            "recent_verified_count": len(recent_verified),
            "recent_verified": recent_verified,
            "market_benchmark_per_kg": market_avg,
            "note": (
                "Submissions are checked for completeness and unusual price deviations "
                "(>50% from recent market average), then routed for human administrator review when uncertain."
            ),
        }
    }


def synthesis_node(state: AgentState) -> dict[str, Any]:
    """Generate concise Tamil or English response grounded in tool_data.
    If the user asks in Tamil or Thanglish, always reply in Tamil."""
    query_text = state.get("query") or ""
    has_tamil_script = any("\u0b80" <= ch <= "\u0bff" for ch in query_text)
    is_ta = state.get("language", "ta") == "ta" or has_tamil_script or _is_thanglish(query_text)
    agent = state["selected_agent"]
    data = state.get("tool_data") or {}

    if settings.gemini_api_key:
        try:
            import json

            lang_name = "Tamil" if is_ta else "English"
            prompt = (
                f"Respond naturally and concisely in {lang_name} for a farmer using ONLY the verified tool data below. "
                "Be helpful, clear, and polite. Never invent prices, buyers, or bookings. "
                "Clearly state if data is unavailable or is an estimate. "
                "Do not claim AI can prove receipts are genuine. "
                "Do not use markdown symbols like ** or ## so it reads smoothly in text-to-speech. "
                f"Agent: {agent}\n"
                f"User query: {state['query']}\n"
                f"Tool data: {json.dumps(data, ensure_ascii=False, default=str)[:4000]}"
            )
            return {"response_text": _call_gemini(prompt)}
        except Exception as exc:
            logger.warning("Synthesis Gemini fallback triggered: %s", exc)

    # Grounded deterministic fallback when Gemini API key is not configured
    if agent == "buyer_matching":
        count = len(data.get("listings") or [])
        if count == 0:
            return {
                "response_text": (
                    "தற்போது பொருந்தக்கூடிய வியாபாரிகள் பதிவுகள் இல்லை."
                    if is_ta
                    else "No matching active buyer listings were found."
                )
            }
        top = data["listings"][0]
        return {
            "response_text": (
                f"{count} வியாபாரிகள் கிடைத்தனர். சிறந்த விலை: {top.get('crop_name')} - ₹{top.get('offered_price_per_kg')}/கிலோ ({top.get('district')})."
                if is_ta
                else f"Found {count} active buyer(s). Top offer: {top.get('crop_name')} at ₹{top.get('offered_price_per_kg')}/kg in {top.get('district')}."
            )
        }
    if agent == "market_intelligence":
        prices = data.get("prices") or []
        if not prices:
            return {
                "response_text": (
                    "அரசு சந்தை விலை தரவு தற்போது கிடைக்கவில்லை. பொய்யான விலைகள் காட்டப்படமாட்டாது."
                    if is_ta
                    else "Government market price data is currently unavailable. No prices were fabricated."
                )
            }
        p = prices[0]
        return {
            "response_text": (
                f"{p.get('market_name')} சந்தையில் {p.get('crop_name')} சராசரி விலை ₹{p.get('modal_price_per_kg')}/கிலோ (தேதி: {p.get('price_date')})."
                if is_ta
                else f"{p.get('crop_name')} modal price at {p.get('market_name')} is ₹{p.get('modal_price_per_kg')}/kg (date: {p.get('price_date')}, source: {p.get('source')})."
            )
        }
    if agent == "profit_recommendation":
        if "explanation_ta" in data:
            return {
                "response_text": (
                    f"{data['explanation_ta']} ({data['disclaimer_ta']})"
                    if is_ta
                    else f"{data['explanation_en']} ({data['disclaimer_en']})"
                )
            }
        return {
            "response_text": (
                "லாபம் கணக்கிட தற்போதைய வியாபாரி அல்லது அரசு சந்தை விலை தரவு இல்லை."
                if is_ta
                else "No live buyer offers or government market prices found to calculate profit."
            )
        }
    if agent == "equipment_rental":
        items = data.get("listings") or []
        if not items:
            return {
                "response_text": (
                    "தற்போது வாடகைக்கு உபகரணங்கள் கிடைக்கவில்லை."
                    if is_ta
                    else "No available equipment listings were found."
                )
            }
        top = items[0]
        return {
            "response_text": (
                f"{len(items)} உபகரணங்கள் கிடைத்தன. உதாரணம்: {top.get('title')} ({top.get('district')})."
                if is_ta
                else f"Found {len(items)} available equipment listing(s). Example: {top.get('title')} in {top.get('district')}."
            )
        }
    if agent == "schemes_loans":
        if data.get("ai_answer"):
            return {"response_text": data["ai_answer"]}
        top = (data.get("top_schemes") or [])[:1]
        if top:
            s = top[0]
            return {
                "response_text": (
                    f"{s.get('name_ta')} - {s.get('benefits_ta')} மேலும் விவரம்: {s.get('official_url')}"
                    if is_ta
                    else f"{s.get('name_en')} - {s.get('benefits_en')} Official link: {s.get('official_url')}"
                )
            }
        return {
            "response_text": (
                "அரசுத் திட்டங்கள் மற்றும் வங்கிக் கடன்களைப் பார்க்க 'Loans & Schemes' பக்கத்தைப் பயன்படுத்தவும்."
                if is_ta
                else "Open the Bank Loans & Govt Schemes page to explore eligible schemes."
            )
        }
    return {
        "response_text": (
            "உங்கள் விற்பனை விலையைப் பதிவு செய்ய 'விற்பனை விலை பதிவு' பக்கத்தைப் பயன்படுத்தவும். சந்தேகத்திற்குரிய பதிவுகள் நிர்வாகி ஆய்வுக்கு அனுப்பப்படும்."
            if is_ta
            else "Use the Selling Price Verification page to submit actual sale prices and receipts. Uncertain submissions are sent for human admin review."
        )
    }


def build_agent_graph():
    workflow = StateGraph(AgentState)
    workflow.add_node("router", router_node)
    workflow.add_node("buyer_matching", buyer_matching_agent)
    workflow.add_node("market_intelligence", market_intelligence_agent)
    workflow.add_node("profit_recommendation", profit_recommendation_agent)
    workflow.add_node("equipment_rental", equipment_rental_agent)
    workflow.add_node("verification", verification_agent)
    workflow.add_node("schemes_loans", schemes_loans_agent)
    workflow.add_node("synthesis", synthesis_node)

    workflow.add_edge(START, "router")
    workflow.add_conditional_edges(
        "router",
        _route_edge,
        {
            "buyer_matching": "buyer_matching",
            "market_intelligence": "market_intelligence",
            "profit_recommendation": "profit_recommendation",
            "equipment_rental": "equipment_rental",
            "verification": "verification",
            "schemes_loans": "schemes_loans",
        },
    )
    for node_name in (
        "buyer_matching",
        "market_intelligence",
        "profit_recommendation",
        "equipment_rental",
        "verification",
        "schemes_loans",
    ):
        workflow.add_edge(node_name, "synthesis")
    workflow.add_edge("synthesis", END)
    return workflow.compile()


agent_graph = build_agent_graph()
