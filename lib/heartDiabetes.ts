// lib/heartDiabetes.ts
// Direct Supabase Clinical Store, Evaluators & Notification Utilities for Heart & Diabetes Care

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

const LEGACY_STORAGE_KEYS = [
  "@genestac_heart_diabetes_v4",
  "@genestac_heart_diabetes_v3",
  "@genestac_heart_diabetes_v2",
  "@genestac_heart_diabetes_v1",
];

export type GlucoseMealContext = "fasting" | "post_prandial" | "random" | "bedtime";
export type GlucoseZone = "normal" | "elevated" | "high" | "low";

export interface GlucoseLog {
  id: string;
  value: number; // mg/dL
  context: GlucoseMealContext;
  timestamp: string; // ISO
  notes?: string;
  zone: GlucoseZone;
}

export type BPClassification =
  | "normal"
  | "elevated"
  | "stage1"
  | "stage2"
  | "crisis";

export interface BloodPressureLog {
  id: string;
  systolic: number; // mmHg
  diastolic: number; // mmHg
  pulse: number; // bpm
  meanArterialPressure: number; // MAP in mmHg
  classification: BPClassification;
  timestamp: string; // ISO
  notes?: string;
}

export interface HbA1cGoalData {
  currentHbA1c: number; // % e.g. 6.8
  targetHbA1c: number; // % e.g. 5.7
  baselineHbA1c: number; // % e.g. 7.5
  lastTestedDate: string; // YYYY-MM-DD
  goalTargetDate: string; // YYYY-MM-DD
  daysRemaining: number;
}

export interface CardioRiskFactors {
  age: number;
  gender: "male" | "female";
  systolicBP: number;
  totalCholesterol: number; // mg/dL
  hdlCholesterol: number; // mg/dL
  isSmoker: boolean;
  hasDiabetes: boolean;
  onBPMeds: boolean;
}

export interface CardioRiskResult {
  scorePercent: number; // e.g. 8.4
  category: "low" | "borderline" | "intermediate" | "high";
  categoryLabel: string;
  color: string;
  recommendations: string[];
}

export type MedicationType = "oral" | "insulin" | "statin" | "bp";

export function normalizeMedType(raw?: string | null): MedicationType {
  if (raw === "insulin" || raw === "statin" || raw === "bp") return raw;
  return "oral";
}

export interface MedicationReminder {
  id: string;
  name: string; // e.g. "Metformin HCl"
  dosage: string; // e.g. "500 mg"
  instructions: string; // e.g. "With breakfast & dinner"
  time: string; // "08:00 AM"
  hour24: number; // 8
  minute: number; // 0
  type: MedicationType;
  reminderEnabled: boolean;
  notificationId?: string;
  takenToday: boolean;
  lastTakenDate?: string; // YYYY-MM-DD
  lastTakenTimestamp?: string; // ISO
  streakDays: number;
}

export interface MedicationPreset {
  id: string;
  name: string;
  dosage: string;
  instructions: string;
  timeLabel: string;
  hour24: number;
  minute: number;
  medType: MedicationType;
}

export interface HeartDiabetesProfile {
  glucoseLogs: GlucoseLog[];
  bpLogs: BloodPressureLog[];
  hba1cGoal: HbA1cGoalData | null;
  cardioRiskFactors: CardioRiskFactors | null;
  medications: MedicationReminder[];
}

export const EMPTY_HEART_DIABETES_PROFILE: HeartDiabetesProfile = {
  glucoseLogs: [],
  bpLogs: [],
  hba1cGoal: null,
  cardioRiskFactors: null,
  medications: [],
};

// ─────────────────────────────────────────────────────────────────────────────
// DATE HELPERS
// ─────────────────────────────────────────────────────────────────────────────

export function getLocalDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getYesterdayLocalDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateStr(d);
}

export function addDaysToLocalDateStr(days: number, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return getLocalDateStr(d);
}

export function computeDaysRemaining(targetDateStr: string): number {
  const target = new Date(`${targetDateStr}T00:00:00`);
  if (isNaN(target.getTime())) return 0;
  const today = new Date(`${getLocalDateStr()}T00:00:00`);
  const diffDays = Math.ceil(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  return Math.max(0, diffDays);
}

// ─────────────────────────────────────────────────────────────────────────────
// CLINICAL LOGIC & ZONE EVALUATORS
// ─────────────────────────────────────────────────────────────────────────────

export interface GlucoseZoneDetails {
  zone: GlucoseZone;
  label: string;
  color: string;
  bgTint: string;
  targetDescription: string;
  advice: string;
}

export function evaluateGlucose(
  val: number,
  context: GlucoseMealContext
): GlucoseZoneDetails {
  if (context === "fasting") {
    if (val < 70) {
      return {
        zone: "low",
        label: "Low (Hypo)",
        color: "#EF4444",
        bgTint: "#FEF2F2",
        targetDescription: "Target: 70–99 mg/dL",
        advice:
          "Hypoglycemia danger. Consume 15g fast-acting carbs (juice/glucose) & recheck in 15 min.",
      };
    }
    if (val <= 99) {
      return {
        zone: "normal",
        label: "In Range",
        color: "#10B981",
        bgTint: "#ECFDF5",
        targetDescription: "Target: 70–99 mg/dL",
        advice:
          "Excellent fasting metabolic balance. Healthy insulin sensitivity maintained.",
      };
    }
    if (val <= 125) {
      return {
        zone: "elevated",
        label: "Elevated",
        color: "#F59E0B",
        bgTint: "#FFFBEB",
        targetDescription: "Target: 70–99 mg/dL",
        advice:
          "Impaired fasting glucose (Prediabetes zone). Monitor evening carbohydrates and physical activity.",
      };
    }
    return {
      zone: "high",
      label: "High",
      color: "#EF4444",
      bgTint: "#FEF2F2",
      targetDescription: "Target: 70–99 mg/dL",
      advice:
        "Hyperglycemia detected. Review dietary adherence and medication/insulin dosing with doctor.",
    };
  }

  if (context === "post_prandial") {
    if (val < 70) {
      return {
        zone: "low",
        label: "Low (Hypo)",
        color: "#EF4444",
        bgTint: "#FEF2F2",
        targetDescription: "Target: <140 mg/dL",
        advice:
          "Postprandial hypoglycemia. Check for excessive insulin or delayed gastric emptying.",
      };
    }
    if (val < 140) {
      return {
        zone: "normal",
        label: "In Range",
        color: "#10B981",
        bgTint: "#ECFDF5",
        targetDescription: "Target: <140 mg/dL (2h post meal)",
        advice:
          "Healthy 2-hour postprandial clearance. Beta-cell response is functioning well.",
      };
    }
    if (val <= 199) {
      return {
        zone: "elevated",
        label: "Elevated",
        color: "#F59E0B",
        bgTint: "#FFFBEB",
        targetDescription: "Target: <140 mg/dL",
        advice:
          "Elevated glycemic excursion. Consider a 15-minute post-meal walk to activate GLUT-4 glucose transporters.",
      };
    }
    return {
      zone: "high",
      label: "High",
      color: "#EF4444",
      bgTint: "#FEF2F2",
      targetDescription: "Target: <140 mg/dL",
      advice:
        "Marked postprandial spike (≥200 mg/dL). Clinical review for meal carb load or bolus timing recommended.",
    };
  }

  // Random or Bedtime
  if (val < 80) {
    return {
      zone: "low",
      label: "Low (Hypo)",
      color: "#EF4444",
      bgTint: "#FEF2F2",
      targetDescription: "Target: 100–140 mg/dL",
      advice:
        "Bedtime/random reading is borderline low. Have a small complex protein snack before sleeping.",
    };
  }
  if (val <= 140) {
    return {
      zone: "normal",
      label: "In Range",
      color: "#10B981",
      bgTint: "#ECFDF5",
      targetDescription: "Target: 100–140 mg/dL",
      advice: "Stable glucose level throughout the day.",
    };
  }
  if (val <= 180) {
    return {
      zone: "elevated",
      label: "Elevated",
      color: "#F59E0B",
      bgTint: "#FFFBEB",
      targetDescription: "Target: 100–140 mg/dL",
      advice:
        "Mild elevation. Stay hydrated with water to assist kidney glucose clearance.",
    };
  }
  return {
    zone: "high",
    label: "High",
    color: "#EF4444",
    bgTint: "#FEF2F2",
    targetDescription: "Target: 100–140 mg/dL",
    advice:
      "Elevated sugar level. Log symptoms or ketones if taking SGLT2 inhibitors.",
  };
}

export interface BPClassificationDetails {
  classification: BPClassification;
  label: string;
  color: string;
  bgTint: string;
  description: string;
  advice: string;
}

export function classifyBloodPressure(
  systolic: number,
  diastolic: number
): BPClassificationDetails {
  if (systolic > 180 || diastolic > 120) {
    return {
      classification: "crisis",
      label: "Hypertensive Crisis",
      color: "#7F1D1D",
      bgTint: "#FEE2E2",
      description: "Systolic > 180 or Diastolic > 120 mmHg",
      advice:
        "CRITICAL: Rest for 5 minutes and repeat. If still elevated or experiencing chest pain/headache, seek emergency medical care.",
    };
  }
  if (systolic >= 140 || diastolic >= 90) {
    return {
      classification: "stage2",
      label: "Stage 2 Hypertension",
      color: "#DC2626",
      bgTint: "#FEF2F2",
      description: "Systolic ≥ 140 or Diastolic ≥ 90 mmHg",
      advice:
        "High vascular resistance. Antihypertensive therapy review and sodium restriction (<1,500mg/day) advised.",
    };
  }
  if (systolic >= 130 || diastolic >= 80) {
    return {
      classification: "stage1",
      label: "Stage 1 Hypertension",
      color: "#EA580C",
      bgTint: "#FFF7ED",
      description: "Systolic 130–139 or Diastolic 80–89 mmHg",
      advice:
        "Mild vascular strain. DASH diet, potassium-rich foods, and 30 minutes of aerobic activity recommended.",
    };
  }
  if (systolic >= 120 && diastolic < 80) {
    return {
      classification: "elevated",
      label: "Elevated BP",
      color: "#D97706",
      bgTint: "#FFFBEB",
      description: "Systolic 120–129 and Diastolic < 80 mmHg",
      advice:
        "Pre-hypertension trend. Manage stress, reduce alcohol/caffeine, and monitor readings weekly.",
    };
  }
  return {
    classification: "normal",
    label: "Normal BP",
    color: "#059669",
    bgTint: "#ECFDF5",
    description: "Systolic < 120 and Diastolic < 80 mmHg",
    advice:
      "Optimal cardiovascular blood pressure. Keep up cardiovascular exercise & clean eating.",
  };
}

export function calculateMAP(systolic: number, diastolic: number): number {
  return Math.round(((2 * diastolic + systolic) / 3) * 10) / 10;
}

export function calculateASCVD(factors: CardioRiskFactors): CardioRiskResult {
  // Clinically calibrated pooled cohort estimate approximation
  let score = 3.2; // Base risk

  if (factors.age > 40) score += (factors.age - 40) * 0.28;
  if (factors.age > 60) score += (factors.age - 60) * 0.35;
  if (factors.gender === "male") score += 1.8;

  if (factors.systolicBP > 120) score += (factors.systolicBP - 120) * 0.08;
  if (factors.onBPMeds) score += 1.4;
  if (factors.hasDiabetes) score += 3.5;
  if (factors.isSmoker) score += 3.2;

  const ratio =
    factors.totalCholesterol / Math.max(factors.hdlCholesterol, 20);
  if (ratio > 4.5) score += (ratio - 4.5) * 1.6;

  score = Math.min(Math.max(Math.round(score * 10) / 10, 1.2), 38.0);

  let category: "low" | "borderline" | "intermediate" | "high" = "low";
  let categoryLabel = "Low Risk (<5%)";
  let color = "#10B981";
  const recommendations: string[] = [];

  if (score < 5.0) {
    category = "low";
    categoryLabel = "Low Risk (<5%)";
    color = "#10B981";
    recommendations.push("Maintain Mediterranean or DASH dietary pattern.");
    recommendations.push("Keep up 150+ minutes of moderate weekly cardio.");
    recommendations.push("Annual lipid panel and blood pressure screen.");
  } else if (score < 7.5) {
    category = "borderline";
    categoryLabel = "Borderline Risk (5.0–7.4%)";
    color = "#F59E0B";
    recommendations.push("Coronary artery calcium (CAC) scoring may clarify risk.");
    recommendations.push(
      "Optimize lifestyle habits and consider low-dose statin if risk enhancers present."
    );
    recommendations.push("Target fasting blood glucose <100 mg/dL.");
  } else if (score < 20.0) {
    category = "intermediate";
    categoryLabel = "Intermediate Risk (7.5–19.9%)";
    color = "#F97316";
    recommendations.push(
      "Moderate-intensity statin therapy (e.g. Atorvastatin 20mg) recommended."
    );
    recommendations.push(
      "Target LDL-C reduction by ≥30–49% (target LDL < 70 mg/dL)."
    );
    recommendations.push("Maintain strict blood pressure control (<130/80 mmHg).");
    recommendations.push("Daily sodium restriction to under 2,000 mg.");
  } else {
    category = "high";
    categoryLabel = "High Risk (≥20%)";
    color = "#DC2626";
    recommendations.push(
      "High-intensity statin therapy (e.g. Atorvastatin 40-80mg or Rosuvastatin 20mg)."
    );
    recommendations.push("Add ezetimibe or PCSK9i if LDL-C remains ≥70 mg/dL.");
    recommendations.push(
      "Comprehensive cardiologist evaluation with stress testing & echocardiogram."
    );
    recommendations.push(
      "Continuous glucose monitoring & strict HbA1c control (<6.5%)."
    );
  }

  return {
    scorePercent: score,
    category,
    categoryLabel,
    color,
    recommendations,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// LEGACY CACHE SCRUBBER
// ─────────────────────────────────────────────────────────────────────────────

export async function clearHeartDiabetesLocalStorage(): Promise<void> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const matchedKeys = allKeys.filter(
      (k) =>
        k.startsWith("@genestac_heart_diabetes") ||
        k.startsWith("@genestac_glucose") ||
        k.startsWith("@genestac_bp")
    );
    const keysToRemove = Array.from(
      new Set([...LEGACY_STORAGE_KEYS, ...matchedKeys])
    );
    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(keysToRemove);
    }
  } catch (err) {
    console.warn("Could not clear legacy heart/diabetes cache:", err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DIRECT SUPABASE CLINICAL CATALOG FETCHERS
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchClinicalHeartPlansFromDb(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("clinical_heart_diabetes_plans")
      .select("name")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error) {
      console.warn(
        "Error fetching clinical_heart_diabetes_plans:",
        error.message
      );
      return [];
    }

    return (data || []).map((row) => row.name).filter(Boolean);
  } catch (err) {
    console.warn("Exception fetching clinical_heart_diabetes_plans:", err);
    return [];
  }
}

export async function fetchClinicalHeartMedicationPresetsFromDb(): Promise<
  MedicationPreset[]
> {
  try {
    const { data, error } = await supabase
      .from("clinical_heart_medication_presets")
      .select(
        "id, name, dosage, instructions, time_label, hour24, minute, med_type"
      )
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error) {
      console.warn(
        "Error fetching clinical_heart_medication_presets:",
        error.message
      );
      return [];
    }

    return (data || []).map((row) => ({
      id: row.id,
      name: row.name,
      dosage: row.dosage,
      instructions: row.instructions || "",
      timeLabel: row.time_label,
      hour24: Number(row.hour24),
      minute: Number(row.minute),
      medType: normalizeMedType(row.med_type),
    }));
  } catch (err) {
    console.warn(
      "Exception fetching clinical_heart_medication_presets:",
      err
    );
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DIRECT SUPABASE PATIENT DATA PERSISTENCE
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchHeartDiabetesDataSupabase(
  userId: string
): Promise<HeartDiabetesProfile> {
  try {
    const [profileRes, glucoseRes, bpRes, medsRes] = await Promise.all([
      supabase
        .from("patient_heart_diabetes_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("patient_glucose_logs")
        .select("*")
        .eq("user_id", userId)
        .order("logged_at", { ascending: false })
        .limit(100),
      supabase
        .from("patient_bp_logs")
        .select("*")
        .eq("user_id", userId)
        .order("logged_at", { ascending: false })
        .limit(100),
      supabase
        .from("patient_heart_medications")
        .select("*")
        .eq("user_id", userId)
        .order("hour24", { ascending: true })
        .order("minute", { ascending: true }),
    ]);

    if (profileRes.error) {
      console.warn(
        "Error fetching patient_heart_diabetes_profiles:",
        profileRes.error.message
      );
    }
    if (glucoseRes.error) {
      console.warn(
        "Error fetching patient_glucose_logs:",
        glucoseRes.error.message
      );
    }
    if (bpRes.error) {
      console.warn("Error fetching patient_bp_logs:", bpRes.error.message);
    }
    if (medsRes.error) {
      console.warn(
        "Error fetching patient_heart_medications:",
        medsRes.error.message
      );
    }

    const row = profileRes.data;

    let hba1cGoal: HbA1cGoalData | null = null;
    if (
      row &&
      row.current_hba1c !== null &&
      row.target_hba1c !== null &&
      row.current_hba1c !== undefined &&
      row.target_hba1c !== undefined
    ) {
      const lastTestedDate = row.hba1c_last_tested_date || getLocalDateStr();
      const goalTargetDate =
        row.hba1c_goal_target_date || addDaysToLocalDateStr(90);
      hba1cGoal = {
        currentHbA1c: Number(row.current_hba1c),
        targetHbA1c: Number(row.target_hba1c),
        baselineHbA1c: Number(row.baseline_hba1c ?? row.current_hba1c),
        lastTestedDate,
        goalTargetDate,
        daysRemaining: computeDaysRemaining(goalTargetDate),
      };
    }

    let cardioRiskFactors: CardioRiskFactors | null = null;
    if (
      row &&
      row.risk_age !== null &&
      row.risk_systolic_bp !== null &&
      row.risk_total_cholesterol !== null &&
      row.risk_hdl_cholesterol !== null
    ) {
      cardioRiskFactors = {
        age: Number(row.risk_age),
        gender: row.risk_gender === "female" ? "female" : "male",
        systolicBP: Number(row.risk_systolic_bp),
        totalCholesterol: Number(row.risk_total_cholesterol),
        hdlCholesterol: Number(row.risk_hdl_cholesterol),
        isSmoker: Boolean(row.risk_is_smoker),
        hasDiabetes: Boolean(row.risk_has_diabetes),
        onBPMeds: Boolean(row.risk_on_bp_meds),
      };
    }

    const glucoseLogs: GlucoseLog[] = (glucoseRes.data || []).map((g) => ({
      id: g.id,
      value: Number(g.value),
      context: g.context as GlucoseMealContext,
      zone: g.zone as GlucoseZone,
      timestamp: g.logged_at,
      notes: g.notes || undefined,
    }));

    const bpLogs: BloodPressureLog[] = (bpRes.data || []).map((b) => ({
      id: b.id,
      systolic: Number(b.systolic),
      diastolic: Number(b.diastolic),
      pulse: Number(b.pulse),
      meanArterialPressure: Number(b.mean_arterial_pressure),
      classification: b.classification as BPClassification,
      timestamp: b.logged_at,
      notes: b.notes || undefined,
    }));

    const todayStr = getLocalDateStr();
    const yesterdayStr = getYesterdayLocalDateStr();

    const medications: MedicationReminder[] = (medsRes.data || []).map((m) => {
      const lastDate: string | undefined = m.last_taken_date || undefined;
      const takenToday = lastDate === todayStr;
      const streakValid =
        lastDate === todayStr || lastDate === yesterdayStr;
      return {
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        instructions: m.instructions || "",
        time: m.time_label,
        hour24: Number(m.hour24),
        minute: Number(m.minute),
        type: normalizeMedType(m.med_type),
        reminderEnabled: Boolean(m.reminder_enabled),
        notificationId: m.notification_id || undefined,
        takenToday,
        lastTakenDate: lastDate,
        lastTakenTimestamp: m.last_taken_timestamp || undefined,
        streakDays: streakValid ? Number(m.streak_days || 0) : 0,
      };
    });

    return {
      glucoseLogs,
      bpLogs,
      hba1cGoal,
      cardioRiskFactors,
      medications,
    };
  } catch (err) {
    console.error("Exception loading Heart & Diabetes data:", err);
    return EMPTY_HEART_DIABETES_PROFILE;
  }
}

export async function addGlucoseLogSupabase(
  userId: string,
  log: Omit<GlucoseLog, "id">
): Promise<GlucoseLog | null> {
  const { data, error } = await supabase
    .from("patient_glucose_logs")
    .insert({
      user_id: userId,
      value: log.value,
      context: log.context,
      zone: log.zone,
      notes: log.notes || null,
      logged_at: log.timestamp,
    })
    .select("*")
    .single();

  if (error || !data) {
    console.error("Error inserting patient_glucose_logs:", error?.message);
    return null;
  }

  return {
    id: data.id,
    value: Number(data.value),
    context: data.context as GlucoseMealContext,
    zone: data.zone as GlucoseZone,
    timestamp: data.logged_at,
    notes: data.notes || undefined,
  };
}

export async function deleteGlucoseLogSupabase(
  userId: string,
  logId: string
): Promise<boolean> {
  const { error } = await supabase
    .from("patient_glucose_logs")
    .delete()
    .eq("id", logId)
    .eq("user_id", userId);

  if (error) {
    console.error("Error deleting patient_glucose_logs:", error.message);
    return false;
  }
  return true;
}

export async function addBPLogSupabase(
  userId: string,
  log: Omit<BloodPressureLog, "id">
): Promise<BloodPressureLog | null> {
  const { data, error } = await supabase
    .from("patient_bp_logs")
    .insert({
      user_id: userId,
      systolic: log.systolic,
      diastolic: log.diastolic,
      pulse: log.pulse,
      mean_arterial_pressure: log.meanArterialPressure,
      classification: log.classification,
      notes: log.notes || null,
      logged_at: log.timestamp,
    })
    .select("*")
    .single();

  if (error || !data) {
    console.error("Error inserting patient_bp_logs:", error?.message);
    return null;
  }

  return {
    id: data.id,
    systolic: Number(data.systolic),
    diastolic: Number(data.diastolic),
    pulse: Number(data.pulse),
    meanArterialPressure: Number(data.mean_arterial_pressure),
    classification: data.classification as BPClassification,
    timestamp: data.logged_at,
    notes: data.notes || undefined,
  };
}

export async function deleteBPLogSupabase(
  userId: string,
  logId: string
): Promise<boolean> {
  const { error } = await supabase
    .from("patient_bp_logs")
    .delete()
    .eq("id", logId)
    .eq("user_id", userId);

  if (error) {
    console.error("Error deleting patient_bp_logs:", error.message);
    return false;
  }
  return true;
}

export async function upsertHbA1cGoalSupabase(
  userId: string,
  goal: HbA1cGoalData
): Promise<boolean> {
  const { error } = await supabase
    .from("patient_heart_diabetes_profiles")
    .upsert(
      {
        user_id: userId,
        current_hba1c: goal.currentHbA1c,
        target_hba1c: goal.targetHbA1c,
        baseline_hba1c: goal.baselineHbA1c,
        hba1c_last_tested_date: goal.lastTestedDate,
        hba1c_goal_target_date: goal.goalTargetDate,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

  if (error) {
    console.error(
      "Error upserting HbA1c goal into patient_heart_diabetes_profiles:",
      error.message
    );
    return false;
  }
  return true;
}

export async function upsertCardioRiskFactorsSupabase(
  userId: string,
  factors: CardioRiskFactors
): Promise<boolean> {
  const { error } = await supabase
    .from("patient_heart_diabetes_profiles")
    .upsert(
      {
        user_id: userId,
        risk_age: factors.age,
        risk_gender: factors.gender,
        risk_systolic_bp: factors.systolicBP,
        risk_total_cholesterol: factors.totalCholesterol,
        risk_hdl_cholesterol: factors.hdlCholesterol,
        risk_is_smoker: factors.isSmoker,
        risk_has_diabetes: factors.hasDiabetes,
        risk_on_bp_meds: factors.onBPMeds,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

  if (error) {
    console.error(
      "Error upserting ASCVD factors into patient_heart_diabetes_profiles:",
      error.message
    );
    return false;
  }
  return true;
}

export async function addMedicationSupabase(
  userId: string,
  med: Omit<MedicationReminder, "id" | "takenToday" | "streakDays">
): Promise<MedicationReminder | null> {
  const { data, error } = await supabase
    .from("patient_heart_medications")
    .insert({
      user_id: userId,
      name: med.name,
      dosage: med.dosage,
      instructions: med.instructions,
      time_label: med.time,
      hour24: med.hour24,
      minute: med.minute,
      med_type: med.type,
      reminder_enabled: med.reminderEnabled,
      notification_id: med.notificationId || null,
      streak_days: 0,
    })
    .select("*")
    .single();

  if (error || !data) {
    console.error(
      "Error inserting patient_heart_medications:",
      error?.message
    );
    return null;
  }

  return {
    id: data.id,
    name: data.name,
    dosage: data.dosage,
    instructions: data.instructions || "",
    time: data.time_label,
    hour24: Number(data.hour24),
    minute: Number(data.minute),
    type: normalizeMedType(data.med_type),
    reminderEnabled: Boolean(data.reminder_enabled),
    notificationId: data.notification_id || undefined,
    takenToday: false,
    streakDays: Number(data.streak_days || 0),
  };
}

export async function updateMedicationTakenSupabase(
  userId: string,
  medId: string,
  takenToday: boolean,
  streakDays: number
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const todayStr = getLocalDateStr();
  const yesterdayStr = getYesterdayLocalDateStr();

  const { error } = await supabase
    .from("patient_heart_medications")
    .update({
      last_taken_date: takenToday ? todayStr : streakDays > 0 ? yesterdayStr : null,
      last_taken_timestamp: takenToday ? nowIso : null,
      streak_days: streakDays,
      updated_at: nowIso,
    })
    .eq("id", medId)
    .eq("user_id", userId);

  if (error) {
    console.error(
      "Error updating medication taken state:",
      error.message
    );
    return false;
  }
  return true;
}

export async function updateMedicationReminderSupabase(
  userId: string,
  medId: string,
  reminderEnabled: boolean,
  notificationId: string | null
): Promise<boolean> {
  const { error } = await supabase
    .from("patient_heart_medications")
    .update({
      reminder_enabled: reminderEnabled,
      notification_id: notificationId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", medId)
    .eq("user_id", userId);

  if (error) {
    console.error(
      "Error updating medication reminder state:",
      error.message
    );
    return false;
  }
  return true;
}

export async function deleteMedicationSupabase(
  userId: string,
  medId: string
): Promise<boolean> {
  const { error } = await supabase
    .from("patient_heart_medications")
    .delete()
    .eq("id", medId)
    .eq("user_id", userId);

  if (error) {
    console.error("Error deleting patient_heart_medications:", error.message);
    return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// NOTIFICATION SCHEDULING FOR MEDS
// ─────────────────────────────────────────────────────────────────────────────

export async function scheduleMedicationNotification(
  med: Pick<
    MedicationReminder,
    "id" | "name" | "dosage" | "instructions" | "hour24" | "minute" | "type"
  >
): Promise<string | null> {
  try {
    if (Platform.OS === "web") return null;

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      const { status: reqStatus } =
        await Notifications.requestPermissionsAsync();
      if (reqStatus !== "granted") return null;
    }

    const emoji =
      med.type === "insulin"
        ? "💉"
        : med.type === "statin"
        ? "🫀"
        : med.type === "bp"
        ? "❤️"
        : "💊";

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `${emoji} Time for ${med.name}`,
        body: `Dosage: ${med.dosage}. ${med.instructions}. Tap to log as taken.`,
        sound: true,
        data: { medId: med.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: med.hour24,
        minute: med.minute,
        channelId: "medication-reminders",
      },
    });

    return id;
  } catch (err) {
    console.warn("Could not schedule medication notification:", err);
    return null;
  }
}

export async function cancelMedicationNotification(
  notificationId?: string
): Promise<void> {
  if (!notificationId || Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (err) {
    console.warn("Could not cancel notification:", err);
  }
}
