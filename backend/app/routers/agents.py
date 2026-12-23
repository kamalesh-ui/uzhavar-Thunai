from fastapi import APIRouter
from pydantic import BaseModel, Field
from app.agents.graph import agent_graph

router = APIRouter(prefix="/api/agents", tags=["agents"])


class AgentQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    language: str = Field(default="ta", pattern="^(ta|en)$")
    crop: str | None = None
    district: str | None = None
    quantity_kg: float | None = Field(default=None, gt=0)
    equipment_type: str | None = None


@router.post("/query")
async def query_agents(payload: AgentQueryRequest):
    initial_state = {
        "query": payload.query,
        "language": payload.language,
        "crop": payload.crop,
        "district": payload.district,
        "quantity_kg": payload.quantity_kg,
        "equipment_type": payload.equipment_type,
        "selected_agent": "market_intelligence",
        "tool_data": {},
        "response_text": "",
    }
    result = await agent_graph.ainvoke(initial_state)
    return {
        "selected_agent": result["selected_agent"],
        "response_text": result["response_text"],
        "data": result["tool_data"],
    }
