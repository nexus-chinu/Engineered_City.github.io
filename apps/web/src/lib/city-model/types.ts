export type CityMode = "real_world_redevelopment" | "fictional_generation";
export type CityScale = "neighbourhood" | "district" | "city" | "metropolitan";

export type DataStatus = "Existing" | "Proposed" | "Synthetic" | "Derived" | "Imported";
export type CreationMethod = "procedural" | "manual" | "imported" | "ai_assisted" | "simulated";
export type QualityLevel = "verified" | "estimated" | "incomplete" | "synthetic" | "simulated";
export type ValidationLevel = "valid" | "warning" | "error" | "unvalidated";

export type EntityType =
  | "Project"
  | "City"
  | "GeographicBoundary"
  | "Region"
  | "District"
  | "Neighbourhood"
  | "Parcel"
  | "Building"
  | "Road"
  | "Intersection"
  | "Footpath"
  | "Bridge"
  | "TransitRoute"
  | "TransitStop"
  | "WaterBody"
  | "WaterNetwork"
  | "SewerNetwork"
  | "DrainageNetwork"
  | "WasteFacility"
  | "WasteCollectionRoute"
  | "EnergyFacility"
  | "GreenSpace"
  | "PublicFacility"
  | "HealthcareFacility"
  | "EducationFacility"
  | "EmergencyFacility"
  | "DesignReference"
  | "Material"
  | "Simulation"
  | "Scenario"
  | "GenerationJob"
  | "CityVersion";

export type EnvironmentPreset =
  | "coastal"
  | "riverine"
  | "mountainous"
  | "arid"
  | "tropical"
  | "temperate";

export type LandUse =
  | "residential"
  | "commercial"
  | "mixed_use"
  | "industrial"
  | "civic"
  | "institutional"
  | "open_space"
  | "infrastructure";

export type RoofType = "flat_solar" | "flat_green" | "pitched" | "stepped" | "courtyard";
export type FacadeStyle = "modern_timber" | "terracotta_brise_soleil" | "limestone_grid" | "glazed_louvre" | "concrete_civic";

export interface CRSRef {
  code: string;
  originLat: number;
  originLon: number;
  unit: "meters" | "degrees";
}

export interface ProvenanceRecord {
  sourceName: string;
  sourceUrl?: string;
  organization: string;
  collectedAt?: string;
  coverage?: string;
  license: string;
  format?: string;
  crs: string;
  quality: QualityLevel;
  confidence: number; // 0 to 1
  processingHistory: string[];
}

export interface ValidationState {
  status: ValidationLevel;
  messages: string[];
}

export type Point2D = [number, number]; // [x, z] in local meters (east, south)
export type Point3D = [number, number, number]; // [x, y, z] in local meters

export type LocalGeometry =
  | { kind: "Point"; coordinates: Point3D }
  | { kind: "LineString"; coordinates: Point3D[] }
  | { kind: "Polygon"; coordinates: Point2D[]; elevation?: number; height?: number }
  | { kind: "TerrainGrid"; width: number; depth: number; cols: number; rows: number; elevations: number[] };

export interface CityEntity {
  id: string;
  name: string;
  type: EntityType;
  parentId: string | null;
  status: DataStatus;
  creationMethod: CreationMethod;
  crs: CRSRef;
  geometry: LocalGeometry;
  provenance: ProvenanceRecord;
  inputParameters: Record<string, unknown>;
  generationVersion: number;
  properties: Record<string, unknown>;
  validationState: ValidationState;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialDefinition {
  id: string;
  name: string;
  category: "facade" | "roof" | "paving" | "landscape" | "water";
  colorHex: string;
  roughness: number;
  metalness: number;
  embodiedCarbonKgPerM2: number;
  albedo: number;
  sourceNote: string;
}

export interface CitySpecification {
  projectName: string;
  description: string;
  mode: CityMode;
  scale: CityScale;
  naturalLanguageBrief: string;
  seed: number;

  geography: {
    locationLabel?: string;
    latitude?: number | null;
    longitude?: number | null;
    boundaryWidthM?: number | null;
    boundaryDepthM?: number | null;
    elevationBaseM?: number | null;
    terrainPreset: EnvironmentPreset;
    slopePct?: number | null;
    soilType?: string;
    hasRiver?: boolean;
    hasCoastline?: boolean;
    hasLake?: boolean;
    municipalLimitNote?: string;
    metropolitanLimitNote?: string;
  };

  climate: {
    meanTempC?: number | null;
    seasonality?: string;
    humidityPct?: number | null;
    annualRainfallMm?: number | null;
    windSpeedMs?: number | null;
    windDirectionDeg?: number | null;
    solarExposureKwhM2Day?: number | null;
    atmosphericPressureHpa?: number | null;
    koppenClass?: string;
  };

  environment: {
    aqi?: number | null;
    pm25?: number | null;
    pm10?: number | null;
    noiseDb?: number | null;
    targetTreeCanopyPct?: number | null;
    vegetationType?: string;
    surfaceTempC?: number | null;
    waterQualityNote?: string;
    floodExposure?: "low" | "moderate" | "high" | "unknown";
    heatExposure?: "low" | "moderate" | "high" | "unknown";
  };

  population: {
    targetPopulation?: number | null;
    targetDensityPerHa?: number | null;
    avgHouseholdSize?: number | null;
    medianAge?: number | null;
    employmentRatioPct?: number | null;
    annualGrowthPct?: number | null;
    dayPopulationFactor?: number | null;
  };

  urbanForm: {
    targetFAR?: number | null;
    maxGroundCoveragePct?: number | null;
    maxBuildingHeightM?: number | null;
    arterialWidthM?: number | null;
    collectorWidthM?: number | null;
    localStreetWidthM?: number | null;
    blockLengthM?: number | null;
    blockDepthM?: number | null;
    frontSetbackM?: number | null;
    sideSetbackM?: number | null;
    skylineProfile?: "low_rise" | "mid_rise_stepped" | "corridor_high_rise" | "polycentric";
    mixedUseSharePct?: number | null;
  };

  mobility: {
    pedestrianPriority?: "standard" | "high" | "car_free_core";
    cycleNetworkTargetPct?: number | null;
    transitMode?: "brt" | "light_rail" | "metro" | "bus" | "none";
    stationSpacingM?: number | null;
    parkingRatioPerUnit?: number | null;
    freightAccessNote?: string;
    emergencyTargetMin?: number | null;
  };

  infrastructure: {
    wasteCollectionTargetPct?: number | null;
    mrfCapacityTpd?: number | null;
    compostCapacityTpd?: number | null;
    biomethanationCapacityTpd?: number | null;
    recyclingRatePct?: number | null;
    wteCapacityTpd?: number | null;
    landfillCapacityTpd?: number | null;
    waterDemandLpcd?: number | null;
    rainwaterHarvestingPct?: number | null;
    sewerCoverageTargetPct?: number | null;
    stpCapacityMLD?: number | null;
    renewableShareTargetPct?: number | null;
    evChargingSharePct?: number | null;
    telecomReadiness?: string;
  };

  humanExperience: {
    walkabilityTarget?: number | null;
    universalAccess?: boolean;
    thermalComfortPriority?: "high" | "medium" | "standard";
    safetyLightingLevel?: "high" | "standard";
    daylightAccessPct?: number | null;
    targetNoiseMaxDb?: number | null;
    greenAccessRadiusM?: number | null;
    privacySetbackNote?: string;
    socialPlazaSharePct?: number | null;
  };

  aesthetics: {
    architecturalLanguage: string;
    primaryMaterial: string;
    facadePalette: FacadeStyle;
    roofStrategy: RoofType;
    shadingDevices: boolean;
    streetFurnitureStyle?: string;
    skylineNotes?: string;
    nightLightingKelvin?: number | null;
  };

  budgetAndConstraints: {
    budgetUsdMillions?: number | null;
    availableLandHa?: number | null;
    ownershipNote?: string;
    regulatoryNote?: string;
    timelineYears?: number | null;
    phasingNote?: string;
  };
}

export interface AssumptionProposal {
  id: string;
  group: string;
  field: string;
  proposedValue: string | number | boolean;
  reason: string;
  confidence: number;
  approved: boolean;
}

export interface RealWorldSnapshot {
  retrievedAt: string;
  query: string;
  latitude: number;
  longitude: number;
  elevationM?: number | null;
  elevationGrid?: { cols: number; rows: number; values: number[]; source: string } | null;
  weather?: {
    temperatureC: number | null;
    humidityPct: number | null;
    precipitationMm: number | null;
    windSpeedMs: number | null;
    windDirectionDeg: number | null;
    pressureHpa: number | null;
    solarRadiationWm2: number | null;
    source: string;
    license: string;
  } | null;
  airQuality?: {
    europeanAqi: number | null;
    usAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    source: string;
    license: string;
  } | null;
  osmCounts?: {
    buildings: number;
    roads: number;
    parks: number;
    water: number;
  } | null;
  osmFeatures?: {
    buildings: Array<{ id: string; name?: string; levels?: number; coords: Point2D[] }>;
    roads: Array<{ id: string; name?: string; highway?: string; coords: Point2D[] }>;
    parks: Array<{ id: string; name?: string; coords: Point2D[] }>;
    water: Array<{ id: string; name?: string; coords: Point2D[] }>;
  } | null;
  warnings: string[];
  missingData: string[];
  provenance: ProvenanceRecord[];
}

export interface SimulationMetric {
  label: string;
  value: number;
  unit: string;
  target?: number;
  status: "good" | "caution" | "critical" | "neutral";
  note?: string;
}

export interface WasteStageBreakdown {
  generatedTpd: number;
  collectedTpd: number;
  uncollectedGapTpd: number;
  mrfSortedThroughputTpd: number;
  mrfDesignCapacityTpd: number;
  compostThroughputTpd: number;
  compostDesignCapacityTpd: number;
  biomethanationThroughputTpd: number;
  biomethanationDesignCapacityTpd: number;
  recycledThroughputTpd: number;
  wteThroughputTpd: number;
  wteDesignCapacityTpd: number;
  landfillDisposedTpd: number;
  landfillDesignCapacityTpd: number;
  estimatedLeachateM3PerDay: number;
  compositionPct: {
    organic: number;
    recyclablePaperPlasticMetalGlass: number;
    inertConstruction: number;
    hazardousAndEWaste: number;
  };
}

export interface PillarScores {
  engineeringFeasibility: number;
  environmentalSustainability: number;
  humanCentredExperience: number;
  architecturalQuality: number;
}

export interface DomainSimulationResult {
  id: string;
  domain: "mobility" | "waste" | "water" | "sewage_drainage" | "energy" | "environment" | "accessibility";
  title: string;
  ranAt: string;
  confidence: number;
  status: "Simulated";
  metrics: SimulationMetric[];
  assumptions: string[];
  limitations: string[];
  details?: Record<string, unknown>;
}

export interface FullSimulationReport {
  id: string;
  projectId: string;
  scenarioId: string;
  cityVersion: number;
  ranAt: string;
  pillars: PillarScores;
  populationEstimate: number;
  waste: WasteStageBreakdown;
  domains: DomainSimulationResult[];
  overallAssumptions: string[];
  disclaimer: string;
}

export interface GenerationJob {
  id: string;
  stage: string;
  status: "queued" | "running" | "succeeded" | "failed";
  progressPct: number;
  messages: string[];
  startedAt: string;
  completedAt: string;
}

export interface CityVersion {
  id: string;
  versionNumber: number;
  label: string;
  summary: string;
  createdAt: string;
  entityCount: number;
  buildingCount: number;
  parkAreaM2: number;
  totalGfaM2: number;
  scenarioId: string;
  entitiesSnapshot: CityEntity[];
}

export interface Scenario {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  spec: CitySpecification;
  simulation?: FullSimulationReport | null;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  entityId?: string;
  detail: string;
}

export interface DigitalCityProject {
  schemaVersion: "1.0.0";
  id: string;
  name: string;
  description: string;
  mode: CityMode;
  scale: CityScale;
  ownerId: string;
  persistenceMode: "local_browser" | "remote_api";
  activeScenarioId: string;
  createdAt: string;
  updatedAt: string;
  spec: CitySpecification;
  realWorldSnapshot?: RealWorldSnapshot | null;
  assumptions: AssumptionProposal[];
  entities: CityEntity[];
  materials: MaterialDefinition[];
  scenarios: Scenario[];
  simulation: FullSimulationReport | null;
  jobs: GenerationJob[];
  versions: CityVersion[];
  auditLog: AuditEntry[];
}
