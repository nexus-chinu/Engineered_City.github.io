import { AssumptionProposal, CitySpecification, MaterialDefinition } from "./types";

export const DEFAULT_MATERIALS: MaterialDefinition[] = [
  {
    id: "mat-limestone-grid",
    name: "Honed Limestone & Precast",
    category: "facade",
    colorHex: "#d6cfc2",
    roughness: 0.78,
    metalness: 0.05,
    embodiedCarbonKgPerM2: 185,
    albedo: 0.56,
    sourceNote: "Illustrative material property — verify EPDs per supplier.",
  },
  {
    id: "mat-modern-timber",
    name: "Mass Timber & Pale Plaster",
    category: "facade",
    colorHex: "#c9ab85",
    roughness: 0.72,
    metalness: 0.02,
    embodiedCarbonKgPerM2: 92,
    albedo: 0.44,
    sourceNote: "Illustrative biogenic mass timber reference.",
  },
  {
    id: "mat-terracotta",
    name: "Terracotta Brise-Soleil",
    category: "facade",
    colorHex: "#b86b52",
    roughness: 0.82,
    metalness: 0.04,
    embodiedCarbonKgPerM2: 160,
    albedo: 0.38,
    sourceNote: "Passive solar shading terracotta louver system.",
  },
  {
    id: "mat-glazed-louvre",
    name: "Low-E Glazing & Anodized Aluminium",
    category: "facade",
    colorHex: "#7fa2b8",
    roughness: 0.25,
    metalness: 0.45,
    embodiedCarbonKgPerM2: 290,
    albedo: 0.32,
    sourceNote: "High embodied carbon — offset with solar shading and daylight gains.",
  },
  {
    id: "mat-concrete-civic",
    name: "Architectural Low-Carbon Concrete",
    category: "facade",
    colorHex: "#9aa3ad",
    roughness: 0.84,
    metalness: 0.06,
    embodiedCarbonKgPerM2: 215,
    albedo: 0.42,
    sourceNote: "Illustrative SCM-blended civic concrete.",
  },
  {
    id: "mat-green-roof",
    name: "Extensive Sedum Green Roof",
    category: "roof",
    colorHex: "#4d7c59",
    roughness: 0.94,
    metalness: 0.0,
    embodiedCarbonKgPerM2: 54,
    albedo: 0.28,
    sourceNote: "Stormwater retention & cooling layer assumption.",
  },
  {
    id: "mat-solar-roof",
    name: "Bifacial PV Roof Array",
    category: "roof",
    colorHex: "#1e3a5f",
    roughness: 0.3,
    metalness: 0.6,
    embodiedCarbonKgPerM2: 145,
    albedo: 0.14,
    sourceNote: "Illustrative crystalline silicon PV module array.",
  },
  {
    id: "mat-asphalt-permeable",
    name: "Permeable Dark Asphalt",
    category: "paving",
    colorHex: "#363e47",
    roughness: 0.92,
    metalness: 0.02,
    embodiedCarbonKgPerM2: 48,
    albedo: 0.12,
    sourceNote: "Permeable arterial & collector street paving.",
  },
  {
    id: "mat-stone-footpath",
    name: "Cool Granitic Sidewalk",
    category: "paving",
    colorHex: "#a7adb5",
    roughness: 0.88,
    metalness: 0.02,
    embodiedCarbonKgPerM2: 64,
    albedo: 0.48,
    sourceNote: "Universal-access pedestrian promenade paving.",
  },
  {
    id: "mat-river-water",
    name: "Surface Water Body",
    category: "water",
    colorHex: "#2c6b8e",
    roughness: 0.18,
    metalness: 0.15,
    embodiedCarbonKgPerM2: 0,
    albedo: 0.08,
    sourceNote: "Conceptual hydrological surface representation.",
  },
];

export function createBlankSpecification(
  mode: CitySpecification["mode"] = "fictional_generation"
): CitySpecification {
  return {
    projectName:
      mode === "real_world_redevelopment"
        ? "Chandigarh Sector Redevelopment Study"
        : "Solstice Riverfront District",
    description:
      mode === "real_world_redevelopment"
        ? "Mixed-use transit-oriented infill preserving existing civic fabric and stormwater corridors."
        : "A climate-responsive, walkable riverfront district balancing circular waste systems, shade, and mid-rise housing.",
    mode,
    scale: "district",
    naturalLanguageBrief: "",
    seed: 4207,
    geography: {
      locationLabel: mode === "real_world_redevelopment" ? "Chandigarh, India" : "Synthetic Riverine Basin",
      latitude: mode === "real_world_redevelopment" ? 30.7333 : 21.5,
      longitude: mode === "real_world_redevelopment" ? 76.7794 : 78.2,
      boundaryWidthM: 760,
      boundaryDepthM: 640,
      elevationBaseM: mode === "real_world_redevelopment" ? 321 : 18,
      terrainPreset: mode === "real_world_redevelopment" ? "temperate" : "riverine",
      slopePct: 2.2,
      soilType: mode === "real_world_redevelopment" ? "Alluvial sandy loam (unverified)" : "Synthetic alluvial loam",
      hasRiver: mode === "fictional_generation",
      hasCoastline: false,
      hasLake: false,
    },
    climate: {
      meanTempC: null,
      seasonality: "",
      humidityPct: null,
      annualRainfallMm: null,
      windSpeedMs: null,
      windDirectionDeg: null,
      solarExposureKwhM2Day: null,
      atmosphericPressureHpa: null,
      koppenClass: "",
    },
    environment: {
      aqi: null,
      pm25: null,
      pm10: null,
      noiseDb: null,
      targetTreeCanopyPct: 28,
      vegetationType: "",
      surfaceTempC: null,
      waterQualityNote: "",
      floodExposure: "unknown",
      heatExposure: "unknown",
    },
    population: {
      targetPopulation: 14500,
      targetDensityPerHa: 298,
      avgHouseholdSize: 3.4,
      medianAge: null,
      employmentRatioPct: 58,
      annualGrowthPct: null,
      dayPopulationFactor: 1.25,
    },
    urbanForm: {
      targetFAR: 2.4,
      maxGroundCoveragePct: 45,
      maxBuildingHeightM: 42,
      arterialWidthM: 22,
      collectorWidthM: 14,
      localStreetWidthM: 9,
      blockLengthM: 110,
      blockDepthM: 90,
      frontSetbackM: 4,
      sideSetbackM: 3,
      skylineProfile: "mid_rise_stepped",
      mixedUseSharePct: 35,
    },
    mobility: {
      pedestrianPriority: "high",
      cycleNetworkTargetPct: 80,
      transitMode: "brt",
      stationSpacingM: 450,
      parkingRatioPerUnit: 0.4,
      freightAccessNote: "Rear-lane off-peak delivery windows",
      emergencyTargetMin: 6,
    },
    infrastructure: {
      wasteCollectionTargetPct: 95,
      mrfCapacityTpd: 8,
      compostCapacityTpd: 5,
      biomethanationCapacityTpd: 4,
      recyclingRatePct: 48,
      wteCapacityTpd: 2,
      landfillCapacityTpd: 12,
      waterDemandLpcd: 135,
      rainwaterHarvestingPct: 35,
      sewerCoverageTargetPct: 96,
      stpCapacityMLD: 2.4,
      renewableShareTargetPct: 42,
      evChargingSharePct: 30,
      telecomReadiness: "Fibre-to-premise duct corridor",
    },
    humanExperience: {
      walkabilityTarget: 85,
      universalAccess: true,
      thermalComfortPriority: "high",
      safetyLightingLevel: "high",
      daylightAccessPct: 82,
      targetNoiseMaxDb: 58,
      greenAccessRadiusM: 300,
      privacySetbackNote: "Min 6 m window-to-window courtyard separation",
      socialPlazaSharePct: 12,
    },
    aesthetics: {
      architecturalLanguage: "Climate-responsive contemporary",
      primaryMaterial: "Terracotta brise-soleil & limestone",
      facadePalette: "terracotta_brise_soleil",
      roofStrategy: "flat_solar",
      shadingDevices: true,
      streetFurnitureStyle: "Timber benches, bioswale kerbs, shaded bollards",
      skylineNotes: "Stepped mid-rise edge opening toward central green & water corridor",
      nightLightingKelvin: 3000,
    },
    budgetAndConstraints: {
      budgetUsdMillions: null,
      availableLandHa: 48.6,
      ownershipNote: "",
      regulatoryNote: "Conceptual only — local zoning, FAR, fire, and EIA approvals required.",
      timelineYears: 10,
      phasingNote: "Phase 1: core transit & utilities; Phase 2: mixed-use blocks; Phase 3: perimeter infill",
    },
  };
}

export function proposeMissingAssumptions(spec: CitySpecification): AssumptionProposal[] {
  const proposals: AssumptionProposal[] = [];

  if (spec.climate.meanTempC == null) {
    const temp =
      spec.geography.terrainPreset === "arid"
        ? 31
        : spec.geography.terrainPreset === "tropical"
          ? 27
          : spec.geography.terrainPreset === "mountainous"
            ? 14
            : 22;
    proposals.push({
      id: "asm-temp",
      group: "Climate",
      field: "climate.meanTempC",
      proposedValue: temp,
      reason: `Estimated mean annual temperature for ${spec.geography.terrainPreset} preset (unverified; fetch live Open-Meteo data in Mode A).`,
      confidence: 0.45,
      approved: false,
    });
  }

  if (spec.climate.annualRainfallMm == null) {
    const rain =
      spec.geography.terrainPreset === "arid"
        ? 220
        : spec.geography.terrainPreset === "tropical"
          ? 2100
          : spec.geography.terrainPreset === "coastal"
            ? 1450
            : 880;
    proposals.push({
      id: "asm-rain",
      group: "Climate",
      field: "climate.annualRainfallMm",
      proposedValue: rain,
      reason: `Typical annual rainfall placeholder for ${spec.geography.terrainPreset} runoff & rainwater simulation.`,
      confidence: 0.4,
      approved: false,
    });
  }

  if (spec.climate.humidityPct == null) {
    proposals.push({
      id: "asm-humidity",
      group: "Climate",
      field: "climate.humidityPct",
      proposedValue: spec.geography.terrainPreset === "arid" ? 32 : 64,
      reason: "Baseline relative humidity assumption for thermal comfort scoring.",
      confidence: 0.42,
      approved: false,
    });
  }

  if (spec.environment.aqi == null) {
    proposals.push({
      id: "asm-aqi",
      group: "Environment",
      field: "environment.aqi",
      proposedValue: spec.mode === "fictional_generation" ? 42 : 95,
      reason:
        spec.mode === "fictional_generation"
          ? "Clean-air baseline for synthetic scenario comparison."
          : "Missing real-world AQI — placeholder only until Open-Meteo Air Quality is fetched.",
      confidence: 0.35,
      approved: false,
    });
  }

  if (spec.population.targetPopulation == null) {
    proposals.push({
      id: "asm-pop",
      group: "Population",
      field: "population.targetPopulation",
      proposedValue: 12000,
      reason: "Baseline district population required to size water, waste, sewage, and service demand.",
      confidence: 0.5,
      approved: false,
    });
  }

  if (spec.infrastructure.waterDemandLpcd == null) {
    proposals.push({
      id: "asm-water",
      group: "Infrastructure",
      field: "infrastructure.waterDemandLpcd",
      proposedValue: 135,
      reason: "Standard urban piped water benchmark (135 L/capita/day) for preliminary balance modeling.",
      confidence: 0.65,
      approved: false,
    });
  }

  if (spec.climate.solarExposureKwhM2Day == null) {
    proposals.push({
      id: "asm-solar",
      group: "Climate",
      field: "climate.solarExposureKwhM2Day",
      proposedValue: spec.geography.terrainPreset === "arid" ? 6.1 : 4.8,
      reason: "Default horizontal solar irradiance assumption for rooftop PV energy estimates.",
      confidence: 0.48,
      approved: false,
    });
  }

  return proposals;
}
