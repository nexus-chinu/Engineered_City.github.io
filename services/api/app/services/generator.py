from __future__ import annotations

import random
from typing import Any

from app.models.city_model import (
    CRSRef,
    CityEntity,
    CityMode,
    ProvenanceRecord,
    ValidationState,
)


def _rect(cx: float, cz: float, w: float, d: float) -> list[list[float]]:
    hw, hd = w / 2.0, d / 2.0
    return [
        [round(cx - hw, 2), round(cz - hd, 2)],
        [round(cx + hw, 2), round(cz - hd, 2)],
        [round(cx + hw, 2), round(cz + hd, 2)],
        [round(cx - hw, 2), round(cz + hd, 2)],
    ]


def generate_canonical_city(
    project_name: str,
    mode: CityMode = "fictional_generation",
    seed: int = 4207,
    width_m: float = 760.0,
    depth_m: float = 640.0,
    origin_lat: float = 21.5,
    origin_lon: float = 78.2,
    block_length_m: float = 110.0,
    block_depth_m: float = 90.0,
) -> list[CityEntity]:
    """Deterministic server-side canonical Digital City Model generator."""
    rng = random.Random(seed)
    crs = CRSRef(code="EPSG:4326", origin_lat=origin_lat, origin_lon=origin_lon, unit="meters")
    status = "Proposed" if mode == "real_world_redevelopment" else "Synthetic"
    prov = ProvenanceRecord(
        source_name="ENGINEERED CITY FastAPI Generator v1",
        organization="Local API Service",
        license="Project-generated",
        crs=f"EPSG:4326 origin ({origin_lat}, {origin_lon}) / local meters",
        quality="estimated" if mode == "real_world_redevelopment" else "synthetic",
        confidence=0.6 if mode == "real_world_redevelopment" else 0.72,
        processing_history=[f"Seed={seed}", f"Mode={mode}"],
    )

    entities: list[CityEntity] = []
    city_id = f"city-{seed}"
    entities.append(
        CityEntity(
            id=city_id,
            name=project_name,
            entity_type="City",
            parent_id=None,
            status=status,
            creation_method="procedural",
            crs=crs,
            geometry={"kind": "Polygon", "coordinates": _rect(0, 0, width_m, depth_m)},
            provenance=prov,
            properties={"areaHa": round((width_m * depth_m) / 10000.0, 2), "mode": mode},
            validation_state=ValidationState(status="valid"),
        )
    )

    half_w, half_d = width_m / 2.0, depth_m / 2.0
    xs = [round(-half_w * 0.85 + i * block_length_m, 1) for i in range(max(2, int((width_m * 0.85) // block_length_m)) + 1)]
    zs = [round(-half_d * 0.85 + i * block_depth_m, 1) for i in range(max(2, int((depth_m * 0.85) // block_depth_m)) + 1)]

    bld_idx = 0
    for xi in range(len(xs) - 1):
        for zi in range(len(zs) - 1):
            cx = (xs[xi] + xs[xi + 1]) / 2.0
            cz = (zs[zi] + zs[zi + 1]) / 2.0
            bw = max(18.0, xs[xi + 1] - xs[xi] - 24.0)
            bd = max(18.0, zs[zi + 1] - zs[zi] - 20.0)
            bld_idx += 1
            floors = rng.randint(3, 9)
            height_m = round(floors * 3.4, 1)
            entities.append(
                CityEntity(
                    id=f"bld-{bld_idx}-{seed}",
                    name=f"Building B{bld_idx}",
                    entity_type="Building",
                    parent_id=city_id,
                    status=status,
                    creation_method="procedural",
                    crs=crs,
                    geometry={"kind": "Polygon", "coordinates": _rect(cx, cz, bw, bd), "elevation": 0.0, "height": height_m},
                    provenance=prov,
                    properties={
                        "floors": floors,
                        "heightM": height_m,
                        "footprintAreaM2": round(bw * bd, 0),
                        "gfaM2": round(bw * bd * floors, 0),
                        "landUse": "mixed_use" if zi == len(zs) // 2 else "residential",
                    },
                    validation_state=ValidationState(status="valid"),
                )
            )

    return entities


def regenerate_single_entity(entity: CityEntity, seed_offset: int = 1) -> CityEntity:
    """Regenerates a single entity while preserving its stable ID and parent relationship."""
    rng = random.Random(entity.generation_version * 1009 + seed_offset * 73)
    new_props: dict[str, Any] = dict(entity.properties)
    if entity.entity_type == "Building":
        old_floors = int(new_props.get("floors", 4))
        new_floors = max(2, min(20, old_floors + rng.choice([-2, -1, 1, 2])))
        new_props["floors"] = new_floors
        new_props["heightM"] = round(new_floors * 3.4, 1)
        fp = float(new_props.get("footprintAreaM2", 400.0))
        new_props["gfaM2"] = round(fp * new_floors, 0)
    return CityEntity(
        id=entity.id,
        name=entity.name,
        entity_type=entity.entity_type,
        parent_id=entity.parent_id,
        status="Proposed",
        creation_method="procedural",
        crs=entity.crs,
        geometry={**entity.geometry, "height": new_props.get("heightM", entity.geometry.get("height"))},
        provenance=entity.provenance,
        input_parameters=entity.input_parameters,
        generation_version=entity.generation_version + 1,
        properties=new_props,
        validation_state=entity.validation_state,
        created_at=entity.created_at,
    )
