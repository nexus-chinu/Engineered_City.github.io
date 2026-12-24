from __future__ import annotations

from dataclasses import asdict
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.config import settings
from app.services.generator import generate_canonical_city
from app.services.simulation import simulate_waste_flow

app = FastAPI(
    title="ENGINEERED CITY API",
    version="0.1.0",
    description="Canonical Digital City Model, procedural generation, and transparent urban simulation backend.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)


class GenerateRequest(BaseModel):
    project_name: str = Field(..., min_length=1, max_length=120)
    mode: Literal["real_world_redevelopment", "fictional_generation"] = "fictional_generation"
    seed: int = Field(default=4207, ge=1, le=2_147_483_646)
    width_m: float = Field(default=760.0, ge=200.0, le=8000.0)
    depth_m: float = Field(default=640.0, ge=200.0, le=8000.0)
    origin_lat: float = Field(default=21.5, ge=-90.0, le=90.0)
    origin_lon: float = Field(default=78.2, ge=-180.0, le=180.0)


class WasteSimRequest(BaseModel):
    population: int = Field(..., ge=100, le=5_000_000)
    collection_pct: float = Field(default=95.0, ge=0.0, le=100.0)
    mrf_capacity_tpd: float = Field(default=8.0, ge=0.0, le=5000.0)
    compost_capacity_tpd: float = Field(default=5.0, ge=0.0, le=5000.0)
    biomethanation_capacity_tpd: float = Field(default=4.0, ge=0.0, le=5000.0)
    wte_capacity_tpd: float = Field(default=2.0, ge=0.0, le=5000.0)
    landfill_capacity_tpd: float = Field(default=12.0, ge=0.0, le=10000.0)
    recycling_rate_pct: float = Field(default=48.0, ge=0.0, le=100.0)


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "engineered-city-api",
        "version": "0.1.0",
        "database_configured": bool(settings.database_url),
        "redis_configured": bool(settings.redis_url),
        "ai_key_configured": settings.ai_api_key_configured,
    }


@app.post("/api/v1/generate")
def generate(req: GenerateRequest) -> dict[str, object]:
    entities = generate_canonical_city(
        project_name=req.project_name,
        mode=req.mode,
        seed=req.seed,
        width_m=req.width_m,
        depth_m=req.depth_m,
        origin_lat=req.origin_lat,
        origin_lon=req.origin_lon,
    )
    return {
        "schemaVersion": "1.0.0",
        "entityCount": len(entities),
        "entities": [asdict(e) for e in entities],
    }


@app.post("/api/v1/simulations/waste")
def run_waste_simulation(req: WasteSimRequest) -> dict[str, object]:
    res = simulate_waste_flow(
        population=req.population,
        collection_pct=req.collection_pct,
        mrf_capacity_tpd=req.mrf_capacity_tpd,
        compost_capacity_tpd=req.compost_capacity_tpd,
        biomethanation_capacity_tpd=req.biomethanation_capacity_tpd,
        wte_capacity_tpd=req.wte_capacity_tpd,
        landfill_capacity_tpd=req.landfill_capacity_tpd,
        recycling_rate_pct=req.recycling_rate_pct,
    )
    return {
        "status": "Simulated",
        "disclaimer": "Conceptual planning mass balance only — not certified for permitting or construction.",
        "waste": asdict(res),
    }
