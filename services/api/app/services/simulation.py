from __future__ import annotations

from app.models.city_model import WasteStageBreakdown


def simulate_waste_flow(
    population: int,
    collection_pct: float = 95.0,
    mrf_capacity_tpd: float = 8.0,
    compost_capacity_tpd: float = 5.0,
    biomethanation_capacity_tpd: float = 4.0,
    wte_capacity_tpd: float = 2.0,
    landfill_capacity_tpd: float = 12.0,
    recycling_rate_pct: float = 48.0,
    per_capita_kg_day: float = 0.52,
) -> WasteStageBreakdown:
    """
    Transparent solid-waste mass balance.
    Strictly caps actual facility throughput by both incoming stream and design capacity.
    """
    generated = round((max(0, population) * per_capita_kg_day) / 1000.0, 2)
    coll_ratio = max(0.0, min(1.0, collection_pct / 100.0))
    collected = round(generated * coll_ratio, 2)
    uncollected = round(generated - collected, 2)

    organic_in = collected * 0.46
    recyclable_in = collected * 0.31

    mrf_actual = round(min(collected * 0.85, max(0.0, mrf_capacity_tpd)), 2)
    compost_actual = round(min(organic_in * 0.62, max(0.0, compost_capacity_tpd)), 2)
    bio_actual = round(min(max(0.0, organic_in - compost_actual), max(0.0, biomethanation_capacity_tpd)), 2)
    recycled_actual = round(
        min(recyclable_in * (max(0.0, min(100.0, recycling_rate_pct)) / 100.0) * 1.45, mrf_actual * 0.72),
        2,
    )
    organic_rem = max(0.0, organic_in - compost_actual - bio_actual)
    recyclable_rem = max(0.0, recyclable_in - recycled_actual)
    wte_actual = round(min(organic_rem * 0.4 + recyclable_rem * 0.7, max(0.0, wte_capacity_tpd)), 2)
    landfill_actual = round(max(0.0, collected - compost_actual - bio_actual - recycled_actual - wte_actual), 2)
    leachate = round(landfill_actual * 0.22 + uncollected * 0.35, 2)

    return WasteStageBreakdown(
        generated_tpd=generated,
        collected_tpd=collected,
        uncollected_gap_tpd=uncollected,
        mrf_sorted_throughput_tpd=mrf_actual,
        mrf_design_capacity_tpd=mrf_capacity_tpd,
        compost_throughput_tpd=compost_actual,
        compost_design_capacity_tpd=compost_capacity_tpd,
        biomethanation_throughput_tpd=bio_actual,
        biomethanation_design_capacity_tpd=biomethanation_capacity_tpd,
        recycled_throughput_tpd=recycled_actual,
        wte_throughput_tpd=wte_actual,
        wte_design_capacity_tpd=wte_capacity_tpd,
        landfill_disposed_tpd=landfill_actual,
        landfill_design_capacity_tpd=landfill_capacity_tpd,
        estimated_leachate_m3_per_day=leachate,
    )
