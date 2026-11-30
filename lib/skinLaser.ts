// lib/skinLaser.ts
// Clinical Data Store, Recovery Protocols, UV Logic & Assessment Engine for Skin & Laser Care

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "./supabase";

export const STORAGE_KEY_SKIN_LASER = "@genestac_skin_laser_v1";

// ─────────────────────────────────────────────────────────────────────────────
// DATA TYPES & INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

export type PatientSkinPlanStatus =
  | "pending"
  | "approved"
  | "completed"
  | "rejected";

export interface PatientSkinPlan {
  id?: string;
  user_id: string;
  appointment_id?: string | null;
  program_name: string;
  status: PatientSkinPlanStatus;
  assigned_protocol?: LaserTreatmentType | null;
  doctor_notes?: string | null;
  doctor_name?: string | null;
  approved_by_doctor_id?: string | null;
  approved_at?: string | null;
  treatment_start_date?: string | null;
  current_day: number;
  comfort_level: number;
  checklists: ChecklistItem[];
  expiry?: string | null;
  created_at?: string;
  updated_at?: string;
}


export type LaserTreatmentType =
  | "CO2 Fractional Resurfacing"
  | "Q-Switched Nd:YAG"
  | "Pico Genesis Laser"
  | "IPL Photofacial"
  | "Microneedling RF"
  | "Erbium Glass Laser";

export interface LaserSession {
  isActive: boolean;
  laserType: LaserTreatmentType;
  sessionDate: string; // ISO
  currentDay: number; // 1 to 7
  comfortLevel: number; // 1 to 10 (1 = comfortable, 10 = intense heat/erythema)
  notes?: string;
}

export interface HealingDayInfo {
  day: number;
  stageName: string;
  headline: string;
  expectedSymptoms: string[];
  careInstructions: string[];
  icon: string;
  themeColor: string;
  bgTint: string;
  shortLabel?: string;
}

export interface LaserProtocolMeta {
  type: LaserTreatmentType;
  category: string;
  downtime: string;
  indication: string;
  primaryFocus: string;
  themeColor: string;
  bgTint: string;
  badgeColor: string;
  defaultNote: string;
}

export interface ChecklistItem {
  id: string;
  type: "do" | "dont";
  title: string;
  desc: string;
  category: "Barrier Care" | "Sun Protection" | "Cleansing" | "Active Skincare" | "Lifestyle";
  completed: boolean;
}

export type UvRiskLevel = "Low" | "Moderate" | "High" | "Very High" | "Extreme";

export interface UvIndexData {
  currentUv: number; // e.g. 8
  maxUvToday: number; // e.g. 9
  locationName: string;
  riskLevel: UvRiskLevel;
  spfRecommendation: string;
  protectiveAdvice: string;
  lastAppliedTimestamp: string; // ISO
  reapplyIntervalMinutes: number; // default 120
  reminderEnabled: boolean;
  applicationsToday: string[]; // e.g. ["08:30 AM", "11:15 AM"]
}

export interface SkincareStep {
  id: string;
  stepNumber: number;
  name: string; // e.g. "Gentle Hydrating Cleanser"
  category: "AM" | "PM";
  activeIngredient: string; // e.g. "Ceramides, Glycerin, Centella"
  purpose: string; // e.g. "Preserve moisture barrier without stripping natural lipids"
  completed: boolean;
}

export interface SkincareRoutineData {
  amSteps: SkincareStep[];
  pmSteps: SkincareStep[];
  streakDays: number;
  lastCompletedDate: string;
}

export interface SkinLaserProfile {
  laserSession: LaserSession;
  checklists: ChecklistItem[];
  uvData: UvIndexData;
  routine: SkincareRoutineData;
  lastUpdatedDate: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// PROTOCOL ACCESSORS & DYNAMIC DATABASE SYNC (SUPABASE + ASYNCSTORAGE CACHE)
// ─────────────────────────────────────────────────────────────────────────────

export type ClinicalProtocolRecord = {
  id: string; // The UUID from public.clinical_skin_protocols in Supabase
  meta: LaserProtocolMeta;
  timeline: HealingDayInfo[];
  checklists: ChecklistItem[];
};

export const STORAGE_KEY_CLINICAL_PROTOCOLS = "@genestac_clinical_skin_protocols_v1";

// Default / offline UUIDs mapped directly to clinical_skin_protocols table
export const DEFAULT_PROTOCOL_IDS: Record<LaserTreatmentType, string> = {
  "CO2 Fractional Resurfacing": "44bd119c-a4db-4392-b5d4-3db0be1b684a",
  "Q-Switched Nd:YAG": "f8ee4b5c-81ab-4062-bb97-c171650f5a91",
  "Pico Genesis Laser": "dcfe3eb8-7b47-40f7-bd6f-97156c96688d",
  "IPL Photofacial": "9c2eea15-c92f-4146-b2fe-c1eab965093c",
  "Microneedling RF": "06d92fdd-7d58-4d07-bd98-a8033a3b8ca8",
  "Erbium Glass Laser": "1814c486-2f44-474d-8cd4-5261560b159d",
};

// In-memory cache for ultra-fast, zero-latency synchronous access in components
let cachedProtocolsDb: Record<string, ClinicalProtocolRecord> | null = null;

// Background hydration from local storage on module import
AsyncStorage.getItem(STORAGE_KEY_CLINICAL_PROTOCOLS)
  .then((raw) => {
    if (raw && !cachedProtocolsDb) {
      try {
        cachedProtocolsDb = JSON.parse(raw);
      } catch (_) {}
    }
  })
  .catch(() => {});

export const STATIC_AVAILABLE_LASER_TYPES: LaserTreatmentType[] = [
  "CO2 Fractional Resurfacing",
  "Q-Switched Nd:YAG",
  "Pico Genesis Laser",
  "IPL Photofacial",
  "Microneedling RF",
  "Erbium Glass Laser",
];

export function getAvailableLaserProtocols(): LaserTreatmentType[] {
  if (cachedProtocolsDb && Object.keys(cachedProtocolsDb).length > 0) {
    return Object.keys(cachedProtocolsDb) as LaserTreatmentType[];
  }
  return STATIC_AVAILABLE_LASER_TYPES;
}

/**
 * Returns all active clinical skin protocols with metadata, 7-day timelines, and checklists
 */
export function getAllClinicalProtocols(): ClinicalProtocolRecord[] {
  if (cachedProtocolsDb && Object.values(cachedProtocolsDb).length > 0) {
    return Object.values(cachedProtocolsDb);
  }
  return STATIC_AVAILABLE_LASER_TYPES.map((type) => ({
    id: DEFAULT_PROTOCOL_IDS[type],
    meta: getLaserProtocolMeta(type),
    timeline: getHealingTimelineForLaser(type),
    checklists: getChecklistForLaser(type),
  }));
}

/**
 * Returns the clinical_skin_protocol UUID for a given protocol name or type
 */
export function getClinicalProtocolId(protocolNameOrType?: string): string {
  if (!protocolNameOrType) return DEFAULT_PROTOCOL_IDS["CO2 Fractional Resurfacing"];
  if (cachedProtocolsDb?.[protocolNameOrType]?.id) {
    return cachedProtocolsDb[protocolNameOrType].id;
  }
  if (protocolNameOrType in DEFAULT_PROTOCOL_IDS) {
    return DEFAULT_PROTOCOL_IDS[protocolNameOrType as LaserTreatmentType];
  }
  const match = Object.entries(cachedProtocolsDb || {}).find(([name]) =>
    name.toLowerCase() === protocolNameOrType.toLowerCase()
  );
  if (match) return match[1].id;
  return DEFAULT_PROTOCOL_IDS["CO2 Fractional Resurfacing"];
}

/**
 * Resolves a clinical protocol record by its Supabase UUID
 */
export function getProtocolByClinicalId(
  protocolId?: string
): ClinicalProtocolRecord | undefined {
  if (!protocolId) return undefined;
  if (cachedProtocolsDb) {
    const found = Object.values(cachedProtocolsDb).find((rec) => rec.id === protocolId);
    if (found) return found;
  }
  const matchEntry = Object.entries(DEFAULT_PROTOCOL_IDS).find(([, id]) => id === protocolId);
  if (matchEntry) {
    const protoName = matchEntry[0] as LaserTreatmentType;
    return cachedProtocolsDb?.[protoName];
  }
  return undefined;
}

/**
 * Returns the matching laser protocol type for a clinical skin treatment
 */
export function getRecommendedProtocolForProgram(
  programName?: string
): LaserTreatmentType {
  if (!programName) return "CO2 Fractional Resurfacing";
  const clean = programName.toLowerCase().trim();
  const matchProto = STATIC_AVAILABLE_LASER_TYPES.find(
    (t) =>
      t.toLowerCase() === clean ||
      clean.includes(t.toLowerCase()) ||
      t.toLowerCase().includes(clean)
  );
  if (matchProto) return matchProto;
  return "CO2 Fractional Resurfacing";
}

const DEFAULT_FALLBACK_META: LaserProtocolMeta = {
  type: "CO2 Fractional Resurfacing",
  category: "Clinical Protocol",
  downtime: "Consult Physician",
  indication: "Clinical protocol details loading from medical database",
  primaryFocus: "Post-procedure barrier recovery & cellular renewal",
  themeColor: "#0284C7",
  bgTint: "#E0F2FE",
  badgeColor: "#0284C7",
  defaultNote: "Follow physician post-treatment instructions.",
};

export function getLaserProtocolMeta(laserType?: LaserTreatmentType): LaserProtocolMeta {
  if (laserType && cachedProtocolsDb?.[laserType]?.meta) {
    return cachedProtocolsDb[laserType].meta;
  }
  if (cachedProtocolsDb) {
    if (cachedProtocolsDb["CO2 Fractional Resurfacing"]?.meta) {
      return cachedProtocolsDb["CO2 Fractional Resurfacing"].meta;
    }
    const firstKey = Object.keys(cachedProtocolsDb)[0];
    if (firstKey && cachedProtocolsDb[firstKey]?.meta) {
      return cachedProtocolsDb[firstKey].meta;
    }
  }
  return DEFAULT_FALLBACK_META;
}

export function getHealingTimelineForLaser(laserType?: LaserTreatmentType): HealingDayInfo[] {
  if (
    laserType &&
    cachedProtocolsDb?.[laserType]?.timeline &&
    cachedProtocolsDb[laserType].timeline.length > 0
  ) {
    return cachedProtocolsDb[laserType].timeline;
  }
  if (cachedProtocolsDb) {
    if (cachedProtocolsDb["CO2 Fractional Resurfacing"]?.timeline?.length) {
      return cachedProtocolsDb["CO2 Fractional Resurfacing"].timeline;
    }
    const firstKey = Object.keys(cachedProtocolsDb)[0];
    if (firstKey && cachedProtocolsDb[firstKey]?.timeline?.length) {
      return cachedProtocolsDb[firstKey].timeline;
    }
  }
  return [];
}

export function getChecklistForLaser(laserType?: LaserTreatmentType): ChecklistItem[] {
  if (
    laserType &&
    cachedProtocolsDb?.[laserType]?.checklists &&
    cachedProtocolsDb[laserType].checklists.length > 0
  ) {
    return cachedProtocolsDb[laserType].checklists;
  }
  if (cachedProtocolsDb) {
    if (cachedProtocolsDb["CO2 Fractional Resurfacing"]?.checklists?.length) {
      return cachedProtocolsDb["CO2 Fractional Resurfacing"].checklists;
    }
    const firstKey = Object.keys(cachedProtocolsDb)[0];
    if (firstKey && cachedProtocolsDb[firstKey]?.checklists?.length) {
      return cachedProtocolsDb[firstKey].checklists;
    }
  }
  return [];
}

export async function fetchClinicalProtocolsFromDb(): Promise<
  Record<string, ClinicalProtocolRecord>
> {
  try {
    const { data, error } = await supabase
      .from("clinical_skin_protocols")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (error) {
      console.warn("fetchClinicalProtocolsFromDb error, fallback to cache:", error.message);
      if (!cachedProtocolsDb) {
        const raw = await AsyncStorage.getItem(STORAGE_KEY_CLINICAL_PROTOCOLS);
        if (raw) cachedProtocolsDb = JSON.parse(raw);
      }
      return cachedProtocolsDb || {};
    }

    if (data && data.length > 0) {
      const result: Record<string, ClinicalProtocolRecord> = {};
      data.forEach((row: any) => {
        const timeline: HealingDayInfo[] = Array.isArray(row.timeline)
          ? row.timeline
          : typeof row.timeline === "string"
          ? JSON.parse(row.timeline)
          : [];

        const checklists: ChecklistItem[] = Array.isArray(row.checklists)
          ? row.checklists
          : typeof row.checklists === "string"
          ? JSON.parse(row.checklists)
          : [];

        result[row.protocol_name] = {
          id: row.id,
          meta: {
            type: row.protocol_name as LaserTreatmentType,
            category: row.category || "",
            downtime: row.downtime || "",
            indication: row.indication || "",
            primaryFocus: row.primary_focus || "",
            themeColor: row.theme_color || "#0284C7",
            bgTint: row.bg_tint || "#E0F2FE",
            badgeColor: row.badge_color || "#0284C7",
            defaultNote: row.default_note || "",
          },
          timeline,
          checklists,
        };
      });

      cachedProtocolsDb = result;
      await AsyncStorage.setItem(
        STORAGE_KEY_CLINICAL_PROTOCOLS,
        JSON.stringify(result)
      );
      return result;
    }

    if (!cachedProtocolsDb) {
      const raw = await AsyncStorage.getItem(STORAGE_KEY_CLINICAL_PROTOCOLS);
      if (raw) cachedProtocolsDb = JSON.parse(raw);
    }
    return cachedProtocolsDb || {};
  } catch (err) {
    console.warn("fetchClinicalProtocolsFromDb exception:", err);
    if (!cachedProtocolsDb) {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY_CLINICAL_PROTOCOLS);
        if (raw) cachedProtocolsDb = JSON.parse(raw);
      } catch (_) {}
    }
    return cachedProtocolsDb || {};
  }
}

/**
 * Fetches clinical protocol treatment plan names directly from Supabase db table `clinical_skin_protocols`
 */
export async function fetchClinicalTreatmentPlansFromDb(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("clinical_skin_protocols")
      .select("protocol_name")
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((row: { protocol_name: string }) => row.protocol_name);
    }
  } catch (err) {
    console.warn("fetchClinicalTreatmentPlansFromDb error:", err);
  }

  // Fallback to cached protocols
  const cached = getAllClinicalProtocols();
  return cached.map((p) => p.meta.type);
}

// Backward-compatible aliases for legacy imports
export const HEALING_TIMELINE_DAYS: HealingDayInfo[] = [];
export const DEFAULT_CHECKLIST_ITEMS: ChecklistItem[] = [];

// ─────────────────────────────────────────────────────────────────────────────
// DEFAULT AM / PM ROUTINE STEPS
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_AM_STEPS: SkincareStep[] = [
  {
    id: "am-1",
    stepNumber: 1,
    name: "Gentle Barrier Cleanser",
    category: "AM",
    activeIngredient: "Glycerin, Ceramides & Amino Acids",
    purpose: "Non-stripping cleanse to clear nocturnal sebum without compromising pH",
    completed: true,
  },
  {
    id: "am-2",
    stepNumber: 2,
    name: "Antioxidant Protective Serum",
    category: "AM",
    activeIngredient: "10% Niacinamide or Gentle Vitamin C Ester",
    purpose: "Free radical scavenge, lipid peroxidation prevention & tone brightening",
    completed: true,
  },
  {
    id: "am-3",
    stepNumber: 3,
    name: "Ceramide Moisture Lock",
    category: "AM",
    activeIngredient: "Ceramides NP/AP/EOP & Hyaluronic Acid",
    purpose: "Replenishes stratum corneum intercellular lipids for all-day barrier seal",
    completed: true,
  },
  {
    id: "am-4",
    stepNumber: 4,
    name: "Broad-Spectrum Mineral SPF 50+",
    category: "AM",
    activeIngredient: "Zinc Oxide 18%, Titanium Dioxide, PA++++",
    purpose: "Crucial photoprotection against UVA/UVB photoaging and laser erythema",
    completed: false,
  },
];

export const DEFAULT_PM_STEPS: SkincareStep[] = [
  {
    id: "pm-1",
    stepNumber: 1,
    name: "Double Cleanse (Micellar / Cleansing Oil)",
    category: "PM",
    activeIngredient: "Oat Kernel Extract & Squalane",
    purpose: "Thoroughly dissolves mineral sunscreen, environmental particulates & sebum",
    completed: false,
  },
  {
    id: "pm-2",
    stepNumber: 2,
    name: "Soothing Barrier Recovery Serum",
    category: "PM",
    activeIngredient: "Centella Asiatica (Cica), Madecassoside & Panthenol B5",
    purpose: "Accelerates micro-wound epithelialization and suppresses pro-inflammatory cytokines",
    completed: false,
  },
  {
    id: "pm-3",
    stepNumber: 3,
    name: "Restorative Overnight Night Cream",
    category: "PM",
    activeIngredient: "Copper Tripeptide-1, Shea Lipid & Ectoin",
    purpose: "Deep cellular nocturnal repair while epidermal trans-epidermal loss peaks",
    completed: false,
  },
  {
    id: "pm-4",
    stepNumber: 4,
    name: "Healing Occlusive Cica Balm",
    category: "PM",
    activeIngredient: "5% Panthenol, Zinc-Manganese & Shea Butter",
    purpose: "Protective breathable second-skin shield over sensitive healing zones",
    completed: false,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// DEFAULT PROFILE STATE
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_SKIN_LASER_PROFILE: SkinLaserProfile = {
  laserSession: {
    isActive: true,
    laserType: "CO2 Fractional Resurfacing",
    sessionDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), // Day 3
    currentDay: 3,
    comfortLevel: 3,
    notes: "Treated full face for acne scar revision and pore refinement.",
  },
  checklists: DEFAULT_CHECKLIST_ITEMS,
  uvData: {
    currentUv: 8,
    maxUvToday: 9,
    locationName: "New Delhi, NCR • Clear Sky",
    riskLevel: "Very High",
    spfRecommendation: "SPF 50+ Broad Spectrum (PA++++)",
    protectiveAdvice: "Very high UV intensity. Seek shade between 11 AM - 3 PM. Wear UV-blocking eyewear & wide-brim hat.",
    lastAppliedTimestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(), // 45 mins ago
    reapplyIntervalMinutes: 120,
    reminderEnabled: true,
    applicationsToday: ["08:30 AM", "11:00 AM"],
  },
  routine: {
    amSteps: DEFAULT_AM_STEPS,
    pmSteps: DEFAULT_PM_STEPS,
    streakDays: 14,
    lastCompletedDate: new Date().toISOString().split("T")[0],
  },
  lastUpdatedDate: new Date().toISOString(),
};

// ─────────────────────────────────────────────────────────────────────────────
// UV EVALUATION & COLOR HELPERS
// ─────────────────────────────────────────────────────────────────────────────

export function evaluateUvRisk(uvIndex: number): {
  level: UvRiskLevel;
  color: string;
  bgTint: string;
  spfAdvice: string;
  protectionSteps: string[];
} {
  if (uvIndex <= 2) {
    return {
      level: "Low",
      color: "#10B981",
      bgTint: "#ECFDF5",
      spfAdvice: "SPF 30 is sufficient for casual morning exposure.",
      protectionSteps: ["Wear sunglasses on bright days", "Safe for morning walks"],
    };
  }
  if (uvIndex <= 5) {
    return {
      level: "Moderate",
      color: "#F59E0B",
      bgTint: "#FFFBEB",
      spfAdvice: "SPF 30–50 required. Reapply every 2 hours if outdoors.",
      protectionSteps: ["Wear a hat and sunglasses", "Stay in shade near midday"],
    };
  }
  if (uvIndex <= 7) {
    return {
      level: "High",
      color: "#EA580C",
      bgTint: "#FFF7ED",
      spfAdvice: "SPF 50+ mandatory. Protection essential during outdoor exposure.",
      protectionSteps: [
        "Reduce sun exposure between 11 AM – 3 PM",
        "Wear UV protective clothing & hat",
        "Reapply SPF 50 every 90–120 minutes",
      ],
    };
  }
  if (uvIndex <= 10) {
    return {
      level: "Very High",
      color: "#E11D48",
      bgTint: "#FFE4E6",
      spfAdvice: "SPF 50+ Broad-Spectrum (PA++++) with Zinc Oxide essential now.",
      protectionSteps: [
        "Avoid direct sun exposure between 10 AM – 4 PM",
        "Seek shade; post-laser skin will experience thermal erythema",
        "Reapply sunscreen immediately after sweating or swimming",
      ],
    };
  }
  return {
    level: "Extreme",
    color: "#7C3AED",
    bgTint: "#F3E8FF",
    spfAdvice: "Maximum protection! Avoid any direct outdoor exposure.",
    protectionSteps: [
      "Stay indoors during peak hours",
      "Full coverage protective clothing & polarized UV-400 sunglasses",
      "Immediate sunburn and post-inflammatory pigmentation danger",
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// STORAGE PERSISTENCE
// ─────────────────────────────────────────────────────────────────────────────

export async function loadSkinLaserProfile(): Promise<SkinLaserProfile> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_SKIN_LASER);
    if (!raw) {
      await saveSkinLaserProfile(DEFAULT_SKIN_LASER_PROFILE);
      return DEFAULT_SKIN_LASER_PROFILE;
    }
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SKIN_LASER_PROFILE,
      ...parsed,
    };
  } catch (err) {
    console.warn("Could not load skin laser profile from storage:", err);
    return DEFAULT_SKIN_LASER_PROFILE;
  }
}

export async function saveSkinLaserProfile(profile: SkinLaserProfile): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_SKIN_LASER, JSON.stringify(profile));
  } catch (err) {
    console.warn("Could not save skin laser profile to storage:", err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// NOTIFICATIONS SCHEDULING (SPF REAPPLICATION REMINDER)
// ─────────────────────────────────────────────────────────────────────────────

export async function scheduleSpfReminderNotification(
  minutesFromNow: number = 120
): Promise<string | null> {
  try {
    if (Platform.OS === "web") return null;

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      const { status: reqStatus } = await Notifications.requestPermissionsAsync();
      if (reqStatus !== "granted") return null;
    }

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: "☀️ Time to Reapply SPF 50!",
        body: "Your 2-hour UV barrier shield has expired. Reapply broad-spectrum sunscreen now to protect healing skin.",
        sound: true,
        data: { type: "spf_reapply" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(60, minutesFromNow * 60),
      },
    });

    return id;
  } catch (err) {
    console.warn("Could not schedule SPF reminder notification:", err);
    return null;
  }
}

export async function cancelSpfReminderNotification(notificationId?: string): Promise<void> {
  if (!notificationId || Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (err) {
    console.warn("Could not cancel SPF notification:", err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PATIENT SKIN PLAN (SUPABASE + LOCAL CACHE PERSISTENCE)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Purges any legacy local storage keys for patient skin plan
 */
export async function clearPatientSkinPlanLocalStorage(userId?: string): Promise<void> {
  try {
    const keys = [
      "@patient_skin_plan_local-demo-user",
      "@patient_skin_plan_history_local-demo-user",
    ];
    if (userId) {
      keys.push(`@patient_skin_plan_${userId}`);
      keys.push(`@patient_skin_plan_history_${userId}`);
    }
    await AsyncStorage.multiRemove(keys);
  } catch (_) {}
}

export async function fetchActivePatientSkinPlan(userId: string): Promise<PatientSkinPlan | null> {
  if (!userId) return null;

  // Always purge legacy device local cache so DB is the only source of truth
  clearPatientSkinPlanLocalStorage(userId);

  try {
    const { data, error } = await supabase
      .from("patient_skin_plan")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["pending", "approved", "rejected"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn("fetchActivePatientSkinPlan error from DB:", error.message);
      return null;
    }

    if (data) {
      let assignedProtocol = data.assigned_protocol;
      if (!assignedProtocol && data.id) {
        const matched = getProtocolByClinicalId(data.id);
        if (matched) assignedProtocol = matched.meta.type;
      }

      const parsedData: PatientSkinPlan = {
        ...data,
        id: data.id || (assignedProtocol ? getClinicalProtocolId(assignedProtocol) : undefined),
        assigned_protocol: assignedProtocol,
        checklists: Array.isArray(data.checklists)
          ? data.checklists
          : typeof data.checklists === "string"
          ? JSON.parse(data.checklists)
          : [],
      };
      return parsedData;
    }

    // If DB returned null (e.g. user deleted the record from DB), always return null
    return null;
  } catch (err) {
    console.warn("fetchActivePatientSkinPlan exception:", err);
    return null;
  }
}

export async function fetchPatientSkinPlanHistory(
  userId: string
): Promise<PatientSkinPlan[]> {
  if (!userId) return [];

  // Always purge legacy device local cache
  clearPatientSkinPlanLocalStorage(userId);

  try {
    const { data, error } = await supabase
      .from("patient_skin_plan")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("updated_at", { ascending: false });

    if (error) {
      console.warn("fetchPatientSkinPlanHistory error from DB:", error.message);
      return [];
    }

    if (data && data.length > 0) {
      const parsed: PatientSkinPlan[] = data.map((item: any) => {
        let assigned = item.assigned_protocol;
        if (!assigned && item.id) {
          const matched = getProtocolByClinicalId(item.id);
          if (matched) assigned = matched.meta.type;
        }
        return {
          ...item,
          id: item.id || (assigned ? getClinicalProtocolId(assigned) : undefined),
          assigned_protocol: assigned,
          checklists: Array.isArray(item.checklists)
            ? item.checklists
            : typeof item.checklists === "string"
            ? JSON.parse(item.checklists)
            : [],
        };
      });
      return parsed;
    }

    return [];
  } catch (err) {
    console.warn("fetchPatientSkinPlanHistory exception:", err);
    return [];
  }
}

export async function upsertPatientSkinPlan(
  plan: Partial<PatientSkinPlan> & { user_id: string; program_name: string }
): Promise<PatientSkinPlan> {
  if (!plan.user_id || plan.user_id === "local-demo-user") {
    return plan as PatientSkinPlan;
  }

  let assignedProtocol = plan.assigned_protocol;
  if (!assignedProtocol) {
    assignedProtocol = getRecommendedProtocolForProgram(plan.program_name);
  }

  const basePayload: Record<string, any> = {
    user_id: plan.user_id,
    program_name: plan.program_name,
    status: plan.status || "pending",
    assigned_protocol: assignedProtocol,
    updated_at: new Date().toISOString(),
  };

  if (plan.appointment_id !== undefined) basePayload.appointment_id = plan.appointment_id;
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
  if (plan.comfort_level !== undefined) basePayload.comfort_level = plan.comfort_level;
  if (plan.checklists !== undefined) basePayload.checklists = plan.checklists;
  if (plan.expiry !== undefined) basePayload.expiry = plan.expiry;

  const parseSkinPlanRow = (row: any): PatientSkinPlan => ({
    ...row,
    checklists: Array.isArray(row.checklists)
      ? row.checklists
      : typeof row.checklists === "string"
      ? JSON.parse(row.checklists)
      : [],
  });

  try {
    // 1. If updating a specific existing row belonging to this user, update by id + user_id
    if (plan.id) {
      const { data: updatedData, error: updateErr } = await supabase
        .from("patient_skin_plan")
        .update(basePayload)
        .eq("id", plan.id)
        .eq("user_id", plan.user_id)
        .select()
        .maybeSingle();

      if (!updateErr && updatedData) {
        return parseSkinPlanRow(updatedData);
      }
    }

    // 2. Otherwise reuse any active (non-completed) plan for this user so we never collide on PK or overwrite completed history
    const { data: existingActive } = await supabase
      .from("patient_skin_plan")
      .select("id")
      .eq("user_id", plan.user_id)
      .in("status", ["pending", "approved", "rejected"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingActive?.id) {
      const { data: updatedActive, error: activeErr } = await supabase
        .from("patient_skin_plan")
        .update(basePayload)
        .eq("id", existingActive.id)
        .eq("user_id", plan.user_id)
        .select()
        .single();

      if (!activeErr && updatedActive) {
        return parseSkinPlanRow(updatedActive);
      }
    }

    // 3. No active plan exists — insert a new row with DB-generated UUID
    const { data: insertedData, error: insertErr } = await supabase
      .from("patient_skin_plan")
      .insert(basePayload)
      .select()
      .single();

    if (insertErr) {
      console.warn("upsertPatientSkinPlan error from DB:", insertErr.message);
      return { ...basePayload, id: plan.id } as PatientSkinPlan;
    }

    if (insertedData) {
      return parseSkinPlanRow(insertedData);
    }
  } catch (err) {
    console.warn("upsertPatientSkinPlan network/table error:", err);
  }

  return { ...basePayload, id: plan.id } as PatientSkinPlan;
}

export async function deletePatientSkinPlan(userId: string): Promise<void> {
  if (!userId || userId === "local-demo-user") return;
  clearPatientSkinPlanLocalStorage(userId);
  try {
    // Only delete active/pending/rejected plans — preserve permanent completed treatment history
    await supabase
      .from("patient_skin_plan")
      .delete()
      .eq("user_id", userId)
      .in("status", ["pending", "approved", "rejected"]);
  } catch (err) {
    console.warn("deletePatientSkinPlan error:", err);
  }
}
