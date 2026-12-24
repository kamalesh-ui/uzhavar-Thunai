import logging
import math
import re
from typing import Any, Literal
from fastapi import APIRouter
from pydantic import BaseModel, Field
from app.config import settings
from app.data.schemes_seed import SCHEMES_SEED

router = APIRouter(prefix="/api/schemes", tags=["schemes"])
logger = logging.getLogger(__name__)

EMBED_MODEL = "gemini-embedding-001"
GEN_MODEL = "gemini-3.5-flash-lite"

# In-memory vector cache (embeds the curated schemes once per server run -> minimal quota usage)
_scheme_embeddings: dict[str, list[float]] = {}


class EligibilityProfile(BaseModel):
    state: str = Field(default="Tamil Nadu", max_length=100)
    land_size: Literal["unknown", "landless", "marginal", "small", "medium_large"] = "unknown"
    land_ownership: Literal["unknown", "own", "tenant"] = "unknown"
    category: Literal["general", "small_marginal", "sc_st", "women"] = "general"
    has_aadhaar_bank: Literal["unknown", "yes", "no"] = "unknown"
    need: str | None = Field(default=None, max_length=60)


class SchemeQueryRequest(BaseModel):
    query: str = Field(default="", max_length=500)
    language: Literal["ta", "en"] = "ta"
    level: Literal["all", "central", "tamil_nadu", "bank_loan"] = "all"
    profile: EligibilityProfile = Field(default_factory=EligibilityProfile)


def _scheme_search_text(s: dict[str, Any]) -> str:
    return " ".join(
        [
            s.get("name_en", ""),
            s.get("name_ta", ""),
            s.get("summary_en", ""),
            s.get("summary_ta", ""),
            s.get("benefits_en", ""),
            s.get("category", ""),
            s.get("level", ""),
            s.get("keywords", ""),
        ]
    )


def _tokenize(text: str) -> list[str]:
    return [t for t in re.split(r"[\s,.;:/()\-]+", text.lower()) if len(t) >= 2]


def _keyword_score(query: str, scheme: dict[str, Any]) -> float:
    q_tokens = _tokenize(query)
    if not q_tokens:
        return 0.0
    haystack = _scheme_search_text(scheme).lower()
    score = 0.0
    for tok in q_tokens:
        if tok in haystack:
            score += 2.0 if tok in scheme.get("keywords", "").lower() else 1.0
    return score


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _embed_text(text: str) -> list[float] | None:
    if not settings.gemini_api_key:
        return None
    try:
        from google import genai

        client = genai.Client(api_key=settings.gemini_api_key)
        resp = client.models.embed_content(model=EMBED_MODEL, contents=text)
        return list(resp.embeddings[0].values)
    except Exception as exc:
        logger.warning("Embedding failed (%s); falling back to keyword search.", exc)
        return None


def _ensure_scheme_embeddings() -> bool:
    if not settings.gemini_api_key:
        return False
    missing = [s for s in SCHEMES_SEED if s["id"] not in _scheme_embeddings]
    if not missing:
        return True
    try:
        from google import genai

        client = genai.Client(api_key=settings.gemini_api_key)
        for s in missing:
            resp = client.models.embed_content(
                model=EMBED_MODEL,
                contents=_scheme_search_text(s),
            )
            _scheme_embeddings[s["id"]] = list(resp.embeddings[0].values)
        return True
    except Exception as exc:
        logger.warning("Scheme embedding batch failed: %s", exc)
        return False


def _hybrid_rank(query: str, candidates: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], str]:
    """
    Hybrid RAG retrieval combining Keyword ranking + Gemini vector similarity
    using Reciprocal Rank Fusion (RRF).
    """
    if not query.strip():
        return candidates, "all"

    # 1. Keyword ranking
    kw_scored = sorted(
        [(s["id"], _keyword_score(query, s)) for s in candidates],
        key=lambda x: x[1],
        reverse=True,
    )
    kw_rank = {sid: idx + 1 for idx, (sid, _) in enumerate(kw_scored)}

    # 2. Vector semantic ranking (when Gemini API key is available)
    vec_rank: dict[str, int] = {}
    mode = "keyword_only"
    if _ensure_scheme_embeddings():
        q_vec = _embed_text(query)
        if q_vec:
            vec_scored = sorted(
                [
                    (s["id"], _cosine_similarity(q_vec, _scheme_embeddings[s["id"]]))
                    for s in candidates
                    if s["id"] in _scheme_embeddings
                ],
                key=lambda x: x[1],
                reverse=True,
            )
            vec_rank = {sid: idx + 1 for idx, (sid, _) in enumerate(vec_scored)}
            mode = "hybrid_rrf"

    # 3. Reciprocal Rank Fusion (k = 60)
    k = 60
    rrf_scores: dict[str, float] = {}
    for s in candidates:
        sid = s["id"]
        score = 1.0 / (k + kw_rank[sid])
        if sid in vec_rank:
            score += 1.0 / (k + vec_rank[sid])
        rrf_scores[sid] = score

    ranked = sorted(candidates, key=lambda s: rrf_scores[s["id"]], reverse=True)
    return ranked, mode


def evaluate_eligibility(
    scheme: dict[str, Any], profile: EligibilityProfile
) -> dict[str, Any]:
    """
    Deterministic rule-based eligibility checker (never guessed by AI).
    Returns status: 'likely_eligible' | 'check_details' | 'not_eligible' + reasons.
    """
    rules = scheme.get("eligibility_rules") or {}
    reasons_en: list[str] = []
    reasons_ta: list[str] = []
    missing_en: list[str] = []
    missing_ta: list[str] = []
    failed = False

    # 1. State check
    states = rules.get("states") or ["ALL"]
    if "ALL" not in states and profile.state not in states:
        failed = True
        reasons_en.append(f"Only available in: {', '.join(states)}.")
        reasons_ta.append(f"இந்த மாநிலத்திற்கு மட்டுமே: {', '.join(states)}.")

    # 2. Land ownership check
    if rules.get("requires_land_ownership"):
        if profile.land_ownership == "unknown":
            missing_en.append("Confirm whether you own agricultural land (Patta/Chitta).")
            missing_ta.append("சொந்த விவசாய நிலம் (பட்டா/சிட்டா) உள்ளதா எனத் தேர்வு செய்யவும்.")
        elif profile.land_ownership == "tenant" or profile.land_size == "landless":
            failed = True
            reasons_en.append("Requires own agricultural land with Patta/Chitta.")
            reasons_ta.append("பட்டா/சிட்டாவுடன் கூடிய சொந்த விவசாய நிலம் அவசியம்.")

    # 3. Bank & Aadhaar check
    if rules.get("requires_bank_account"):
        if profile.has_aadhaar_bank == "unknown":
            missing_en.append("Confirm Aadhaar-linked bank account.")
            missing_ta.append("ஆதார் இணைக்கப்பட்ட வங்கிக் கணக்கு உள்ளதா எனத் தேர்வு செய்யவும்.")
        elif profile.has_aadhaar_bank == "no":
            failed = True
            reasons_en.append("Requires an Aadhaar-linked bank account.")
            reasons_ta.append("ஆதார் இணைக்கப்பட்ட வங்கிக் கணக்கு அவசியம்.")

    # 4. Category note (bonus slab info)
    if profile.category in ("sc_st", "women", "small_marginal"):
        reasons_en.append("You may qualify for priority/higher subsidy slabs — confirm with your local office.")
        reasons_ta.append("உங்களுக்கு முன்னுரிமை / கூடுதல் மானியம் கிடைக்க வாய்ப்பு உள்ளது — அலுவலகத்தில் உறுதி செய்யவும்.")

    if failed:
        status = "not_eligible"
    elif missing_en:
        status = "check_details"
    else:
        status = "likely_eligible"
        if not reasons_en:
            reasons_en.append("Matches basic eligibility rules (final approval by bank/department).")
            reasons_ta.append("அடிப்படை தகுதிகள் பொருந்துகின்றன (இறுதி ஒப்புதல் வங்கி/துறை மூலம்).")

    return {
        "status": status,
        "reasons_en": reasons_en,
        "reasons_ta": reasons_ta,
        "missing_en": missing_en,
        "missing_ta": missing_ta,
    }


def _generate_grounded_answer(
    query: str,
    top_schemes: list[dict[str, Any]],
    language: str,
) -> str | None:
    if not query.strip() or not settings.gemini_api_key or not top_schemes:
        return None
    try:
        from google import genai
        import json

        has_tamil = any("\u0b80" <= ch <= "\u0bff" for ch in query)
        is_ta = language == "ta" or has_tamil
        lang_name = "Tamil" if is_ta else "English"

        compact = [
            {
                "name": s["name_ta"] if is_ta else s["name_en"],
                "level": s["level"],
                "benefits": s["benefits_ta"] if is_ta else s["benefits_en"],
                "eligibility_status": s["eligibility"]["status"],
                "reasons": s["eligibility"]["reasons_ta"] if is_ta else s["eligibility"]["reasons_en"],
                "missing": s["eligibility"]["missing_ta"] if is_ta else s["eligibility"]["missing_en"],
                "steps": s["application_steps_ta"] if is_ta else s["application_steps_en"],
                "official_url": s["official_url"],
            }
            for s in top_schemes[:3]
        ]

        prompt = (
            f"You are an agricultural schemes assistant for Tamil Nadu & Indian farmers. "
            f"Answer clearly and concisely in {lang_name} using ONLY the verified scheme records below. "
            "Do NOT invent interest rates, subsidy percentages, or fake links. "
            "Mention eligibility status honestly and remind the farmer to confirm latest terms at their bank or Agri office. "
            "Do not use markdown symbols like ** or ## so it reads cleanly. "
            f"Farmer question: {query}\n"
            f"Verified schemes: {json.dumps(compact, ensure_ascii=False)}"
        )
        client = genai.Client(api_key=settings.gemini_api_key)
        resp = client.models.generate_content(model=GEN_MODEL, contents=prompt)
        return resp.text.strip() if resp.text else None
    except Exception as exc:
        logger.warning("Schemes RAG synthesis failed: %s", exc)
        return None


@router.get("")
def list_schemes(level: str = "all"):
    items = SCHEMES_SEED
    if level in ("central", "tamil_nadu", "bank_loan"):
        items = [s for s in items if s["level"] == level]
    return {"schemes": items, "count": len(items)}


@router.post("/search")
def search_schemes(payload: SchemeQueryRequest):
    candidates = SCHEMES_SEED
    if payload.level != "all":
        candidates = [s for s in candidates if s["level"] == payload.level]
    if payload.profile.need and payload.profile.need != "all":
        filtered = [
            s
            for s in candidates
            if payload.profile.need in (s.get("eligibility_rules", {}).get("needs") or [])
            or s.get("category") == payload.profile.need
        ]
        if filtered:
            candidates = filtered

    ranked, retrieval_mode = _hybrid_rank(payload.query, candidates)
    enriched = [
        {
            **s,
            "eligibility": evaluate_eligibility(s, payload.profile),
        }
        for s in ranked
    ]

    ai_answer = _generate_grounded_answer(payload.query, enriched, payload.language)
    return {
        "retrieval_mode": retrieval_mode,
        "ai_answer": ai_answer,
        "schemes": enriched,
        "disclaimer_en": "Eligibility badges are guidance only. Final approval depends on official verification by the bank or government department.",
        "disclaimer_ta": "தகுதி குறியீடுகள் வழிகாட்டுதல் மட்டுமே. இறுதி ஒப்புதல் வங்கி அல்லது அரசுத் துறை சரிபார்ப்பைச் சார்ந்தது.",
    }
