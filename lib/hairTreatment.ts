// lib/hairTreatment.ts
// Clinical Data Store, Stage Classifications (Norwood/Ludwig), Daily Protocol & Shedding Tracker for Hair Restoration

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

export const STORAGE_KEY_HAIR_TREATMENT = "@genestac_hair_treatment_v5";

// ─────────────────────────────────────────────────────────────────────────────
// DATA TYPES & INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

export type PatientHairPlanStatus =
  | "pending"
  | "approved"
  | "completed"
  | "rejected";

export interface HairProtocolMeta {
  type: string;
  category: string;
  downtime: string;
  indication: string;
  primaryFocus: string;
  themeColor: string;
  bgTint: string;
  badgeColor: string;
  defaultNote: string;
}

export interface HairGrowthPhase {
  month: number;
  phase: string;
  headline: string;
  expectedSymptoms: string[];
  careInstructions: string[];
}

export interface HairChecklistItem {
  id: string;
  type: "do" | "dont";
  title: string;
  desc: string;
  category: string;
  completed: boolean;
}

export interface ClinicalHairProtocolRecord {
  id: string;
  meta: HairProtocolMeta;
  dailyProtocol: DailyProtocolItem[];
  growthTimeline: HairGrowthPhase[];
  checklists: HairChecklistItem[];
}

export interface PatientHairPlan {
  id?: string;
  user_id: string;
  appointment_id?: string | null;
  program_name: string;
  status: PatientHairPlanStatus;
  assigned_protocol?: string | null;
  norwood_ludwig_stage?: string | null;
  hair_loss_pattern?: string | null;
  doctor_notes?: string | null;
  doctor_name?: string | null;
  approved_by_doctor_id?: string | null;
  approved_at?: string | null;
  treatment_start_date?: string | null;
  current_day: number;
  daily_protocol: DailyProtocolItem[];
  checklists: HairChecklistItem[];
  expiry?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type HairPhotoAngle = "crown" | "hairline" | "temples";

export interface HairProgressionPhoto {
  id: string;
  angle: HairPhotoAngle;
  photoUri: string;
  dayNumber: number; // e.g. 1, 30, 60, 90, 180
  date: string; // ISO
  caption?: string;
  ghostOverlayUsed?: boolean;
  notes?: string;
}

export type HairLossPattern = "norwood" | "ludwig";

export type NorwoodStage =
  | "Stage I"
  | "Stage II"
  | "Stage IIa"
  | "Stage III"
  | "Stage III-Vertex"
  | "Stage IV"
  | "Stage V"
  | "Stage VI"
  | "Stage VII";

export type LudwigStage =
  | "Grade I-1"
  | "Grade I-2"
  | "Grade I-3"
  | "Grade II-1"
  | "Grade II-2"
  | "Grade III"
  | "Advanced Diffuse";

export type StabilizationStatus =
  | "Active Regrowth"
  | "Stabilized (No Progression)"
  | "Early Stabilization"
  | "Temporary Shedding Phase"
  | "Active Thinning / Needs Protocol Adjustment";

export interface HairStageAssessment {
  id: string;
  pattern: HairLossPattern;
  selectedStage: NorwoodStage | LudwigStage;
  recordedDate: string; // ISO
  stabilizationStatus: StabilizationStatus;
  dhtRisk: "Low" | "Moderate" | "High" | "Very High" | "Severe";
  stabilizationConfidence: number; // 0 - 100%
  recommendedTherapies: string[];
  notes?: string;
}

export type DailyProtocolKey =
  | "topical_serum"
  | "scalp_massage"
  | "laser_cap"
  | "oral_medication";

export interface DailyProtocolItem {
  id: string;
  key: DailyProtocolKey;
  title: string;
  subtitle: string;
  badge: string;
  icon: string;
  completed: boolean;
  dosage: string;
  time?: string;
  durationMinutes?: number;
  instructions: string;
}

export type HairSheddingLevel = "low" | "normal" | "heavy";

export interface SheddingLog {
  id: string;
  date: string; // ISO
  weekNumber: number;
  sheddingLevel: HairSheddingLevel;
  estimatedHairsLost: string; // e.g. "< 50 hairs", "50–100 hairs", "> 100 hairs"
  densityRating: number; // 1 to 5
  scalpSymptoms: string[]; // e.g. ["Healthy", "Itchiness", "Dandruff/Flaking", "Redness", "Trichodynia"]
  minoxidilPhaseNotice?: boolean;
  notes?: string;
}

export interface HairTreatmentProfile {
  photos: HairProgressionPhoto[];
  currentStageAssessment: HairStageAssessment;
  stageHistory: HairStageAssessment[];
  dailyProtocol: {
    todayItems: DailyProtocolItem[];
    streak: number;
    lastCompletedDate: string;
    laserCapDurationSeconds: number; // default 600 (10 mins)
  };
  sheddingLogs: SheddingLog[];
  treatmentStartDate: string; // ISO
  lastUpdatedDate: string; // ISO
}

// ─────────────────────────────────────────────────────────────────────────────
// CLINICAL METADATA: NORWOOD (MALE) & LUDWIG (FEMALE) STAGES
// ─────────────────────────────────────────────────────────────────────────────

export interface StageClinicalMeta {
  stage: NorwoodStage | LudwigStage;
  pattern: HairLossPattern;
  title: string;
  shortLabel: string;
  severity: "Minimal" | "Mild" | "Moderate" | "Advanced" | "Severe";
  hairlineDescription: string;
  crownDescription: string;
  dhtSensitivity: "Low" | "Moderate" | "High" | "Very High";
  stabilizationGoal: string;
  treatments: string[];
  surgicalCandidacy: "Not Indicated" | "Premature" | "Good Candidate" | "Ideal Candidate" | "Limited Donor";
}

export const NORWOOD_STAGES_META: Record<NorwoodStage, StageClinicalMeta> = {
  "Stage I": {
    stage: "Stage I",
    pattern: "norwood",
    title: "Norwood Stage I — Juvenile / Pre-Loss",
    shortLabel: "Stage I",
    severity: "Minimal",
    hairlineDescription: "No significant hairline recession or thinning. Natural adolescent/juvenile hairline.",
    crownDescription: "Vertex is completely dense with full terminal follicles.",
    dhtSensitivity: "Low",
    stabilizationGoal: "Maintain density, scalp barrier optimization, and preventative baseline tracking.",
    treatments: ["Gentle ketoconazole shampoo", "Scalp micro-circulation massage", "Biotin & nutritional support"],
    surgicalCandidacy: "Not Indicated",
  },
  "Stage II": {
    stage: "Stage II",
    pattern: "norwood",
    title: "Norwood Stage II — Mild Temporal Recession",
    shortLabel: "Stage II",
    severity: "Mild",
    hairlineDescription: "Mild symmetrical recession at frontotemporal angles. Mature adult hairline transitioning.",
    crownDescription: "Crown remains dense with no visible scalp exposure.",
    dhtSensitivity: "Moderate",
    stabilizationGoal: "Arrest further bitemporal recession and strengthen early miniaturizing follicles.",
    treatments: ["Topical Minoxidil 5% twice daily", "Low-Level Laser Therapy (LLLT 650nm)", "Oral Saw Palmetto / early DHT management", "Dermarolling 0.5mm"],
    surgicalCandidacy: "Premature",
  },
  "Stage IIa": {
    stage: "Stage IIa",
    pattern: "norwood",
    title: "Norwood Stage IIa — Anterior Hairline Recession",
    shortLabel: "Stage IIa",
    severity: "Mild",
    hairlineDescription: "Hairline recedes uniformly across the entire forehead, maintaining an anterior border.",
    crownDescription: "No thinning at the crown.",
    dhtSensitivity: "Moderate",
    stabilizationGoal: "Halt frontal boundary backward drift.",
    treatments: ["Topical Minoxidil 5%", "Oral Finasteride 1mg (physician evaluated)", "Scalp massage with peptides"],
    surgicalCandidacy: "Premature",
  },
  "Stage III": {
    stage: "Stage III",
    pattern: "norwood",
    title: "Norwood Stage III — Clinically Significant Recession",
    shortLabel: "Stage III",
    severity: "Moderate",
    hairlineDescription: "Deep symmetrical recession at temples forming characteristic 'M', 'U', or 'V' shape.",
    crownDescription: "Vertex remains preserved or shows very minimal initial wisps.",
    dhtSensitivity: "High",
    stabilizationGoal: "Anchor hairline, thicken miniaturized follicular units, and reverse early loss.",
    treatments: ["Oral Finasteride 1mg daily (DHT blocker)", "Topical Minoxidil 5%", "Red Light Laser Cap 10 mins daily", "PRP / PRF Scalp Injections"],
    surgicalCandidacy: "Good Candidate",
  },
  "Stage III-Vertex": {
    stage: "Stage III-Vertex",
    pattern: "norwood",
    title: "Norwood Stage III-Vertex — Hairline + Crown Thinning",
    shortLabel: "Stage III-V",
    severity: "Moderate",
    hairlineDescription: "Moderate recession at frontal temples with visible notch.",
    crownDescription: "Clear focal thinning circle appearing at the crown / vertex.",
    dhtSensitivity: "High",
    stabilizationGoal: "Close crown diameter and prevent frontal & crown junctions from merging.",
    treatments: ["Oral Finasteride 1mg + Topical Minoxidil 5%", "Red Light Laser Cap (LLLT)", "Microneedling 1.0mm weekly", "Exosome / PRP therapy"],
    surgicalCandidacy: "Good Candidate",
  },
  "Stage IV": {
    stage: "Stage IV",
    pattern: "norwood",
    title: "Norwood Stage IV — Deep Recession & Thinning Vertex",
    shortLabel: "Stage IV",
    severity: "Advanced",
    hairlineDescription: "Deep temporal recession with widening frontal island.",
    crownDescription: "Significant crown loss separated from frontal loss by a bridge of hair.",
    dhtSensitivity: "High",
    stabilizationGoal: "Reinforce the mid-scalp bridge and rebuild vertex density.",
    treatments: ["Oral Finasteride 1mg or Dutasteride 0.5mg", "High-potency Minoxidil + Tretinoin topical", "Daily Red Light Cap", "FUE Hair Transplant consideration"],
    surgicalCandidacy: "Ideal Candidate",
  },
  "Stage V": {
    stage: "Stage V",
    pattern: "norwood",
    title: "Norwood Stage V — Narrowing Scalp Bridge",
    shortLabel: "Stage V",
    severity: "Advanced",
    hairlineDescription: "Frontal recession merges toward vertex as the intervening band of hair thins.",
    crownDescription: "Enlarged crown bald zone with sparse follicle coverage.",
    dhtSensitivity: "Very High",
    stabilizationGoal: "Preserve lateral fringe and donor zone, densify thinning mid-scalp.",
    treatments: ["Triple protocol: Oral Finasteride + Dual topical + LLLT", "Doctor trichology review", "FUE Hair Restoration (2500–3500 grafts)"],
    surgicalCandidacy: "Ideal Candidate",
  },
  "Stage VI": {
    stage: "Stage VI",
    pattern: "norwood",
    title: "Norwood Stage VI — Confluent Frontal & Crown Loss",
    shortLabel: "Stage VI",
    severity: "Severe",
    hairlineDescription: "The hair bridge across the crown is lost. Frontal and crown baldness merge.",
    crownDescription: "Scalp bare across top; hair remains only on sides and back (horseshoe).",
    dhtSensitivity: "Very High",
    stabilizationGoal: "Prevent further descent of lateral borders and preserve safe donor area.",
    treatments: ["Systemic DHT inhibition (Finasteride/Dutasteride)", "Extensive FUE multi-session planning", "Scalp Micropigmentation (SMP)"],
    surgicalCandidacy: "Good Candidate",
  },
  "Stage VII": {
    stage: "Stage VII",
    pattern: "norwood",
    title: "Norwood Stage VII — Severe Horseshoe Pattern",
    shortLabel: "Stage VII",
    severity: "Severe",
    hairlineDescription: "Only a narrow band of hair survives around the back and sides.",
    crownDescription: "Scalp completely bare from frontal hairline through entire vertex.",
    dhtSensitivity: "Very High",
    stabilizationGoal: "Protect remaining donor follicles and maintain scalp dermal health.",
    treatments: ["Dermal scalp care & UV photoprotection", "Scalp Micropigmentation (SMP)", "Selective Body/Beard FUE transplant if donor permits"],
    surgicalCandidacy: "Limited Donor",
  },
};

export const LUDWIG_STAGES_META: Record<LudwigStage, StageClinicalMeta> = {
  "Grade I-1": {
    stage: "Grade I-1",
    pattern: "ludwig",
    title: "Ludwig Grade I-1 — Minimal Part Widening",
    shortLabel: "I-1",
    severity: "Minimal",
    hairlineDescription: "Frontal hairline is fully preserved with no recession.",
    crownDescription: "Subtle thinning along the central parting line.",
    dhtSensitivity: "Low",
    stabilizationGoal: "Stimulate micro-vascular supply and halt early miniaturization.",
    treatments: ["Topical Minoxidil 2% or 5% foam", "Ferritin, Vitamin D & Thyroid optimization", "Low-Level Light Therapy (LLLT)"],
    surgicalCandidacy: "Not Indicated",
  },
  "Grade I-2": {
    stage: "Grade I-2",
    pattern: "ludwig",
    title: "Ludwig Grade I-2 — Noticeable Mid-Part Widening",
    shortLabel: "I-2",
    severity: "Mild",
    hairlineDescription: "Frontal fringe intact, 1–2 cm front border preserved.",
    crownDescription: "Central part visibly widened when parted down the middle.",
    dhtSensitivity: "Moderate",
    stabilizationGoal: "Anchor follicle telogen-to-anagen transition.",
    treatments: ["Topical Minoxidil 5% daily", "Biotin + Zinc complex", "Laser Cap 10 mins 3x/week", "Scalp microneedling"],
    surgicalCandidacy: "Premature",
  },
  "Grade I-3": {
    stage: "Grade I-3",
    pattern: "ludwig",
    title: "Ludwig Grade I-3 — Moderate Diffuse Thinning",
    shortLabel: "I-3",
    severity: "Mild",
    hairlineDescription: "Front hairline preserved but density behind it is compromised.",
    crownDescription: "Scalp skin easily visible through the hair under bright overhead light.",
    dhtSensitivity: "Moderate",
    stabilizationGoal: "Reverse follicular shaft diameter reduction.",
    treatments: ["Topical Minoxidil 5%", "PRP / PRF therapy", "Oral Spironolactone (clinical consult)", "Red Light Laser Cap"],
    surgicalCandidacy: "Premature",
  },
  "Grade II-1": {
    stage: "Grade II-1",
    pattern: "ludwig",
    title: "Ludwig Grade II-1 — Pronounced Crown Thinning",
    shortLabel: "II-1",
    severity: "Moderate",
    hairlineDescription: "Frontal fringe remains intact but thinning reaches hairline margin.",
    crownDescription: "Noticeable reduction in hair volume and diameter across the entire mid-scalp.",
    dhtSensitivity: "High",
    stabilizationGoal: "Prevent follicular dropout and rebuild hair shaft density.",
    treatments: ["Oral Minoxidil (low-dose) or Topical 5%", "Anti-androgen therapy (Spironolactone/Finasteride under MD care)", "PRP with laser cap"],
    surgicalCandidacy: "Good Candidate",
  },
  "Grade II-2": {
    stage: "Grade II-2",
    pattern: "ludwig",
    title: "Ludwig Grade II-2 — Severe Part Line Expansion",
    shortLabel: "II-2",
    severity: "Moderate",
    hairlineDescription: "Front fringe thinning, central oval expanding outwards.",
    crownDescription: "Marked hair density deficit; scalp reflection visible in ambient room light.",
    dhtSensitivity: "High",
    stabilizationGoal: "Stabilize diffuse follicular loss and restore coverage.",
    treatments: ["Comprehensive systemic + topical multi-target protocol", "Doctor trichologist review", "LLLT 650nm sessions daily"],
    surgicalCandidacy: "Good Candidate",
  },
  "Grade III": {
    stage: "Grade III",
    pattern: "ludwig",
    title: "Ludwig Grade III — Extensive Top-of-Head Denudation",
    shortLabel: "Grade III",
    severity: "Advanced",
    hairlineDescription: "Very narrow wispy frontal hairline remains.",
    crownDescription: "Severe diffuse hair loss with substantial scalp show across the entire crown.",
    dhtSensitivity: "Very High",
    stabilizationGoal: "Maximize salvageable follicles and support scalp thickness.",
    treatments: ["Combined medical therapy + LLLT", "PRP/Stem cell factor therapy", "Female hair transplant / SMP"],
    surgicalCandidacy: "Good Candidate",
  },
  "Advanced Diffuse": {
    stage: "Advanced Diffuse",
    pattern: "ludwig",
    title: "Ludwig Advanced Diffuse — Generalized Thinning",
    shortLabel: "Diffuse",
    severity: "Severe",
    hairlineDescription: "Diffuse thinning across frontal and temporal zones.",
    crownDescription: "Global density loss involving crown, vertex, and lateral zones.",
    dhtSensitivity: "Very High",
    stabilizationGoal: "Systemic endocrine evaluation, scalp barrier resuscitation.",
    treatments: ["Endocrine & autoimmune hair panel", "Medical trichology protocol", "High-frequency red light therapy"],
    surgicalCandidacy: "Limited Donor",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// DEFAULT PROFILE WITH REALISTIC CLINICAL SAMPLES
// ─────────────────────────────────────────────────────────────────────────────

// Daily Regrowth Routine Items are dynamically loaded from database (clinical_hair_protocols.daily_protocol)
export const DEFAULT_DAILY_PROTOCOL_ITEMS: DailyProtocolItem[] = [];

// Built-in verified local clinical transformation assets (Exact same individual)
export const LOCAL_HAIR_ASSETS: Record<string, any> = {
  photo_hairline_d1: require("@/assets/images/hair/hairline_day1.jpg"),
  photo_hairline_d90: require("@/assets/images/hair/hairline_day90.jpg"),
  photo_crown_d1: require("@/assets/images/hair/crown_day1.jpg"),
  photo_crown_d90: require("@/assets/images/hair/crown_day90.jpg"),
  photo_temples_d1: require("@/assets/images/hair/temples_day1.jpg"),
  photo_temples_d90: require("@/assets/images/hair/temples_day90.jpg"),
};

export function resolveHairPhotoSource(
  photo: HairProgressionPhoto | null | undefined
): any {
  if (!photo) return undefined;
  if (LOCAL_HAIR_ASSETS[photo.id]) {
    return LOCAL_HAIR_ASSETS[photo.id];
  }
  if (typeof photo.photoUri === "number") {
    return photo.photoUri;
  }
  if (typeof photo.photoUri === "string") {
    if (LOCAL_HAIR_ASSETS[photo.photoUri]) {
      return LOCAL_HAIR_ASSETS[photo.photoUri];
    }
    return { uri: photo.photoUri };
  }
  return photo.photoUri;
}

// Empty defaults for photos and shedding logs (populated dynamically by user / DB)
export const SAMPLE_HAIR_PHOTOS: HairProgressionPhoto[] = [];

export const SAMPLE_SHEDDING_LOGS: SheddingLog[] = [];

export const DEFAULT_HAIR_PROFILE: HairTreatmentProfile = {
  photos: [],
  currentStageAssessment: {
    id: "stage_init_1",
    pattern: "norwood",
    selectedStage: "Stage I",
    recordedDate: new Date().toISOString(),
    stabilizationStatus: "Early Stabilization",
    dhtRisk: "Low",
    stabilizationConfidence: 0,
    recommendedTherapies: [],
    notes: "",
  },
  stageHistory: [],
  dailyProtocol: {
    todayItems: [],
    streak: 0,
    lastCompletedDate: new Date().toISOString().split("T")[0],
    laserCapDurationSeconds: 600,
  },
  sheddingLogs: [],
  treatmentStartDate: new Date().toISOString(),
  lastUpdatedDate: new Date().toISOString(),
};

// ─────────────────────────────────────────────────────────────────────────────
// STORAGE & PROFILE MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────

export async function loadHairProfile(): Promise<HairTreatmentProfile> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_HAIR_TREATMENT);
    if (!raw) {
      // Save empty default for first run
      await AsyncStorage.setItem(
        STORAGE_KEY_HAIR_TREATMENT,
        JSON.stringify(DEFAULT_HAIR_PROFILE)
      );
      return DEFAULT_HAIR_PROFILE;
    }
    const parsed = JSON.parse(raw) as HairTreatmentProfile;

    // Check if new day to reset today's protocol completion (preserving streak)
    const todayStr = new Date().toISOString().split("T")[0];
    if (parsed.dailyProtocol?.lastCompletedDate !== todayStr) {
      parsed.dailyProtocol.todayItems = (parsed.dailyProtocol.todayItems || []).map(
        (item) => ({ ...item, completed: false, time: undefined })
      );
      parsed.dailyProtocol.lastCompletedDate = todayStr;
    }

    if (!parsed.photos) {
      parsed.photos = [];
    } else {
      // Strip out any legacy hardcoded sample photos
      parsed.photos = parsed.photos.filter(
        (p) => !p.id.startsWith("photo_") || !LOCAL_HAIR_ASSETS[p.id]
      );
    }

    if (!parsed.sheddingLogs) {
      parsed.sheddingLogs = [];
    } else {
      // Strip out any legacy sample shedding logs
      parsed.sheddingLogs = parsed.sheddingLogs.filter((s) => !s.id.startsWith("shed_w"));
    }

    if (!parsed.stageHistory) {
      parsed.stageHistory = [];
    } else {
      parsed.stageHistory = parsed.stageHistory.filter((h) => !h.id.startsWith("stage_hist_"));
    }

    return parsed;
  } catch (err) {
    console.error("Error loading hair profile:", err);
    return DEFAULT_HAIR_PROFILE;
  }
}

export async function saveHairProfile(
  profile: HairTreatmentProfile
): Promise<void> {
  try {
    const dataToSave = {
      ...profile,
      lastUpdatedDate: new Date().toISOString(),
    };
    await AsyncStorage.setItem(
      STORAGE_KEY_HAIR_TREATMENT,
      JSON.stringify(dataToSave)
    );
  } catch (err) {
    console.error("Error saving hair profile:", err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CLINICAL HELPER FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

export function getPhotosByAngle(
  photos: HairProgressionPhoto[],
  angle: HairPhotoAngle
): HairProgressionPhoto[] {
  return photos
    .filter((p) => p.angle === angle)
    .sort((a, b) => a.dayNumber - b.dayNumber);
}

export function getComparisonPhotos(
  photos: HairProgressionPhoto[],
  angle: HairPhotoAngle,
  dayA: number = 1,
  dayB: number = 90
): { before: HairProgressionPhoto | null; after: HairProgressionPhoto | null } {
  const anglePhotos = getPhotosByAngle(photos, angle);
  if (anglePhotos.length === 0) {
    return { before: null, after: null };
  }

  // Exact matches or closest available
  let before = anglePhotos.find((p) => p.dayNumber === dayA);
  let after = anglePhotos.find((p) => p.dayNumber === dayB);

  if (!before && anglePhotos.length > 0) {
    before = anglePhotos[0];
  }
  if (!after && anglePhotos.length > 1) {
    after = anglePhotos[anglePhotos.length - 1];
  } else if (!after && before) {
    after = before;
  }

  return { before: before || null, after: after || null };
}

export function getStageMetadata(
  pattern: HairLossPattern,
  stage: NorwoodStage | LudwigStage
): StageClinicalMeta {
  if (pattern === "norwood") {
    return (
      NORWOOD_STAGES_META[stage as NorwoodStage] ||
      NORWOOD_STAGES_META["Stage III"]
    );
  } else {
    return (
      LUDWIG_STAGES_META[stage as LudwigStage] ||
      LUDWIG_STAGES_META["Grade I-2"]
    );
  }
}

export function calculateTreatmentDays(startDateStr?: string | null): number {
  if (!startDateStr) return 1;
  try {
    const start = new Date(startDateStr).getTime();
    const now = Date.now();
    const diff = Math.max(0, Math.floor((now - start) / (1000 * 60 * 60 * 24)));
    return diff + 1;
  } catch {
    return 1;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CLINICAL HAIR PROTOCOL ACCESSORS & SUPABASE DATABASE SYNC
// ─────────────────────────────────────────────────────────────────────────────

export const STORAGE_KEY_CLINICAL_HAIR_PROTOCOLS = "@genestac_clinical_hair_protocols_v1";

export const DEFAULT_HAIR_PROTOCOL_IDS: Record<string, string> = {
  "Medical Hair Restoration": "69e4069f-46d6-4bb6-ac39-f5e8ecf00015",
  "Hair PRP & PRF Biotherapy": "bbc32690-d60c-4027-bb86-61043b6f30f3",
  "Transplant Consultation (FUE)": "1fd258b3-d9a0-4827-b6ed-30b6551a8e26",
  "Red Light Laser Cap (LLLT)": "79e221ec-a9e6-4341-b115-56eae722486e",
  "AI Scalp Analysis": "84fc9b20-ab0e-4515-84c4-43444f3972ea",
  "Nutrition and Hormonal Evaluation": "4b6d8434-fadd-490b-9856-01d1a4de42e4",
};

let cachedHairProtocolsDb: Record<string, ClinicalHairProtocolRecord> | null = null;

// Background hydration from local storage on module import
AsyncStorage.getItem(STORAGE_KEY_CLINICAL_HAIR_PROTOCOLS)
  .then((raw) => {
    if (raw && !cachedHairProtocolsDb) {
      try {
        cachedHairProtocolsDb = JSON.parse(raw);
      } catch (_) {}
    }
  })
  .catch(() => {});

export async function fetchClinicalHairProtocolsFromDb(): Promise<
  Record<string, ClinicalHairProtocolRecord>
> {
  try {
    const { data, error } = await supabase
      .from("clinical_hair_protocols")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (error) {
      console.warn("fetchClinicalHairProtocolsFromDb error, fallback to cache:", error.message);
      if (!cachedHairProtocolsDb) {
        const raw = await AsyncStorage.getItem(STORAGE_KEY_CLINICAL_HAIR_PROTOCOLS);
        if (raw) cachedHairProtocolsDb = JSON.parse(raw);
      }
      return cachedHairProtocolsDb || {};
    }

    if (data && data.length > 0) {
      const result: Record<string, ClinicalHairProtocolRecord> = {};
      data.forEach((row: any) => {
        const dailyProtocol: DailyProtocolItem[] = Array.isArray(row.daily_protocol)
          ? row.daily_protocol
          : typeof row.daily_protocol === "string"
          ? JSON.parse(row.daily_protocol)
          : [];

        const growthTimeline: HairGrowthPhase[] = Array.isArray(row.growth_timeline)
          ? row.growth_timeline
          : typeof row.growth_timeline === "string"
          ? JSON.parse(row.growth_timeline)
          : [];

        const checklists: HairChecklistItem[] = Array.isArray(row.checklists)
          ? row.checklists
          : typeof row.checklists === "string"
          ? JSON.parse(row.checklists)
          : [];

        result[row.protocol_name] = {
          id: row.id,
          meta: {
            type: row.protocol_name,
            category: row.category || "",
            downtime: row.downtime || "",
            indication: row.indication || "",
            primaryFocus: row.primary_focus || "",
            themeColor: row.theme_color || "#0284C7",
            bgTint: row.bg_tint || "#E0F2FE",
            badgeColor: row.badge_color || "#0284C7",
            defaultNote: row.default_note || "",
          },
          dailyProtocol,
          growthTimeline,
          checklists,
        };
      });

      cachedHairProtocolsDb = result;
      await AsyncStorage.setItem(
        STORAGE_KEY_CLINICAL_HAIR_PROTOCOLS,
        JSON.stringify(result)
      );
      return result;
    }

    if (!cachedHairProtocolsDb) {
      const raw = await AsyncStorage.getItem(STORAGE_KEY_CLINICAL_HAIR_PROTOCOLS);
      if (raw) cachedHairProtocolsDb = JSON.parse(raw);
    }
    return cachedHairProtocolsDb || {};
  } catch (err) {
    console.warn("fetchClinicalHairProtocolsFromDb exception:", err);
    if (!cachedHairProtocolsDb) {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY_CLINICAL_HAIR_PROTOCOLS);
        if (raw) cachedHairProtocolsDb = JSON.parse(raw);
      } catch (_) {}
    }
    return cachedHairProtocolsDb || {};
  }
}

export function getAllClinicalHairProtocols(): ClinicalHairProtocolRecord[] {
  if (cachedHairProtocolsDb && Object.values(cachedHairProtocolsDb).length > 0) {
    return Object.values(cachedHairProtocolsDb);
  }
  return [];
}

export async function fetchClinicalHairTreatmentPlansFromDb(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("clinical_hair_protocols")
      .select("protocol_name")
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((r: { protocol_name: string }) => r.protocol_name);
    }
  } catch (err) {
    console.warn("fetchClinicalHairTreatmentPlansFromDb error:", err);
  }

  const cached = getAllClinicalHairProtocols();
  return cached.map((p) => p.meta.type);
}

export function getClinicalHairProtocolId(protocolNameOrType?: string): string {
  if (!protocolNameOrType) return DEFAULT_HAIR_PROTOCOL_IDS["Medical Hair Restoration"];
  if (cachedHairProtocolsDb?.[protocolNameOrType]?.id) {
    return cachedHairProtocolsDb[protocolNameOrType].id;
  }
  if (protocolNameOrType in DEFAULT_HAIR_PROTOCOL_IDS) {
    return DEFAULT_HAIR_PROTOCOL_IDS[protocolNameOrType];
  }
  const match = Object.entries(cachedHairProtocolsDb || {}).find(([name]) =>
    name.toLowerCase() === protocolNameOrType.toLowerCase()
  );
  if (match) return match[1].id;
  return DEFAULT_HAIR_PROTOCOL_IDS["Medical Hair Restoration"];
}

export function getHairProtocolByClinicalId(
  protocolId?: string
): ClinicalHairProtocolRecord | undefined {
  if (!protocolId) return undefined;
  if (cachedHairProtocolsDb) {
    const found = Object.values(cachedHairProtocolsDb).find((rec) => rec.id === protocolId);
    if (found) return found;
  }
  const matchEntry = Object.entries(DEFAULT_HAIR_PROTOCOL_IDS).find(([, id]) => id === protocolId);
  if (matchEntry) {
    const protoName = matchEntry[0];
    return cachedHairProtocolsDb?.[protoName];
  }
  return undefined;
}

export function getRecommendedHairProtocol(programName?: string): string {
  if (!programName) return "Medical Hair Restoration";
  const clean = programName.toLowerCase().trim();
  const allNames = Object.keys(cachedHairProtocolsDb || DEFAULT_HAIR_PROTOCOL_IDS);
  const matched = allNames.find(
    (name) =>
      name.toLowerCase() === clean ||
      clean.includes(name.toLowerCase()) ||
      name.toLowerCase().includes(clean)
  );
  if (matched) return matched;
  return "Medical Hair Restoration";
}

const DEFAULT_FALLBACK_HAIR_META: HairProtocolMeta = {
  type: "Medical Hair Restoration",
  category: "Clinical Protocol",
  downtime: "Consult Physician",
  indication: "Clinical protocol details loading from medical database",
  primaryFocus: "Follicular density & regrowth",
  themeColor: "#0284C7",
  bgTint: "#E0F2FE",
  badgeColor: "#0284C7",
  defaultNote: "Follow trichologist instructions.",
};

export function getHairProtocolMeta(protocolName?: string): HairProtocolMeta {
  if (protocolName && cachedHairProtocolsDb?.[protocolName]?.meta) {
    return cachedHairProtocolsDb[protocolName].meta;
  }
  if (cachedHairProtocolsDb) {
    const first = Object.values(cachedHairProtocolsDb)[0];
    if (first?.meta) return first.meta;
  }
  return {
    ...DEFAULT_FALLBACK_HAIR_META,
    type: protocolName || DEFAULT_FALLBACK_HAIR_META.type,
  };
}

export function getDailyProtocolForHairType(protocolName?: string): DailyProtocolItem[] {
  if (protocolName && cachedHairProtocolsDb?.[protocolName]?.dailyProtocol?.length) {
    return cachedHairProtocolsDb[protocolName].dailyProtocol;
  }
  if (cachedHairProtocolsDb) {
    const first = Object.values(cachedHairProtocolsDb)[0];
    if (first?.dailyProtocol?.length) return first.dailyProtocol;
  }
  return [];
}

export function getGrowthTimelineForHair(protocolName?: string): HairGrowthPhase[] {
  if (protocolName && cachedHairProtocolsDb?.[protocolName]?.growthTimeline?.length) {
    return cachedHairProtocolsDb[protocolName].growthTimeline;
  }
  if (cachedHairProtocolsDb) {
    const first = Object.values(cachedHairProtocolsDb)[0];
    if (first?.growthTimeline?.length) return first.growthTimeline;
  }
  return [];
}

export function getChecklistForHair(protocolName?: string): HairChecklistItem[] {
  if (protocolName && cachedHairProtocolsDb?.[protocolName]?.checklists?.length) {
    return cachedHairProtocolsDb[protocolName].checklists;
  }
  if (cachedHairProtocolsDb) {
    const first = Object.values(cachedHairProtocolsDb)[0];
    if (first?.checklists?.length) return first.checklists;
  }
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// PATIENT HAIR PLAN OPERATIONS (STRICTLY SUPABASE DB-DRIVEN, NO LOCAL CACHE RESURRECTION)
// ─────────────────────────────────────────────────────────────────────────────

export async function clearPatientHairPlanLocalStorage(userId?: string): Promise<void> {
  try {
    const keys = [
      "@patient_hair_plan_local-demo-user",
      "@patient_hair_plan_history_local-demo-user",
    ];
    if (userId) {
      keys.push(`@patient_hair_plan_${userId}`);
      keys.push(`@patient_hair_plan_history_${userId}`);
    }
    await AsyncStorage.multiRemove(keys);
  } catch (_) {}
}

export async function fetchActivePatientHairPlan(userId: string): Promise<PatientHairPlan | null> {
  if (!userId) return null;
  clearPatientHairPlanLocalStorage(userId);

  try {
    const { data, error } = await supabase
      .from("patient_hair_plan")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["pending", "approved", "rejected"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn("fetchActivePatientHairPlan error from DB:", error.message);
      return null;
    }

    if (data) {
      let assignedProtocol = data.assigned_protocol;
      if (!assignedProtocol && data.id) {
        const matched = getHairProtocolByClinicalId(data.id);
        if (matched) assignedProtocol = matched.meta.type;
      }

      const parsedData: PatientHairPlan = {
        ...data,
        id: data.id || (assignedProtocol ? getClinicalHairProtocolId(assignedProtocol) : undefined),
        assigned_protocol: assignedProtocol,
        daily_protocol: Array.isArray(data.daily_protocol)
          ? data.daily_protocol
          : typeof data.daily_protocol === "string"
          ? JSON.parse(data.daily_protocol)
          : [],
        checklists: Array.isArray(data.checklists)
          ? data.checklists
          : typeof data.checklists === "string"
          ? JSON.parse(data.checklists)
          : [],
      };
      return parsedData;
    }

    return null;
  } catch (err) {
    console.warn("fetchActivePatientHairPlan exception:", err);
    return null;
  }
}

export async function fetchPatientHairPlanHistory(userId: string): Promise<PatientHairPlan[]> {
  if (!userId) return [];
  clearPatientHairPlanLocalStorage(userId);

  try {
    const { data, error } = await supabase
      .from("patient_hair_plan")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("updated_at", { ascending: false });

    if (error) {
      console.warn("fetchPatientHairPlanHistory error from DB:", error.message);
      return [];
    }

    if (data && data.length > 0) {
      return data.map((item: any) => {
        let assigned = item.assigned_protocol;
        if (!assigned && item.id) {
          const matched = getHairProtocolByClinicalId(item.id);
          if (matched) assigned = matched.meta.type;
        }
        return {
          ...item,
          id: item.id || (assigned ? getClinicalHairProtocolId(assigned) : undefined),
          assigned_protocol: assigned,
          daily_protocol: Array.isArray(item.daily_protocol)
            ? item.daily_protocol
            : typeof item.daily_protocol === "string"
            ? JSON.parse(item.daily_protocol)
            : [],
          checklists: Array.isArray(item.checklists)
            ? item.checklists
            : typeof item.checklists === "string"
            ? JSON.parse(item.checklists)
            : [],
        };
      });
    }

    return [];
  } catch (err) {
    console.warn("fetchPatientHairPlanHistory exception:", err);
    return [];
  }
}

export async function upsertPatientHairPlan(
  plan: Partial<PatientHairPlan> & { user_id: string; program_name: string }
): Promise<PatientHairPlan> {
  if (!plan.user_id || plan.user_id === "local-demo-user") {
    return plan as PatientHairPlan;
  }

  const assignedProtocol =
    plan.assigned_protocol || getRecommendedHairProtocol(plan.program_name);

  const basePayload: Record<string, any> = {
    user_id: plan.user_id,
    program_name: plan.program_name,
    status: plan.status || "pending",
    assigned_protocol: assignedProtocol,
    updated_at: new Date().toISOString(),
  };

  if (plan.appointment_id !== undefined) basePayload.appointment_id = plan.appointment_id;
  if (plan.norwood_ludwig_stage !== undefined) {
    basePayload.norwood_ludwig_stage = plan.norwood_ludwig_stage;
  }
  if (plan.hair_loss_pattern !== undefined) {
    basePayload.hair_loss_pattern = plan.hair_loss_pattern;
  }
  if (plan.doctor_notes !== undefined) basePayload.doctor_notes = plan.doctor_notes;
  if (plan.doctor_name !== undefined) basePayload.doctor_name = plan.doctor_name;
  if (plan.approved_by_doctor_id !== undefined) {
    basePayload.approved_by_doctor_id = plan.approved_by_doctor_id;
  }
  if (plan.approved_at !== undefined) basePayload.approved_at = plan.approved_at;
  if (plan.treatment_start_date !== undefined) {
    basePayload.treatment_start_date = plan.treatment_start_date;
  }
  if (plan.current_day !== undefined) basePayload.current_day = plan.current_day;
  if (plan.daily_protocol !== undefined) basePayload.daily_protocol = plan.daily_protocol;
  if (plan.checklists !== undefined) basePayload.checklists = plan.checklists;
  if (plan.expiry !== undefined) basePayload.expiry = plan.expiry;

  const parseHairPlanRow = (row: any): PatientHairPlan => ({
    ...row,
    daily_protocol: Array.isArray(row.daily_protocol)
      ? row.daily_protocol
      : typeof row.daily_protocol === "string"
      ? JSON.parse(row.daily_protocol)
      : [],
    checklists: Array.isArray(row.checklists)
      ? row.checklists
      : typeof row.checklists === "string"
      ? JSON.parse(row.checklists)
      : [],
  });

  try {
    // 1. Update existing row owned by this user if plan.id was provided
    if (plan.id) {
      const { data: updatedData, error: updateErr } = await supabase
        .from("patient_hair_plan")
        .update(basePayload)
        .eq("id", plan.id)
        .eq("user_id", plan.user_id)
        .select()
        .maybeSingle();

      if (!updateErr && updatedData) {
        return parseHairPlanRow(updatedData);
      }
    }

    // 2. Reuse active (non-completed) plan for this user to avoid PK collisions or overwriting completed history
    const { data: existingActive } = await supabase
      .from("patient_hair_plan")
      .select("id")
      .eq("user_id", plan.user_id)
      .in("status", ["pending", "approved", "rejected"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingActive?.id) {
      const { data: updatedActive, error: activeErr } = await supabase
        .from("patient_hair_plan")
        .update(basePayload)
        .eq("id", existingActive.id)
        .eq("user_id", plan.user_id)
        .select()
        .single();

      if (!activeErr && updatedActive) {
        return parseHairPlanRow(updatedActive);
      }
    }

    // 3. Insert new plan with DB-generated UUID
    const { data: insertedData, error: insertErr } = await supabase
      .from("patient_hair_plan")
      .insert(basePayload)
      .select()
      .single();

    if (insertErr) {
      console.warn("upsertPatientHairPlan error from DB:", insertErr.message);
      return { ...basePayload, id: plan.id } as PatientHairPlan;
    }

    if (insertedData) {
      return parseHairPlanRow(insertedData);
    }
  } catch (err) {
    console.warn("upsertPatientHairPlan exception:", err);
  }

  return { ...basePayload, id: plan.id } as PatientHairPlan;
}

export async function deletePatientHairPlan(userId: string): Promise<void> {
  if (!userId || userId === "local-demo-user") return;
  clearPatientHairPlanLocalStorage(userId);
  try {
    // Only delete active/pending/rejected plans — preserve permanent completed treatment history
    await supabase
      .from("patient_hair_plan")
      .delete()
      .eq("user_id", userId)
      .in("status", ["pending", "approved", "rejected"]);
  } catch (err) {
    console.warn("deletePatientHairPlan error:", err);
  }
}
