from __future__ import annotations

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.generator import generate_canonical_city, regenerate_single_entity
from app.services.simulation import simulate_waste_flow


class TestEngineeredCityBackend(unittest.TestCase):
    def test_deterministic_generation_and_stable_ids(self) -> None:
        a = generate_canonical_city("Test City", seed=777)
        b = generate_canonical_city("Test City", seed=777)
        self.assertEqual(len(a), len(b))
        ids = [e.id for e in a]
        self.assertEqual(len(set(ids)), len(ids))
        self.assertEqual(ids, [e.id for e in b])
        self.assertTrue(all(e.provenance.source_name for e in a))

    def test_single_object_regeneration_preserves_id_and_parent(self) -> None:
        entities = generate_canonical_city("Regen City", seed=333)
        bld = next(e for e in entities if e.entity_type == "Building")
        updated = regenerate_single_entity(bld, seed_offset=2)
        self.assertEqual(updated.id, bld.id)
        self.assertEqual(updated.parent_id, bld.parent_id)
        self.assertEqual(updated.generation_version, bld.generation_version + 1)

    def test_waste_flow_separates_stages_and_caps_throughput_at_capacity(self) -> None:
        res = simulate_waste_flow(
            population=20000,
            collection_pct=82.0,
            mrf_capacity_tpd=3.0,
            compost_capacity_tpd=2.0,
            biomethanation_capacity_tpd=1.5,
            wte_capacity_tpd=1.0,
            landfill_capacity_tpd=10.0,
        )
        self.assertAlmostEqual(res.generated_tpd, 10.4, places=1)
        self.assertLess(res.collected_tpd, res.generated_tpd)
        self.assertAlmostEqual(res.uncollected_gap_tpd, res.generated_tpd - res.collected_tpd, places=2)
        self.assertLessEqual(res.mrf_sorted_throughput_tpd, res.mrf_design_capacity_tpd)
        self.assertLessEqual(res.compost_throughput_tpd, res.compost_design_capacity_tpd)
        self.assertLessEqual(res.biomethanation_throughput_tpd, res.biomethanation_design_capacity_tpd)
        self.assertLessEqual(res.wte_throughput_tpd, res.wte_design_capacity_tpd)
        self.assertGreater(res.estimated_leachate_m3_per_day, 0.0)


if __name__ == "__main__":
    unittest.main()
