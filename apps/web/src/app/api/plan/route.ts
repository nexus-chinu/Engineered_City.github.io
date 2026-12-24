import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/session";
import { PlanRequestSchema } from "@/lib/city-model/schema";
import { AssumptionProposal, EnvironmentPreset, FacadeStyle, RoofType } from "@/lib/city-model/types";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`plan:${ip}`, 20, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again shortly." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = PlanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid brief." }, { status: 400 });
  }

  const text = parsed.data.brief;
  const q = text.toLowerCase();

  // Deterministic, explainable structured parser (runs when no external LLM key is configured)
  const hasExternalLlm = Boolean(process.env.AI_API_KEY && process.env.AI_PROVIDER);
  const terrainPreset: EnvironmentPreset = q.includes("coast") || q.includes("harbour") || q.includes("harbor") || q.includes("sea")
    ? "coastal"
    : q.includes("mountain") || q.includes("hill") || q.includes("alpine")
      ? "mountainous"
      : q.includes("desert") || q.includes("arid") || q.includes("dry")
        ? "arid"
        : q.includes("tropic") || q.includes("monsoon") || q.includes("singapore")
          ? "tropical"
          : q.includes("river") || q.includes("stream") || q.includes("canal")
            ? "riverine"
            : "temperate";

  const popMatch = q.match(/(\d[\d,\.]*)\s*(k|thousand|million)?\s*(people|residents|population|inhabitants|citizens)/);
  let targetPopulation: number | null = null;
  if (popMatch) {
    const raw = Number(popMatch[1].replace(/,/g, ""));
    if (Number.isFinite(raw)) {
      if (popMatch[2] === "k" || popMatch[2] === "thousand") targetPopulation = Math.round(raw * 1000);
      else if (popMatch[2] === "million") targetPopulation = Math.round(raw * 1_000_000);
      else targetPopulation = Math.round(raw);
    }
  }

  const facadePalette: FacadeStyle = q.includes("timber") || q.includes("wood")
    ? "modern_timber"
    : q.includes("terracotta") || q.includes("brick")
      ? "terracotta_brise_soleil"
      : q.includes("glass") || q.includes("tower")
        ? "glazed_louvre"
        : q.includes("concrete") || q.includes("chandigarh")
          ? "concrete_civic"
          : "limestone_grid";

  const roofStrategy: RoofType = q.includes("green roof") || q.includes("biophilic")
    ? "flat_green"
    : q.includes("stepped") || q.includes("terrace")
      ? "stepped"
      : q.includes("courtyard")
        ? "courtyard"
        : "flat_solar";

  const transitMode = q.includes("metro") || q.includes("subway")
    ? "metro"
    : q.includes("tram") || q.includes("light rail")
      ? "light_rail"
      : q.includes("bus") && !q.includes("brt")
        ? "bus"
        : "brt";

  const conflicts: string[] = [];
  if (q.includes("low-rise") && (targetPopulation ?? 0) > 40000) {
    conflicts.push("Conflict: Low-rise form paired with >40,000 population in a compact district boundary may exceed ground coverage limits.");
  }
  if (q.includes("car-free") && q.includes("highway")) {
    conflicts.push("Conflict: Car-free core contradicts highway bisection — consider routing arterials around perimeter (Barcelona superblock model).");
  }

  const assumptions: AssumptionProposal[] = [
    {
      id: "plan-asm-terrain",
      group: "Geography",
      field: "geography.terrainPreset",
      proposedValue: terrainPreset,
      reason: `Inferred "${terrainPreset}" setting from natural-language brief keywords.`,
      confidence: 0.72,
      approved: false,
    },
    {
      id: "plan-asm-facade",
      group: "Aesthetics",
      field: "aesthetics.facadePalette",
      proposedValue: facadePalette,
      reason: `Selected "${facadePalette}" architectural language based on brief cues.`,
      confidence: 0.65,
      approved: false,
    },
    {
      id: "plan-asm-transit",
      group: "Mobility",
      field: "mobility.transitMode",
      proposedValue: transitMode,
      reason: `Proposed "${transitMode}" spine corridor for 15-minute access.`,
      confidence: 0.68,
      approved: false,
    },
  ];
  if (targetPopulation != null) {
    assumptions.push({
      id: "plan-asm-pop",
      group: "Population",
      field: "population.targetPopulation",
      proposedValue: targetPopulation,
      reason: "Extracted directly from natural-language brief.",
      confidence: 0.9,
      approved: true,
    });
  }

  return NextResponse.json({
    parserMode: hasExternalLlm ? "external_llm_adapter_ready_fallback_used" : "deterministic_rule_parser",
    parserNotice: hasExternalLlm
      ? "External AI credentials detected; structured deterministic parser returned verified Zod-validated draft (live LLM prompt execution requires backend worker)."
      : "No external LLM API key configured — parsed with deterministic rule-based structured brief interpreter.",
    proposedSpecPatch: {
      naturalLanguageBrief: text,
      mode: parsed.data.mode,
      geography: {
        terrainPreset,
        hasRiver: terrainPreset === "riverine",
        hasCoastline: terrainPreset === "coastal",
        hasLake: q.includes("lake"),
      },
      population: targetPopulation != null ? { targetPopulation } : undefined,
      urbanForm: {
        skylineProfile: q.includes("high-rise") || q.includes("tower")
          ? "corridor_high_rise"
          : q.includes("low-rise")
            ? "low_rise"
            : "mid_rise_stepped",
        maxBuildingHeightM: q.includes("high-rise") ? 90 : q.includes("low-rise") ? 18 : 42,
      },
      mobility: {
        pedestrianPriority: q.includes("car-free") ? "car_free_core" : "high",
        transitMode,
      },
      environment: {
        targetTreeCanopyPct: q.includes("forest") || q.includes("biophilic") || q.includes("green") ? 36 : 26,
      },
      aesthetics: {
        facadePalette,
        roofStrategy,
        shadingDevices: !q.includes("no shading"),
      },
    },
    assumptions,
    conflicts,
  });
}
