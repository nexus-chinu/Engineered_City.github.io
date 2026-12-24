export interface UrbanPrecedent {
  id: string;
  name: string;
  location: string;
  authorOrOrg: string;
  year: string;
  typology: string;
  climate: string;
  materials: string[];
  principles: string[];
  sourceUrl: string;
  licenseNote: string;
  humanScaleNotes: string;
  scores: {
    streetEnclosure: number;
    activeFrontage: number;
    shadeAndVentilation: number;
    universalAccess: number;
    publicRealmQuality: number;
  };
}

export const URBAN_PRECEDENTS: UrbanPrecedent[] = [
  {
    id: "prec-barcelona-superblocks",
    name: "Eixample Superblocks (Superilles)",
    location: "Barcelona, Spain",
    authorOrOrg: "Ildefons Cerdà (1859) / Ajuntament de Barcelona (2016+)",
    year: "1859 / 2016",
    typology: "Perimeter block mixed-use urban grid",
    climate: "Mediterranean (Csa)",
    materials: ["Chamfered limestone façades", "Permeable granite paving", "Deciduous plane trees"],
    principles: [
      "3×3 block traffic calming redirecting through-traffic to outer arterials",
      "Chamfered corners expanding sunlit civic plazas at intersections",
      "Continuous mid-rise 5–7 storey street wall maintaining human-scale enclosure",
    ],
    sourceUrl: "https://ajuntament.barcelona.cat/superilles/en",
    licenseNote: "Educational reference only — no copyrighted assets copied; no municipal endorsement implied.",
    humanScaleNotes: "Interior streets operate at 10 km/h shared space prioritizing children, seniors, and ground-floor retail.",
    scores: { streetEnclosure: 94, activeFrontage: 92, shadeAndVentilation: 86, universalAccess: 90, publicRealmQuality: 95 },
  },
  {
    id: "prec-singapore-biophilic",
    name: "Kampung Admiralty & Biophilic Vertical District",
    location: "Singapore",
    authorOrOrg: "WOHA / Urban Redevelopment Authority",
    year: "2017",
    typology: "Vertical integrated civic & transit-oriented mixed-use",
    climate: "Equatorial tropical rainforest (Af)",
    materials: ["Shaded precast concrete", "Timber soffits", "Sky-terrace native tropical flora"],
    principles: [
      "Landscape replacement ratio exceeding 100% via stacked sky terraces",
      "Deep overhangs and cross-ventilated breezeways eliminating unnecessary AC load",
      "Co-location of elder housing, healthcare clinic, hawker plaza, and MRT station",
    ],
    sourceUrl: "https://www.ura.gov.sg",
    licenseNote: "Educational precedent reference — verify site licensing separately.",
    humanScaleNotes: "Shaded ground-level public plaza stays usable through tropical rain and peak solar glare.",
    scores: { streetEnclosure: 82, activeFrontage: 90, shadeAndVentilation: 97, universalAccess: 96, publicRealmQuality: 92 },
  },
  {
    id: "prec-copenhagen-nordhavn",
    name: "Nordhavn 5-Minute Harbourfront",
    location: "Copenhagen, Denmark",
    authorOrOrg: "By & Havn / COBE",
    year: "2014–ongoing",
    typology: "Coastal brownfield redevelopment & cycle-first district",
    climate: "Temperate oceanic (Cfb)",
    materials: ["Recycled brick cladding", "Cross-laminated timber", "Timber harbour boardwalks"],
    principles: [
      "Every home within 400 m of metro/bus rapid transit and daily retail",
      "Elevated cycle superhighways separated from motor lanes and pedestrian quays",
      "Cloudburst stormwater plazas doubling as dry-weather recreation courts",
    ],
    sourceUrl: "https://www.nordhavnen.dk/en/",
    licenseNote: "Educational precedent reference only.",
    humanScaleNotes: "Warm brick bases, wind-buffered courtyards, and continuous public waterfront access.",
    scores: { streetEnclosure: 88, activeFrontage: 86, shadeAndVentilation: 80, universalAccess: 93, publicRealmQuality: 94 },
  },
  {
    id: "prec-chandigarh-sectors",
    name: "Chandigarh Sector Hierarchy (7Vs)",
    location: "Chandigarh, India",
    authorOrOrg: "Le Corbusier, Albert Mayer, Pierre Jeanneret, Jane Drew, Maxwell Fry",
    year: "1951–1966",
    typology: "Planned neighbourhood sector & hierarchical road network",
    climate: "Humid subtropical (Cwa)",
    materials: ["Exposed board-formed concrete", "Red brick", "Deep concrete brise-soleil"],
    principles: [
      "Seven-tier road classification (V1–V7) isolating fast arterials from neighbourhood life",
      "Continuous N–S Leisure Valley green corridor connecting sectors across the city",
      "Passive solar concrete screens (brise-soleil) moderating intense summer radiation",
    ],
    sourceUrl: "https://chandigarh.gov.in",
    licenseNote: "Educational urban-history reference only.",
    humanScaleNotes: "Critique note: wide V2/V3 arterials can reduce pedestrian permeability — pair modern infill with tighter crossings.",
    scores: { streetEnclosure: 72, activeFrontage: 68, shadeAndVentilation: 88, universalAccess: 74, publicRealmQuality: 84 },
  },
  {
    id: "prec-curitiba-trinary",
    name: "Curitiba Trinary Transit Axes",
    location: "Curitiba, Brazil",
    authorOrOrg: "IPPUC / Jaime Lerner team",
    year: "1974–ongoing",
    typology: "Linear BRT-led transit-oriented corridor",
    climate: "Subtropical highland (Cfb)",
    materials: ["Steel & glass tube stations", "Permeable parkways", "High-density corridor frames"],
    principles: [
      "High FAR concentrated strictly along dedicated Bus Rapid Transit (BRT) spines",
      "Low-lying floodplains preserved as detention parks instead of culverted concrete",
      "Integrated waste-for-transit/food civic collection incentive programs",
    ],
    sourceUrl: "https://www.ippuc.org.br",
    licenseNote: "Educational precedent reference only.",
    humanScaleNotes: "Level-boarding tube stations accelerate transit while keeping local parallel streets calm.",
    scores: { streetEnclosure: 80, activeFrontage: 84, shadeAndVentilation: 82, universalAccess: 89, publicRealmQuality: 87 },
  },
  {
    id: "prec-amsterdam-canal",
    name: "Amsterdam Mixed Canal & Bicycle Urbanism",
    location: "Amsterdam, Netherlands",
    authorOrOrg: "Municipality of Amsterdam (historic fabric)",
    year: "17th c. / 1970s cycle retrofit",
    typology: "Fine-grain canal mixed-use fabric",
    climate: "Temperate oceanic (Cfb)",
    materials: ["Kiln-fired brick", "Painted timber frames", "Klinker street pavers"],
    principles: [
      "Narrow parcel rhythm generating visual diversity and high active frontage density",
      "Continuous tree-lined canal edges balancing microclimate and stormwater capacity",
      "Systematic conversion of car parking to cycle racks and pocket seating",
    ],
    sourceUrl: "https://www.amsterdam.nl/en/",
    licenseNote: "Educational precedent reference only.",
    humanScaleNotes: "3–5 storey rhythm creates immediate visual clarity, passive surveillance, and daylight access.",
    scores: { streetEnclosure: 95, activeFrontage: 96, shadeAndVentilation: 79, universalAccess: 84, publicRealmQuality: 93 },
  },
  {
    id: "prec-tokyo-roji",
    name: "Tokyo Transit Nodes & Fine-Grain Roji Lanes",
    location: "Tokyo, Japan",
    authorOrOrg: "Tokyo Metropolitan Government / Private rail operators",
    year: "20th c.–ongoing",
    typology: "Ultra-connected rail-hub with low-speed residential lanes",
    climate: "Humid subtropical (Cfa)",
    materials: ["Porcelain tile", "Galvanized steel", "Timber screens", "Seismic concrete frames"],
    principles: [
      "Intense mixed-use layering directly over rail stations",
      "Shared low-speed residential lanes without raised curbs lowering vehicle speed naturally",
      "Pocket shrines, vending alcoves, and planter thresholds fostering daily micro-sociality",
    ],
    sourceUrl: "https://www.metro.tokyo.lg.jp/english/",
    licenseNote: "Educational precedent reference only.",
    humanScaleNotes: "Remarkable visual permeability and 24-hour natural street safety across diverse ages.",
    scores: { streetEnclosure: 91, activeFrontage: 95, shadeAndVentilation: 74, universalAccess: 85, publicRealmQuality: 89 },
  },
  {
    id: "prec-seoul-cheonggyecheon",
    name: "Cheonggyecheon Stream Restoration",
    location: "Seoul, South Korea",
    authorOrOrg: "Seoul Metropolitan Government",
    year: "2003–2005",
    typology: "Daylit urban river corridor replacing elevated highway",
    climate: "Humid continental (Dwa)",
    materials: ["Natural granite riprap", "Stepping-stone crossings", "Native riparian grasses"],
    principles: [
      "Demolished 5.8 km elevated expressway to restore urban floodway and cooling breeze",
      "Reduced adjacent corridor summer temperatures by documented ~3.6 °C vs arterial baseline",
      "Created uninterrupted grade-separated pedestrian promenade below street traffic",
    ],
    sourceUrl: "https://english.seoul.go.kr",
    licenseNote: "Educational precedent reference only.",
    humanScaleNotes: "Stepped stone seating draws continuous daytime and evening public life along water edges.",
    scores: { streetEnclosure: 84, activeFrontage: 78, shadeAndVentilation: 90, universalAccess: 82, publicRealmQuality: 96 },
  },
  {
    id: "prec-indore-waste",
    name: "Indore Segregated Circular Waste System",
    location: "Indore, India",
    authorOrOrg: "Indore Municipal Corporation (Swachh Survekshan benchmark)",
    year: "2016–ongoing",
    typology: "City-wide municipal waste logistics & processing architecture",
    climate: "Tropical wet & dry (Aw)",
    materials: ["Compartmentalized collection vehicles", "Enclosed MRF bays", "Bio-CNG digesters"],
    principles: [
      "Strict source segregation (wet organic, dry recyclable, domestic hazardous, sanitary, e-waste)",
      "Separate tracking of waste generation, door-to-door collection, MRF sorting, processing, and residual landfilling",
      "Decentralized composting paired with large-scale biomethanation feeding municipal bus fleets",
    ],
    sourceUrl: "https://www.imcindore.mp.gov.in",
    licenseNote: "Educational civic operations reference only — throughput varies by season and funding.",
    humanScaleNotes: "Eliminates open garbage points, odors, vector breeding, and unmanaged leachate plumes.",
    scores: { streetEnclosure: 70, activeFrontage: 68, shadeAndVentilation: 76, universalAccess: 82, publicRealmQuality: 88 },
  },
];
