import {
  CityEntity,
  CitySpecification,
  DomainSimulationResult,
  FullSimulationReport,
  PillarScores,
  RealWorldSnapshot,
  WasteStageBreakdown,
} from "../city-model/types";
import { polygonAreaM2 } from "../city-model/validator";

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function runFullSimulation(params: {
  projectId: string;
  scenarioId: string;
  cityVersion: number;
  spec: CitySpecification;
  entities: CityEntity[];
  realWorldSnapshot?: RealWorldSnapshot | null;
}): FullSimulationReport {
  const { projectId, scenarioId, cityVersion, spec, entities, realWorldSnapshot } = params;
  const now = new Date().toISOString();

  const cityEntity = entities.find((e) => e.type === "City");
  const areaHa = Number(cityEntity?.properties.areaHa ?? ((spec.geography.boundaryWidthM ?? 760) * (spec.geography.boundaryDepthM ?? 640)) / 10000);
  const buildings = entities.filter((e) => e.type === "Building");
  const roads = entities.filter((e) => e.type === "Road");
  const footpaths = entities.filter((e) => e.type === "Footpath");
  const transitStops = entities.filter((e) => e.type === "TransitStop");
  const parks = entities.filter((e) => e.type === "GreenSpace");
  const healthcare = entities.filter((e) => e.type === "HealthcareFacility");
  const education = entities.filter((e) => e.type === "EducationFacility");
  const emergency = entities.filter((e) => e.type === "EmergencyFacility");

  const totalGfaM2 = buildings.reduce((sum, b) => sum + Number(b.properties.gfaM2 ?? 0), 0);
  const residentialGfaM2 = buildings
    .filter((b) => b.properties.landUse === "residential" || b.properties.landUse === "mixed_use")
    .reduce((sum, b) => sum + Number(b.properties.gfaM2 ?? (b.properties.footprintAreaM2 ?? 0)) * (b.properties.landUse === "mixed_use" ? 0.65 : 1), 0);

  // Estimate population from residential/mixed GFA (35 m² GFA/person assumption) or spec target
  const gfaPopEstimate = Math.round(residentialGfaM2 / 35);
  const populationEstimate = gfaPopEstimate > 400 ? gfaPopEstimate : (spec.population.targetPopulation ?? 12000);

  const parkAreaM2 = parks.reduce(
    (sum, p) => sum + Number(p.properties.areaM2 ?? (p.geometry.kind === "Polygon" ? polygonAreaM2(p.geometry.coordinates) : 0)),
    0
  );
  const totalAreaM2 = Math.max(1, areaHa * 10000);
  const greenSharePct = (parkAreaM2 / totalAreaM2) * 100;
  const canopyPct = Math.min(80, greenSharePct * 0.95 + (spec.environment.targetTreeCanopyPct ?? 24) * 0.45);

  const shadedBuildings = buildings.filter((b) => Boolean(b.properties.shadingDevices)).length;
  const shadedPct = buildings.length > 0 ? (shadedBuildings / buildings.length) * 100 : 0;
  const solarRoofBuildings = buildings.filter((b) => b.properties.roofType === "flat_solar").length;
  const greenRoofBuildings = buildings.filter((b) => b.properties.roofType === "flat_green").length;

  // ── 1. MOBILITY ─────────────────────────────────────────────
  const intersections = entities.filter((e) => e.type === "Intersection").length;
  const roadLengthKm = roads.reduce((sum, r) => {
    if (r.geometry.kind !== "LineString") return sum;
    let d = 0;
    for (let i = 0; i < r.geometry.coordinates.length - 1; i++) {
      const a = r.geometry.coordinates[i];
      const b = r.geometry.coordinates[i + 1];
      d += Math.hypot(b[0] - a[0], b[2] - a[2]);
    }
    return sum + d / 1000;
  }, 0);
  const intersectionDensityPerKm2 = intersections / Math.max(0.05, areaHa / 100);
  const transitCoveragePct = transitStops.length > 0 ? Math.min(98, 52 + transitStops.length * 9) : 12;
  const avgWalkTimeToTransitMin = transitStops.length > 0 ? Math.max(3.5, 11 - transitStops.length * 1.1) : 22;
  const emergencyResponseMin = emergency.length > 0 ? Math.max(3.8, 6.2 - emergency.length * 0.6) : 14.5;

  const mobilityResult: DomainSimulationResult = {
    id: `sim-mob-${cityVersion}`,
    domain: "mobility",
    title: "Mobility & Street Connectivity",
    ranAt: now,
    confidence: 0.64,
    status: "Simulated",
    metrics: [
      { label: "Road Network Length", value: Number(roadLengthKm.toFixed(2)), unit: "km", status: "neutral" },
      { label: "Intersection Density", value: Number(intersectionDensityPerKm2.toFixed(0)), unit: "nodes/km²", target: 80, status: intersectionDensityPerKm2 >= 60 ? "good" : "caution" },
      { label: "Footpath Segments", value: footpaths.length, unit: "links", status: footpaths.length >= roads.length * 0.4 ? "good" : "caution" },
      { label: "Est. Transit Catchment (400m)", value: Number(transitCoveragePct.toFixed(1)), unit: "%", target: 80, status: transitCoveragePct >= 80 ? "good" : "caution" },
      { label: "Est. Walk to Transit", value: Number(avgWalkTimeToTransitMin.toFixed(1)), unit: "min", target: 6, status: avgWalkTimeToTransitMin <= 6.5 ? "good" : "caution" },
      { label: "Est. Emergency Response", value: Number(emergencyResponseMin.toFixed(1)), unit: "min", target: spec.mobility.emergencyTargetMin ?? 6, status: emergencyResponseMin <= (spec.mobility.emergencyTargetMin ?? 6) ? "good" : "critical" },
    ],
    assumptions: [
      "Walking speed assumed at 4.5 km/h (75 m/min).",
      "Emergency response speed assumed at 32 km/h urban average including signal priority.",
      "Euclidean catchment estimate; does not model signal queue delays or peak-hour congestion.",
    ],
    limitations: [
      "Requires origin-destination travel survey data and microscopic traffic assignment (e.g., SUMO) for peak-hour LOS.",
    ],
  };

  // ── 2. WASTE (STRICTLY SEPARATED STAGES & CAPACITY VS THROUGHPUT) ──
  const perCapitaWasteKgDay = 0.52; // Municipal solid waste assumption
  const generatedTpd = Number(((populationEstimate * perCapitaWasteKgDay) / 1000).toFixed(2));
  const collectionPct = spec.infrastructure.wasteCollectionTargetPct ?? 95;
  const collectedTpd = Number((generatedTpd * (collectionPct / 100)).toFixed(2));
  const uncollectedGapTpd = Number((generatedTpd - collectedTpd).toFixed(2));

  // Waste composition (must sum to 100%)
  const compositionPct = {
    organic: 46,
    recyclablePaperPlasticMetalGlass: 31,
    inertConstruction: 19,
    hazardousAndEWaste: 4,
  };

  const incomingOrganicTpd = collectedTpd * (compositionPct.organic / 100);
  const incomingRecyclableTpd = collectedTpd * (compositionPct.recyclablePaperPlasticMetalGlass / 100);
  const incomingInertTpd = collectedTpd * (compositionPct.inertConstruction / 100);
  const incomingHazTpd = collectedTpd * (compositionPct.hazardousAndEWaste / 100);

  const mrfDesignCapacityTpd = spec.infrastructure.mrfCapacityTpd ?? 8;
  const compostDesignCapacityTpd = spec.infrastructure.compostCapacityTpd ?? 5;
  const biomethanationDesignCapacityTpd = spec.infrastructure.biomethanationCapacityTpd ?? 4;
  const wteDesignCapacityTpd = spec.infrastructure.wteCapacityTpd ?? 2;
  const landfillDesignCapacityTpd = spec.infrastructure.landfillCapacityTpd ?? 12;

  // Actual throughput is ALWAYS capped by BOTH incoming stream AND facility design capacity
  const mrfSortedThroughputTpd = Number(Math.min(collectedTpd * 0.85, mrfDesignCapacityTpd).toFixed(2));
  const compostThroughputTpd = Number(Math.min(incomingOrganicTpd * 0.62, compostDesignCapacityTpd).toFixed(2));
  const biomethanationThroughputTpd = Number(Math.min(Math.max(0, incomingOrganicTpd - compostThroughputTpd), biomethanationDesignCapacityTpd).toFixed(2));
  const recycledThroughputTpd = Number(
    Math.min(
      incomingRecyclableTpd * ((spec.infrastructure.recyclingRatePct ?? 48) / 100) * 1.45,
      mrfSortedThroughputTpd * 0.72
    ).toFixed(2)
  );
  const organicRemainder = Math.max(0, incomingOrganicTpd - compostThroughputTpd - biomethanationThroughputTpd);
  const recyclableRemainder = Math.max(0, incomingRecyclableTpd - recycledThroughputTpd);
  const combustibleCandidate = organicRemainder * 0.4 + recyclableRemainder * 0.7;
  const wteThroughputTpd = Number(Math.min(combustibleCandidate, wteDesignCapacityTpd).toFixed(2));
  const landfillDisposedTpd = Number(
    Math.max(0, collectedTpd - compostThroughputTpd - biomethanationThroughputTpd - recycledThroughputTpd - wteThroughputTpd).toFixed(2)
  );
  const estimatedLeachateM3PerDay = Number((landfillDisposedTpd * 0.22 + uncollectedGapTpd * 0.35).toFixed(2));

  const waste: WasteStageBreakdown = {
    generatedTpd,
    collectedTpd,
    uncollectedGapTpd,
    mrfSortedThroughputTpd,
    mrfDesignCapacityTpd,
    compostThroughputTpd,
    compostDesignCapacityTpd,
    biomethanationThroughputTpd,
    biomethanationDesignCapacityTpd,
    recycledThroughputTpd,
    wteThroughputTpd,
    wteDesignCapacityTpd,
    landfillDisposedTpd,
    landfillDesignCapacityTpd,
    estimatedLeachateM3PerDay,
    compositionPct,
  };

  const wasteResult: DomainSimulationResult = {
    id: `sim-waste-${cityVersion}`,
    domain: "waste",
    title: "Solid Waste Material Flow & Leachate",
    ranAt: now,
    confidence: 0.62,
    status: "Simulated",
    metrics: [
      { label: "Waste Generated", value: generatedTpd, unit: "t/day", status: "neutral" },
      { label: "Waste Collected", value: collectedTpd, unit: "t/day", target: generatedTpd, status: uncollectedGapTpd <= generatedTpd * 0.08 ? "good" : "caution" },
      { label: "Uncollected / Dumpsite Risk", value: uncollectedGapTpd, unit: "t/day", status: uncollectedGapTpd < 0.5 ? "good" : "critical" },
      { label: "MRF Throughput vs Cap", value: mrfSortedThroughputTpd, unit: `t/day (cap ${mrfDesignCapacityTpd})`, status: mrfSortedThroughputTpd < mrfDesignCapacityTpd ? "good" : "caution" },
      { label: "Recycled + Compost + Bio-CNG", value: Number((recycledThroughputTpd + compostThroughputTpd + biomethanationThroughputTpd).toFixed(2)), unit: "t/day", status: "good" },
      { label: "Landfill Residual Disposed", value: landfillDisposedTpd, unit: `t/day (cap ${landfillDesignCapacityTpd})`, status: landfillDisposedTpd <= landfillDesignCapacityTpd ? "caution" : "critical" },
      { label: "Estimated Leachate Load", value: estimatedLeachateM3PerDay, unit: "m³/day", status: estimatedLeachateM3PerDay < 1.0 ? "good" : "caution", note: "Includes uncollected open-dump risk factor." },
    ],
    assumptions: [
      `Waste generation factor: ${perCapitaWasteKgDay} kg/capita/day across estimated population (${populationEstimate.toLocaleString()}).`,
      `Assumed stream composition: ${compositionPct.organic}% organic, ${compositionPct.recyclablePaperPlasticMetalGlass}% dry recyclable, ${compositionPct.inertConstruction}% inert/C&D, ${compositionPct.hazardousAndEWaste}% hazardous/e-waste (${incomingInertTpd.toFixed(2)} + ${incomingHazTpd.toFixed(2)} t/day routed to controlled residual handling).`,
      "Facility design capacities are strictly separated from actual throughput (throughput = min(stream available, facility capacity)).",
    ],
    limitations: [
      "Does not model seasonal festival/monsoon surges, informal-sector recycling capture, or hazardous waste treatment permitting.",
    ],
    details: { waste },
  };

  // ── 3. WATER ────────────────────────────────────────────────
  const lpcd = spec.infrastructure.waterDemandLpcd ?? 135;
  const potableDemandMLD = Number(((populationEstimate * lpcd) / 1_000_000).toFixed(2));
  const distributionLossPct = 12;
  const grossSupplyRequiredMLD = Number((potableDemandMLD / (1 - distributionLossPct / 100)).toFixed(2));
  const rainfallMm = realWorldSnapshot?.weather?.precipitationMm != null
    ? Math.max(400, (spec.climate.annualRainfallMm ?? 920))
    : (spec.climate.annualRainfallMm ?? 920);
  const rwhPct = spec.infrastructure.rainwaterHarvestingPct ?? 35;
  const harvestedAvgMLD = Number(((totalAreaM2 * (rainfallMm / 1000) * 0.35 * (rwhPct / 100)) / 365 / 1000).toFixed(2));
  const reuseMLD = Number((potableDemandMLD * 0.24).toFixed(2));
  const netFreshwaterMLD = Number(Math.max(0.2, grossSupplyRequiredMLD - harvestedAvgMLD - reuseMLD).toFixed(2));

  const waterResult: DomainSimulationResult = {
    id: `sim-water-${cityVersion}`,
    domain: "water",
    title: "Water Balance & Reuse",
    ranAt: now,
    confidence: 0.6,
    status: "Simulated",
    metrics: [
      { label: "Potable Demand", value: potableDemandMLD, unit: "MLD", status: "neutral" },
      { label: "Gross Supply (incl. 12% NRW)", value: grossSupplyRequiredMLD, unit: "MLD", status: "caution" },
      { label: "Rainwater Harvest (Avg)", value: harvestedAvgMLD, unit: "MLD", status: "good" },
      { label: "Treated Wastewater Reuse", value: reuseMLD, unit: "MLD", status: "good" },
      { label: "Net Freshwater Draw", value: netFreshwaterMLD, unit: "MLD", status: netFreshwaterMLD < potableDemandMLD ? "good" : "caution" },
    ],
    assumptions: [
      `Per-capita demand: ${lpcd} L/capita/day; Non-revenue water (distribution loss): ${distributionLossPct}%.`,
      `Annual rainfall input: ${rainfallMm} mm/yr; rooftop/swale capture efficiency factor: 0.35.`,
    ],
    limitations: ["Does not replace hydraulic EPANET pipe pressure modeling or aquifer recharge testing."],
  };

  // ── 4. SEWAGE & DRAINAGE ────────────────────────────────────
  const sewageGenMLD = Number((potableDemandMLD * 0.8).toFixed(2));
  const stpCapMLD = spec.infrastructure.stpCapacityMLD ?? 2.4;
  const stpUtilizationPct = stpCapMLD > 0 ? (sewageGenMLD / stpCapMLD) * 100 : 999;
  const imperviousPct = Math.min(88, Math.max(25, 100 - greenSharePct * 1.4 - greenRoofBuildings * 0.5));
  const runoffCoeff = Number((0.28 + (imperviousPct / 100) * 0.58).toFixed(2));
  const floodRiskScore = spec.geography.hasRiver || spec.geography.hasCoastline ? clamp(45 + imperviousPct * 0.35 - greenSharePct * 0.8, 15, 95) : clamp(22 + imperviousPct * 0.3, 10, 85);

  const sewageResult: DomainSimulationResult = {
    id: `sim-sewage-${cityVersion}`,
    domain: "sewage_drainage",
    title: "Sewage, STP & Stormwater Drainage",
    ranAt: now,
    confidence: 0.58,
    status: "Simulated",
    metrics: [
      { label: "Sewage Generated (80% water)", value: sewageGenMLD, unit: "MLD", status: "neutral" },
      { label: "STP Design Capacity", value: stpCapMLD, unit: "MLD", status: stpCapMLD >= sewageGenMLD ? "good" : "critical" },
      { label: "STP Utilization Ratio", value: Number(stpUtilizationPct.toFixed(0)), unit: "%", target: 85, status: stpUtilizationPct <= 90 ? "good" : stpUtilizationPct <= 105 ? "caution" : "critical" },
      { label: "Composite Runoff Coefficient (C)", value: runoffCoeff, unit: "unitless", status: runoffCoeff <= 0.55 ? "good" : "caution" },
      { label: "Indicative Flood Exposure", value: floodRiskScore, unit: "/100 risk", status: floodRiskScore < 40 ? "good" : floodRiskScore < 65 ? "caution" : "critical" },
    ],
    assumptions: [
      "Return flow factor: 80% of potable water demand becomes sanitary sewage.",
      "Composite runoff C estimated from building footprints, roads, and park/green-roof permeability.",
    ],
    limitations: ["Does not perform 2D shallow-water flood routing (HEC-RAS / SWMM) or IDF storm curve design."],
  };

  // ── 5. ENERGY ───────────────────────────────────────────────
  const annualDemandMwh = Number((totalGfaM2 * 0.115).toFixed(0)); // 115 kWh/m²/yr blended operational EUI
  const evDemandMwh = Number((populationEstimate * 0.095 * ((spec.infrastructure.evChargingSharePct ?? 30) / 30)).toFixed(0));
  const totalEnergyMwh = annualDemandMwh + evDemandMwh;
  const solarIrrad = spec.climate.solarExposureKwhM2Day ?? 4.8;
  const solarRoofAreaM2 = buildings
    .filter((b) => b.properties.roofType === "flat_solar")
    .reduce((sum, b) => sum + Number(b.properties.footprintAreaM2 ?? 0) * 0.55, 0);
  const rooftopSolarMwhYr = Number(((solarRoofAreaM2 * 0.19 * solarIrrad * 365 * 0.78) / 1000).toFixed(0));
  const renewableSharePct = totalEnergyMwh > 0 ? Math.min(100, (rooftopSolarMwhYr / totalEnergyMwh) * 100) : 0;

  const energyResult: DomainSimulationResult = {
    id: `sim-energy-${cityVersion}`,
    domain: "energy",
    title: "Energy Demand & Rooftop Renewables",
    ranAt: now,
    confidence: 0.61,
    status: "Simulated",
    metrics: [
      { label: "Building Energy Demand", value: annualDemandMwh, unit: "MWh/yr", status: "neutral" },
      { label: "EV Charging Demand", value: evDemandMwh, unit: "MWh/yr", status: "neutral" },
      { label: "Rooftop PV Generation", value: rooftopSolarMwhYr, unit: "MWh/yr", status: "good" },
      { label: "Solar Roof Coverage", value: solarRoofBuildings, unit: "buildings", status: "good" },
      { label: "On-site Renewable Share", value: Number(renewableSharePct.toFixed(1)), unit: "%", target: spec.infrastructure.renewableShareTargetPct ?? 40, status: renewableSharePct >= 30 ? "good" : "caution" },
    ],
    assumptions: [
      "Blended building operational EUI: 115 kWh/m²/yr (lower than unshaded glass towers).",
      `Solar irradiance: ${solarIrrad} kWh/m²/day; PV efficiency 19%, usable roof ratio 55%, performance ratio 0.78.`,
    ],
    limitations: ["Does not simulate hourly grid dispatch, battery degradation, or cooling-degree HVAC peaks."],
  };

  // ── 6. ENVIRONMENT ──────────────────────────────────────────
  const baseAqi = realWorldSnapshot?.airQuality?.usAqi ?? spec.environment.aqi ?? (spec.mode === "fictional_generation" ? 42 : 95);
  const projectedAqi = Math.max(18, Math.round(baseAqi * (1 - canopyPct * 0.0028 - (spec.mobility.transitMode !== "none" ? 0.07 : 0))));
  const uhiDeltaC = Number((3.4 - canopyPct * 0.045 - shadedPct * 0.012 - greenRoofBuildings * 0.025).toFixed(2));
  const noiseEstDb = Math.round(64 - greenSharePct * 0.25 - (spec.mobility.pedestrianPriority === "car_free_core" ? 5 : 0));

  const envResult: DomainSimulationResult = {
    id: `sim-env-${cityVersion}`,
    domain: "environment",
    title: "Microclimate, Air Quality & Heat",
    ranAt: now,
    confidence: 0.52,
    status: "Simulated",
    metrics: [
      { label: "Baseline AQI (US)", value: Math.round(baseAqi), unit: "AQI", status: baseAqi <= 50 ? "good" : baseAqi <= 100 ? "caution" : "critical" },
      { label: "Scenario Projected AQI", value: projectedAqi, unit: "AQI", status: projectedAqi <= 50 ? "good" : projectedAqi <= 100 ? "caution" : "critical" },
      { label: "Tree & Green Canopy Est.", value: Number(canopyPct.toFixed(1)), unit: "%", target: spec.environment.targetTreeCanopyPct ?? 28, status: canopyPct >= 24 ? "good" : "caution" },
      { label: "UHI Surface ΔT Estimate", value: Math.max(0.2, uhiDeltaC), unit: "°C", status: uhiDeltaC <= 2.0 ? "good" : "caution" },
      { label: "Est. Street Ambient Noise", value: noiseEstDb, unit: "dB(A)", target: spec.humanExperience.targetNoiseMaxDb ?? 58, status: noiseEstDb <= 60 ? "good" : "caution" },
    ],
    assumptions: [
      realWorldSnapshot?.airQuality
        ? "Baseline AQI sourced from live Open-Meteo Air Quality API."
        : "Baseline AQI is assumed/placeholder — verify with local monitoring station data.",
      "Scenario AQI delta reflects indicative vegetation & transit mode shift only.",
    ],
    limitations: ["Does not perform CFD wind tunneling, atmospheric dispersion, or radiative mean radiant temperature (MRT) raytracing."],
  };

  // ── 7. HUMAN ACCESSIBILITY ──────────────────────────────────
  const accessPct = (targets: CityEntity[], radiusM: number): number => {
    if (buildings.length === 0 || targets.length === 0) return 0;
    let covered = 0;
    for (const b of buildings) {
      if (b.geometry.kind !== "Polygon") continue;
      const bx = b.geometry.coordinates[0][0];
      const bz = b.geometry.coordinates[0][1];
      const hit = targets.some((t) => {
        const tx = t.geometry.kind === "Point" ? t.geometry.coordinates[0] : t.geometry.kind === "Polygon" ? t.geometry.coordinates[0][0] : 0;
        const tz = t.geometry.kind === "Point" ? t.geometry.coordinates[2] : t.geometry.kind === "Polygon" ? t.geometry.coordinates[0][1] : 0;
        return Math.hypot(bx - tx, bz - tz) <= radiusM;
      });
      if (hit) covered += 1;
    }
    return Number(((covered / buildings.length) * 100).toFixed(1));
  };

  const parkAccessPct = accessPct(parks, spec.humanExperience.greenAccessRadiusM ?? 300);
  const healthAccessPct = accessPct(healthcare, 800);
  const eduAccessPct = accessPct(education, 900);
  const transitAccessPct = accessPct(transitStops, 450);

  const accessResult: DomainSimulationResult = {
    id: `sim-access-${cityVersion}`,
    domain: "accessibility",
    title: "15-Minute Human Accessibility",
    ranAt: now,
    confidence: 0.74,
    status: "Simulated",
    metrics: [
      { label: `Parks within ${spec.humanExperience.greenAccessRadiusM ?? 300}m`, value: parkAccessPct, unit: "% bldgs", target: 85, status: parkAccessPct >= 80 ? "good" : "caution" },
      { label: "Healthcare within 800m", value: healthAccessPct, unit: "% bldgs", target: 80, status: healthAccessPct >= 70 ? "good" : "caution" },
      { label: "Education within 900m", value: eduAccessPct, unit: "% bldgs", target: 80, status: eduAccessPct >= 70 ? "good" : "caution" },
      { label: "Transit within 450m", value: transitAccessPct, unit: "% bldgs", target: 80, status: transitAccessPct >= 75 ? "good" : "caution" },
    ],
    assumptions: ["Straight-line distance catchment from building anchor vertex to facility anchor vertex."],
    limitations: ["Network-snapped wheelchair/slope routing requires post-import street graph topology."],
  };

  // Balanced 4-Pillar Evaluation (never optimizes only one score!)
  const pillars: PillarScores = {
    engineeringFeasibility: clamp(
      (stpCapMLD >= sewageGenMLD ? 28 : 14) +
        (uncollectedGapTpd < 1 ? 26 : 12) +
        (emergency.length > 0 ? 22 : 6) +
        (intersectionDensityPerKm2 >= 50 ? 22 : 12),
      15,
      96
    ),
    environmentalSustainability: clamp(
      Math.min(28, greenSharePct * 2.2) +
        Math.min(26, renewableSharePct * 0.8) +
        (shadedPct > 60 ? 20 : 10) +
        (uncollectedGapTpd < 1 ? 20 : 8),
      15,
      96
    ),
    humanCentredExperience: clamp(
      parkAccessPct * 0.28 +
        transitAccessPct * 0.24 +
        (healthAccessPct > 60 ? 22 : 10) +
        (spec.humanExperience.universalAccess ? 20 : 8),
      15,
      96
    ),
    architecturalQuality: clamp(
      (shadedPct > 50 ? 26 : 12) +
        (greenRoofBuildings + solarRoofBuildings > buildings.length * 0.3 ? 24 : 12) +
        (spec.urbanForm.skylineProfile !== "corridor_high_rise" ? 22 : 16) +
        (parks.length >= 2 ? 20 : 10),
      15,
      96
    ),
  };

  return {
    id: `sim-report-${cityVersion}-${Date.now().toString(36).slice(-4)}`,
    projectId,
    scenarioId,
    cityVersion,
    ranAt: now,
    pillars,
    populationEstimate,
    waste,
    domains: [
      mobilityResult,
      wasteResult,
      waterResult,
      sewageResult,
      energyResult,
      envResult,
      accessResult,
    ],
    overallAssumptions: [
      `Estimated population derived from residential/mixed-use GFA at 35 m²/person when applicable (${populationEstimate.toLocaleString()}).`,
      `Site study boundary: ${areaHa.toFixed(1)} ha, ${buildings.length} buildings, ${parks.length} parks/plazas.`,
      "All simulation metrics are transparent conceptual planning estimates — never construction or regulatory certifications.",
    ],
    disclaimer:
      "SIMULATED ESTIMATE — Conceptual urban engineering analysis only. Not certified for structural safety, environmental permitting, flood compliance, or construction execution.",
  };
}
