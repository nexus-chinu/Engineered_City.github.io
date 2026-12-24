from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

CityMode = Literal["real_world_redevelopment", "fictional_generation"]
DataStatus = Literal["Existing", "Proposed", "Synthetic", "Derived", "Imported"]
CreationMethod = Literal["procedural", "manual", "imported", "ai_assisted", "simulated"]
QualityLevel = Literal["verified", "estimated", "incomplete", "synthetic", "simulated"]
ValidationLevel = Literal["valid", "warning", "error", "unvalidated"]

ENTITY_TYPES = (
    "Project",
    "City",
    "GeographicBoundary",
    "Region",
    "District",
    "Neighbourhood",
    "Parcel",
    "Building",
    "Road",
    "Intersection",
    "Footpath",
    "Bridge",
    "TransitRoute",
    "TransitStop",
    "WaterBody",
    "WaterNetwork",
    "SewerNetwork",
    "DrainageNetwork",
    "WasteFacility",
    "WasteCollectionRoute",
    "EnergyFacility",
    "GreenSpace",
    "PublicFacility",
    "HealthcareFacility",
    "EducationFacility",
    "EmergencyFacility",
    "DesignReference",
    "Material",
    "Simulation",
    "Scenario",
    "GenerationJob",
    "CityVersion",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class CRSRef:
    code: str = "EPSG:4326"
    origin_lat: float = 21.5
    origin_lon: float = 78.2
    unit: Literal["meters", "degrees"] = "meters"


@dataclass
class ProvenanceRecord:
    source_name: str
    organization: str
    license: str
    crs: str
    quality: QualityLevel
    confidence: float = 0.7
    source_url: str | None = None
    collected_at: str = field(default_factory=utc_now_iso)
    coverage: str = ""
    processing_history: list[str] = field(default_factory=list)


@dataclass
class ValidationState:
    status: ValidationLevel = "unvalidated"
    messages: list[str] = field(default_factory=list)


@dataclass
class CityEntity:
    id: str
    name: str
    entity_type: str
    parent_id: str | None
    status: DataStatus
    creation_method: CreationMethod
    crs: CRSRef
    geometry: dict[str, Any]
    provenance: ProvenanceRecord
    input_parameters: dict[str, Any] = field(default_factory=dict)
    generation_version: int = 1
    properties: dict[str, Any] = field(default_factory=dict)
    validation_state: ValidationState = field(default_factory=ValidationState)
    created_at: str = field(default_factory=utc_now_iso)
    updated_at: str = field(default_factory=utc_now_iso)


@dataclass
class WasteStageBreakdown:
    """Strictly separates generation, collection, sorting, processing, recovery, and disposal."""
    generated_tpd: float
    collected_tpd: float
    uncollected_gap_tpd: float
    mrf_sorted_throughput_tpd: float
    mrf_design_capacity_tpd: float
    compost_throughput_tpd: float
    compost_design_capacity_tpd: float
    biomethanation_throughput_tpd: float
    biomethanation_design_capacity_tpd: float
    recycled_throughput_tpd: float
    wte_throughput_tpd: float
    wte_design_capacity_tpd: float
    landfill_disposed_tpd: float
    landfill_design_capacity_tpd: float
    estimated_leachate_m3_per_day: float
