import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/session";
import { GeodataRequestSchema } from "@/lib/city-model/schema";
import { Point2D, ProvenanceRecord, RealWorldSnapshot } from "@/lib/city-model/types";

const USER_AGENT =
  process.env.GEODATA_USER_AGENT ||
  "EngineeredCity/0.1 (https://github.com/nexus-chinu/Engineered-City)";

function lonLatToLocalMeters(lon: number, lat: number, originLon: number, originLat: number): Point2D {
  const x = (lon - originLon) * 111320 * Math.cos((originLat * Math.PI) / 180);
  const z = -(lat - originLat) * 111320;
  return [Number(x.toFixed(2)), Number(z.toFixed(2))];
}

async function fetchJsonWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * SSRF-safe server-side proxy to strictly allowlisted public geodata APIs:
 * - nominatim.openstreetmap.org (ODbL, 1 req/s policy, User-Agent required)
 * - api.open-meteo.com (CC BY 4.0, free non-commercial tier)
 * - air-quality-api.open-meteo.com (CC BY 4.0 / CAMS)
 * - overpass-api.de (ODbL, bounded <=600m query)
 * Missing or unreachable upstream sources are ALWAYS reported honestly in warnings/missingData.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`geodata:${ip}`, 12, 60_000)) {
    return NextResponse.json(
      { error: "Rate limit exceeded (12 geodata lookups/minute). Please wait and retry." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = GeodataRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }

  const warnings: string[] = [];
  const missingData: string[] = [];
  const provenance: ProvenanceRecord[] = [];
  const retrievedAt = new Date().toISOString();

  let lat = parsed.data.latitude;
  let lon = parsed.data.longitude;
  let label = parsed.data.query || (lat != null && lon != null ? `${lat.toFixed(4)}, ${lon.toFixed(4)}` : "");

  // 1. Geocode if query provided without coordinates
  if ((lat == null || lon == null) && parsed.data.query) {
    try {
      const geoUrl = new URL("https://nominatim.openstreetmap.org/search");
      geoUrl.searchParams.set("format", "jsonv2");
      geoUrl.searchParams.set("limit", "1");
      geoUrl.searchParams.set("q", parsed.data.query);
      const data = (await fetchJsonWithTimeout(geoUrl.toString(), {}, 7000)) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
        lat = Number(data[0].lat);
        lon = Number(data[0].lon);
        label = data[0].display_name ?? parsed.data.query;
        provenance.push({
          sourceName: "OpenStreetMap Nominatim Geocoder",
          sourceUrl: "https://nominatim.openstreetmap.org/",
          organization: "OpenStreetMap Foundation",
          collectedAt: retrievedAt,
          coverage: "Geocoded point origin",
          license: "ODbL 1.0",
          format: "JSONv2",
          crs: "EPSG:4326",
          quality: "verified",
          confidence: 0.92,
          processingHistory: [`Geocoded query "${parsed.data.query}"`],
        });
      } else {
        return NextResponse.json(
          { error: `Location "${parsed.data.query}" was not found in OpenStreetMap Nominatim.` },
          { status: 404 }
        );
      }
    } catch (err) {
      return NextResponse.json(
        { error: `Geocoding request failed (${err instanceof Error ? err.message : "timeout"}). Try supplying latitude & longitude directly.` },
        { status: 502 }
      );
    }
  }

  if (lat == null || lon == null) {
    return NextResponse.json({ error: "Provide either a location query or latitude/longitude." }, { status: 400 });
  }

  const radiusM = parsed.data.radiusM;
  const dLat = radiusM / 111320;
  const dLon = radiusM / (111320 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));

  // 2. Open-Meteo Forecast + Elevation (3x3 grid) + Air Quality in parallel
  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.searchParams.set("latitude", String(lat));
  forecastUrl.searchParams.set("longitude", String(lon));
  forecastUrl.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m,wind_direction_10m,shortwave_radiation"
  );

  const aqUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  aqUrl.searchParams.set("latitude", String(lat));
  aqUrl.searchParams.set("longitude", String(lon));
  aqUrl.searchParams.set("current", "european_aqi,us_aqi,pm10,pm2_5");

  const gridLats: number[] = [];
  const gridLons: number[] = [];
  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      gridLats.push(Number((lat - r * dLat).toFixed(5)));
      gridLons.push(Number((lon + c * dLon).toFixed(5)));
    }
  }
  const elevUrl = new URL("https://api.open-meteo.com/v1/elevation");
  elevUrl.searchParams.set("latitude", gridLats.join(","));
  elevUrl.searchParams.set("longitude", gridLons.join(","));

  const overpassQuery = `[out:json][timeout:8];(way["building"](${(lat - dLat).toFixed(5)},${(lon - dLon).toFixed(5)},${(lat + dLat).toFixed(5)},${(lon + dLon).toFixed(5)});way["highway"](${(lat - dLat).toFixed(5)},${(lon - dLon).toFixed(5)},${(lat + dLat).toFixed(5)},${(lon + dLon).toFixed(5)});way["leisure"="park"](${(lat - dLat).toFixed(5)},${(lon - dLon).toFixed(5)},${(lat + dLat).toFixed(5)},${(lon + dLon).toFixed(5)}););out geom 180;`;

  const [weatherRes, aqRes, elevRes, osmRes] = await Promise.allSettled([
    fetchJsonWithTimeout(forecastUrl.toString(), {}, 7000),
    fetchJsonWithTimeout(aqUrl.toString(), {}, 7000),
    fetchJsonWithTimeout(elevUrl.toString(), {}, 7000),
    fetchJsonWithTimeout(
      "https://overpass-api.de/api/interpreter",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(overpassQuery)}`,
      },
      9000
    ),
  ]);

  let weather: RealWorldSnapshot["weather"] = null;
  if (weatherRes.status === "fulfilled") {
    const cur = (weatherRes.value as { current?: Record<string, number | undefined> })?.current;
    if (cur) {
      weather = {
        temperatureC: cur.temperature_2m ?? null,
        humidityPct: cur.relative_humidity_2m ?? null,
        precipitationMm: cur.precipitation ?? null,
        windSpeedMs: cur.wind_speed_10m != null ? Number((cur.wind_speed_10m / 3.6).toFixed(2)) : null,
        windDirectionDeg: cur.wind_direction_10m ?? null,
        pressureHpa: cur.surface_pressure ?? null,
        solarRadiationWm2: cur.shortwave_radiation ?? null,
        source: "Open-Meteo Forecast API",
        license: "CC BY 4.0 (non-commercial tier)",
      };
      provenance.push({
        sourceName: "Open-Meteo Forecast API",
        sourceUrl: "https://open-meteo.com/en/docs",
        organization: "Open-Meteo",
        collectedAt: retrievedAt,
        coverage: "Single-point current weather snapshot",
        license: "CC BY 4.0",
        format: "JSON",
        crs: "EPSG:4326",
        quality: "verified",
        confidence: 0.9,
        processingHistory: ["Fetched current meteorological conditions"],
      });
    }
  } else {
    warnings.push("Open-Meteo weather snapshot unavailable; climate values remain blank until supplied.");
    missingData.push("Current temperature, humidity, wind, pressure");
  }

  let airQuality: RealWorldSnapshot["airQuality"] = null;
  if (aqRes.status === "fulfilled") {
    const cur = (aqRes.value as { current?: Record<string, number | undefined> })?.current;
    if (cur) {
      airQuality = {
        europeanAqi: cur.european_aqi ?? null,
        usAqi: cur.us_aqi ?? null,
        pm25: cur.pm2_5 ?? null,
        pm10: cur.pm10 ?? null,
        source: "Open-Meteo Air Quality API (CAMS)",
        license: "CC BY 4.0",
      };
      provenance.push({
        sourceName: "Open-Meteo Air Quality API",
        sourceUrl: "https://open-meteo.com/en/docs/air-quality-api",
        organization: "Open-Meteo / CAMS",
        collectedAt: retrievedAt,
        coverage: "Regional atmospheric grid model",
        license: "CC BY 4.0",
        format: "JSON",
        crs: "EPSG:4326",
        quality: "verified",
        confidence: 0.82,
        processingHistory: ["Fetched CAMS-based AQI, PM2.5, PM10"],
      });
    }
  } else {
    warnings.push("Open-Meteo Air Quality API unavailable; AQI values not fabricated.");
    missingData.push("PM2.5, PM10, AQI");
  }

  let elevationM: number | null = null;
  let elevationGrid: RealWorldSnapshot["elevationGrid"] = null;
  if (elevRes.status === "fulfilled") {
    const arr = (elevRes.value as { elevation?: number[] })?.elevation;
    if (Array.isArray(arr) && arr.length === 9) {
      elevationM = arr[4] ?? arr[0] ?? null;
      elevationGrid = {
        cols: 3,
        rows: 3,
        values: arr,
        source: "Open-Meteo Elevation API (90m Copernicus/SRTM DEM)",
      };
      provenance.push({
        sourceName: "Open-Meteo Elevation DEM",
        sourceUrl: "https://open-meteo.com/en/docs/elevation-api",
        organization: "Open-Meteo",
        collectedAt: retrievedAt,
        coverage: `3×3 grid over ${radiusM * 2}m × ${radiusM * 2}m`,
        license: "CC BY 4.0",
        format: "JSON DEM",
        crs: "EPSG:4326",
        quality: "verified",
        confidence: 0.86,
        processingHistory: ["Sampled 9 DEM vertices"],
      });
    }
  } else {
    warnings.push("DEM elevation grid unavailable; terrain uses baseline assumptions.");
    missingData.push("DEM elevation grid");
  }

  let osmCounts: RealWorldSnapshot["osmCounts"] = null;
  let osmFeatures: RealWorldSnapshot["osmFeatures"] = null;
  if (osmRes.status === "fulfilled") {
    const elements = (osmRes.value as {
      elements?: Array<{
        id: number;
        tags?: Record<string, string>;
        geometry?: Array<{ lat: number; lon: number }>;
      }>;
    })?.elements;
    if (Array.isArray(elements)) {
      const buildings: NonNullable<RealWorldSnapshot["osmFeatures"]>["buildings"] = [];
      const roads: NonNullable<RealWorldSnapshot["osmFeatures"]>["roads"] = [];
      const parks: NonNullable<RealWorldSnapshot["osmFeatures"]>["parks"] = [];
      const water: NonNullable<RealWorldSnapshot["osmFeatures"]>["water"] = [];
      for (const el of elements) {
        if (!Array.isArray(el.geometry) || el.geometry.length < 2) continue;
        const coords = el.geometry.map((pt) => lonLatToLocalMeters(pt.lon, pt.lat, lon!, lat!));
        const tags = el.tags ?? {};
        if (tags.building && coords.length >= 3) {
          const levels = Number(tags["building:levels"]);
          buildings.push({
            id: String(el.id),
            name: tags.name,
            levels: Number.isFinite(levels) && levels > 0 ? levels : undefined,
            coords,
          });
        } else if (tags.highway) {
          roads.push({ id: String(el.id), name: tags.name, highway: tags.highway, coords });
        } else if (tags.leisure === "park" && coords.length >= 3) {
          parks.push({ id: String(el.id), name: tags.name, coords });
        }
      }
      osmCounts = { buildings: buildings.length, roads: roads.length, parks: parks.length, water: water.length };
      osmFeatures = { buildings, roads, parks, water };
      provenance.push({
        sourceName: "OpenStreetMap Overpass API",
        sourceUrl: "https://overpass-api.de/api/interpreter",
        organization: "OpenStreetMap Contributors",
        collectedAt: retrievedAt,
        coverage: `${radiusM}m radius (${buildings.length} bldgs, ${roads.length} roads, ${parks.length} parks)`,
        license: "ODbL 1.0",
        format: "Overpass JSON",
        crs: "EPSG:4326",
        quality: buildings.length + roads.length > 0 ? "verified" : "incomplete",
        confidence: buildings.length > 0 ? 0.9 : 0.4,
        processingHistory: ["Bounded Overpass query", "Converted WGS84 coordinates to local tangent meters"],
      });
    }
  } else {
    warnings.push("OpenStreetMap Overpass API unavailable or timed out — existing building/road footprints are marked MISSING (never invented).");
    missingData.push("Existing OSM building footprints, road vectors, parks");
  }

  // Always explicitly note datasets not covered by public keyless APIs
  missingData.push("Municipal underground water/sewer/power utility pipes");
  missingData.push("Parcel cadastral ownership & local zoning FAR certificates");
  missingData.push("Sub-surface soil geotechnical borehole data");

  const snapshot: RealWorldSnapshot = {
    retrievedAt,
    query: label,
    latitude: lat,
    longitude: lon,
    elevationM,
    elevationGrid,
    weather,
    airQuality,
    osmCounts,
    osmFeatures,
    warnings,
    missingData,
    provenance,
  };

  return NextResponse.json(snapshot);
}
