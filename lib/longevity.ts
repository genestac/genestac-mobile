// lib/longevity.ts
// Supabase DB-Driven Longevity Data Store (No Local Profile Caching)

import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/lib/supabase";
import { LongevityPlanItem, LongevityPlanSection } from "@/constants/longevityPlans";

export type SupplementTiming = "morning" | "afternoon" | "evening" | "bedtime";
export type FastingProtocolType = "16:8" | "18:6" | "20:4" | "OMAD";
export type SleepHoursRange = "<6" | "6-7" | "7-8" | "8-9" | ">9";
export type SmokingStatusType = "never" | "former" | "occasional" | "daily";
export type DailyStepsRange = "<4k" | "4k-7k" | "8k-10k" | "10k+";
export type AlcoholRange = "none" | "1-3" | "4-7" | "8-14" | "15+";

export interface LongevitySupplement {
  id: string;
  presetId?: string | null;
  name: string;
  dose: string;
  role: string;
  timing: SupplementTiming;
  timeHour: number; // 0-23
  timeMinute: number; // 0-59
  reminderEnabled: boolean;
  color?: string;
  isCustom?: boolean;
  completedDate?: string | null; // YYYY-MM-DD
}

export interface LongevitySupplementPreset {
  id: string;
  slug: string;
  name: string;
  dose: string;
  role: string;
  timing: SupplementTiming;
  hour: number;
  minute: number;
  color: string;
  isStarterStack: boolean;
}

export interface LongevityProfile {
  chronoAge: number;
  bioAge: number;
  paceOfAging: number;
  vo2Max?: number | null;
  nadIndex?: number | null;
  restingHeartRate: number;
  hrv?: number | null;
  fastingProtocol: FastingProtocolType;
  fastingActive: boolean;
  fastingStartTime: string | null;
  eatingStartHour: number;
  eatingEndHour: number;
  fastingRemindersEnabled: boolean;
  supplementStreak: number;
  lastSupplementCheckDate: string | null;
  hasBookedTest: boolean;
  hasUploadedReport: boolean;
  biomarkersData?: Record<string, number> | null;
  lastTestBookedDate?: string | null;
  reportUploadedDate?: string | null;
  sleepHours: SleepHoursRange;
  fitnessLevel: number;
  fastingDays: number;
  smokingStatus: SmokingStatusType;
  strengthDaysPerWeek: number;
  dailyStepsRange: DailyStepsRange;
  alcoholPerWeek: AlcoholRange;
}

export interface LongevityBiomarkerReportInput {
  fileName?: string;
  fileUrl?: string;
  chronoAge: number;
  bioAge: number;
  paceOfAging: number;
  mortalityScorePercent?: number;
  riskCategory?: string;
  biomarkers: Record<string, number>;
}

export const EMPTY_LONGEVITY_PROFILE: LongevityProfile = {
  chronoAge: 0,
  bioAge: 0,
  paceOfAging: 1.0,
  vo2Max: null,
  nadIndex: null,
  restingHeartRate: 65,
  hrv: null,
  fastingProtocol: "16:8",
  fastingActive: false,
  fastingStartTime: null,
  eatingStartHour: 12,
  eatingEndHour: 20,
  fastingRemindersEnabled: false,
  supplementStreak: 0,
  lastSupplementCheckDate: null,
  hasBookedTest: false,
  hasUploadedReport: false,
  biomarkersData: null,
  lastTestBookedDate: null,
  reportUploadedDate: null,
  sleepHours: "7-8",
  fitnessLevel: 3,
  fastingDays: 5,
  smokingStatus: "never",
  strengthDaysPerWeek: 2,
  dailyStepsRange: "8k-10k",
  alcoholPerWeek: "none",
};

export function todayLocalDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Purge legacy local storage keys so Supabase DB is the sole source of truth
 */
export async function clearLongevityLocalStorage(): Promise<void> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const matched = allKeys.filter(
      (k) =>
        k.startsWith("@genestac_longevity") ||
        k.startsWith("@genestac_biomarker")
    );
    const keysToRemove = Array.from(
      new Set(["@genestac_longevity_profile", ...matched])
    );
    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(keysToRemove);
    }
  } catch (_) {}
}

// ─────────────────────────────────────────────────────────────────────────────
// CLINICAL CATALOG FETCHERS (DIRECTLY FROM SUPABASE)
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchClinicalLongevityPlansFromDb(): Promise<LongevityPlanSection[]> {
  try {
    const { data, error } = await supabase
      .from("clinical_longevity_plans")
      .select("*")
      .eq("is_active", true)
      .order("section_order", { ascending: true })
      .order("display_order", { ascending: true });

    if (error) {
      console.warn("fetchClinicalLongevityPlansFromDb error:", error.message);
      return [];
    }

    if (!data || data.length === 0) return [];

    const sectionMap = new Map<string, LongevityPlanSection>();
    for (const row of data) {
      const secId = row.section_id as string;
      if (!sectionMap.has(secId)) {
        sectionMap.set(secId, {
          id: secId,
          title: row.section_title,
          subtitle: row.section_subtitle,
          icon: row.section_icon || "ribbon",
          items: [],
        });
      }
      const item: LongevityPlanItem = {
        id: row.item_code || row.id,
        name: row.name,
        details: row.details,
        price: row.price,
        frequency: row.frequency || undefined,
        badge: row.badge || undefined,
        note: row.note || undefined,
      };
      sectionMap.get(secId)!.items.push(item);
    }

    return Array.from(sectionMap.values());
  } catch (err) {
    console.warn("fetchClinicalLongevityPlansFromDb exception:", err);
    return [];
  }
}

export async function fetchClinicalLongevityPlanNamesFromDb(): Promise<string[]> {
  const sections = await fetchClinicalLongevityPlansFromDb();
  return sections.flatMap((s) => s.items.map((i) => i.name));
}

export async function fetchClinicalLongevitySupplementsFromDb(): Promise<
  LongevitySupplementPreset[]
> {
  try {
    const { data, error } = await supabase
      .from("clinical_longevity_supplements")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error) {
      console.warn("fetchClinicalLongevitySupplementsFromDb error:", error.message);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      dose: row.dose,
      role: row.role,
      timing: row.timing as SupplementTiming,
      hour: row.time_hour,
      minute: row.time_minute ?? 0,
      color: row.color || "#0891B2",
      isStarterStack: Boolean(row.is_starter_stack),
    }));
  } catch (err) {
    console.warn("fetchClinicalLongevitySupplementsFromDb exception:", err);
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PATIENT LONGEVITY PROFILE OPERATIONS (SUPABASE)
// ─────────────────────────────────────────────────────────────────────────────

function mapDbRowToProfile(row: any): LongevityProfile {
  return {
    chronoAge: row.chrono_age != null ? Number(row.chrono_age) : 0,
    bioAge: row.bio_age != null ? Number(row.bio_age) : 0,
    paceOfAging: row.pace_of_aging != null ? Number(row.pace_of_aging) : 1.0,
    vo2Max: row.vo2_max != null ? Number(row.vo2_max) : null,
    nadIndex: row.nad_index != null ? Number(row.nad_index) : null,
    restingHeartRate:
      row.resting_heart_rate != null ? Number(row.resting_heart_rate) : 65,
    hrv: row.hrv != null ? Number(row.hrv) : null,
    fastingProtocol: (row.fasting_protocol || "16:8") as FastingProtocolType,
    fastingActive: Boolean(row.fasting_active),
    fastingStartTime: row.fasting_start_time || null,
    eatingStartHour:
      row.eating_start_hour != null ? Number(row.eating_start_hour) : 12,
    eatingEndHour:
      row.eating_end_hour != null ? Number(row.eating_end_hour) : 20,
    fastingRemindersEnabled: Boolean(row.fasting_reminders_enabled),
    supplementStreak:
      row.supplement_streak != null ? Number(row.supplement_streak) : 0,
    lastSupplementCheckDate: row.last_supplement_check_date || null,
    hasBookedTest: Boolean(row.has_booked_test),
    hasUploadedReport: Boolean(row.has_uploaded_report),
    biomarkersData: row.biomarkers_data || null,
    lastTestBookedDate: row.last_test_booked_at || null,
    reportUploadedDate: row.report_uploaded_at || null,
    sleepHours: (row.sleep_hours || "7-8") as SleepHoursRange,
    fitnessLevel: row.fitness_level != null ? Number(row.fitness_level) : 3,
    fastingDays: row.fasting_days != null ? Number(row.fasting_days) : 5,
    smokingStatus: (row.smoking_status || "never") as SmokingStatusType,
    strengthDaysPerWeek:
      row.strength_days_per_week != null ? Number(row.strength_days_per_week) : 2,
    dailyStepsRange: (row.daily_steps_range || "8k-10k") as DailyStepsRange,
    alcoholPerWeek: (row.alcohol_per_week || "none") as AlcoholRange,
  };
}

function mapProfileToDbPayload(userId: string, profile: LongevityProfile) {
  return {
    user_id: userId,
    chrono_age: profile.chronoAge > 0 ? profile.chronoAge : null,
    bio_age: profile.bioAge > 0 ? profile.bioAge : null,
    pace_of_aging: profile.paceOfAging,
    vo2_max: profile.vo2Max ?? null,
    nad_index: profile.nadIndex ?? null,
    resting_heart_rate: profile.restingHeartRate,
    hrv: profile.hrv ?? null,
    fasting_protocol: profile.fastingProtocol,
    fasting_active: profile.fastingActive,
    fasting_start_time: profile.fastingStartTime,
    eating_start_hour: profile.eatingStartHour,
    eating_end_hour: profile.eatingEndHour,
    fasting_reminders_enabled: profile.fastingRemindersEnabled,
    supplement_streak: profile.supplementStreak,
    last_supplement_check_date: profile.lastSupplementCheckDate,
    has_booked_test: profile.hasBookedTest,
    has_uploaded_report: profile.hasUploadedReport,
    last_test_booked_at: profile.lastTestBookedDate ?? null,
    report_uploaded_at: profile.reportUploadedDate ?? null,
    biomarkers_data: profile.biomarkersData ?? null,
    sleep_hours: profile.sleepHours,
    fitness_level: profile.fitnessLevel,
    fasting_days: profile.fastingDays,
    smoking_status: profile.smokingStatus,
    strength_days_per_week: profile.strengthDaysPerWeek,
    daily_steps_range: profile.dailyStepsRange,
    alcohol_per_week: profile.alcoholPerWeek,
    updated_at: new Date().toISOString(),
  };
}

export async function fetchPatientLongevityProfile(
  userId: string
): Promise<LongevityProfile | null> {
  if (!userId) return null;
  try {
    const { data, error } = await supabase
      .from("patient_longevity_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.warn("fetchPatientLongevityProfile error:", error.message);
      return null;
    }

    if (!data) return null;
    return mapDbRowToProfile(data);
  } catch (err) {
    console.warn("fetchPatientLongevityProfile exception:", err);
    return null;
  }
}

export async function upsertPatientLongevityProfile(
  userId: string,
  profile: LongevityProfile
): Promise<boolean> {
  if (!userId) return false;
  try {
    const payload = mapProfileToDbPayload(userId, profile);
    const { error } = await supabase
      .from("patient_longevity_profiles")
      .upsert(payload, { onConflict: "user_id" });

    if (error) {
      console.warn("upsertPatientLongevityProfile error:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("upsertPatientLongevityProfile exception:", err);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PATIENT LONGEVITY SUPPLEMENTS OPERATIONS (SUPABASE)
// ─────────────────────────────────────────────────────────────────────────────

function mapDbRowToSupplement(row: any): LongevitySupplement {
  return {
    id: row.id,
    presetId: row.preset_id || null,
    name: row.name,
    dose: row.dose,
    role: row.role || "",
    timing: row.timing as SupplementTiming,
    timeHour: row.time_hour ?? 8,
    timeMinute: row.time_minute ?? 0,
    reminderEnabled: Boolean(row.reminder_enabled),
    color: row.color || "#0891B2",
    isCustom: Boolean(row.is_custom),
    completedDate: row.completed_date || null,
  };
}

export async function fetchPatientLongevitySupplements(
  userId: string
): Promise<LongevitySupplement[]> {
  if (!userId) return [];
  try {
    const { data, error } = await supabase
      .from("patient_longevity_supplements")
      .select("*")
      .eq("user_id", userId)
      .order("time_hour", { ascending: true })
      .order("time_minute", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      console.warn("fetchPatientLongevitySupplements error:", error.message);
      return [];
    }

    return (data || []).map(mapDbRowToSupplement);
  } catch (err) {
    console.warn("fetchPatientLongevitySupplements exception:", err);
    return [];
  }
}

export async function savePatientLongevitySupplement(
  userId: string,
  supp: Omit<LongevitySupplement, "id"> & { id?: string }
): Promise<LongevitySupplement | null> {
  if (!userId) return null;
  try {
    const payload: Record<string, any> = {
      user_id: userId,
      preset_id: supp.presetId || null,
      name: supp.name,
      dose: supp.dose,
      role: supp.role || "Cellular longevity & health optimization",
      timing: supp.timing,
      time_hour: supp.timeHour,
      time_minute: supp.timeMinute,
      reminder_enabled: supp.reminderEnabled,
      color: supp.color || "#0891B2",
      is_custom: Boolean(supp.isCustom),
      updated_at: new Date().toISOString(),
    };

    if (supp.id) {
      const { data, error } = await supabase
        .from("patient_longevity_supplements")
        .update(payload)
        .eq("id", supp.id)
        .eq("user_id", userId)
        .select("*")
        .single();

      if (error) {
        console.warn("update patient_longevity_supplements error:", error.message);
        return null;
      }
      return mapDbRowToSupplement(data);
    }

    const { data, error } = await supabase
      .from("patient_longevity_supplements")
      .insert(payload)
      .select("*")
      .single();

    if (error) {
      console.warn("insert patient_longevity_supplements error:", error.message);
      return null;
    }
    return mapDbRowToSupplement(data);
  } catch (err) {
    console.warn("savePatientLongevitySupplement exception:", err);
    return null;
  }
}

export async function togglePatientSupplementCompleted(
  userId: string,
  supplementId: string,
  completedToday: boolean
): Promise<boolean> {
  if (!userId || !supplementId) return false;
  try {
    const { error } = await supabase
      .from("patient_longevity_supplements")
      .update({
        completed_date: completedToday ? todayLocalDateStr() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", supplementId)
      .eq("user_id", userId);

    if (error) {
      console.warn("togglePatientSupplementCompleted error:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("togglePatientSupplementCompleted exception:", err);
    return false;
  }
}

export async function togglePatientSupplementReminderDb(
  userId: string,
  supplementId: string,
  reminderEnabled: boolean
): Promise<boolean> {
  if (!userId || !supplementId) return false;
  try {
    const { error } = await supabase
      .from("patient_longevity_supplements")
      .update({
        reminder_enabled: reminderEnabled,
        updated_at: new Date().toISOString(),
      })
      .eq("id", supplementId)
      .eq("user_id", userId);

    if (error) {
      console.warn("togglePatientSupplementReminderDb error:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("togglePatientSupplementReminderDb exception:", err);
    return false;
  }
}

export async function deletePatientLongevitySupplement(
  userId: string,
  supplementId: string
): Promise<boolean> {
  if (!userId || !supplementId) return false;
  try {
    const { error } = await supabase
      .from("patient_longevity_supplements")
      .delete()
      .eq("id", supplementId)
      .eq("user_id", userId);

    if (error) {
      console.warn("deletePatientLongevitySupplement error:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("deletePatientLongevitySupplement exception:", err);
    return false;
  }
}

export async function loadStarterSupplementsToPatient(
  userId: string
): Promise<LongevitySupplement[]> {
  if (!userId) return [];
  try {
    const presets = await fetchClinicalLongevitySupplementsFromDb();
    const starters = presets.filter((p) => p.isStarterStack);
    if (starters.length === 0) return [];

    const rows = starters.map((p) => ({
      user_id: userId,
      preset_id: p.id,
      name: p.name,
      dose: p.dose,
      role: p.role,
      timing: p.timing,
      time_hour: p.hour,
      time_minute: p.minute,
      reminder_enabled: true,
      color: p.color,
      is_custom: false,
    }));

    const { data, error } = await supabase
      .from("patient_longevity_supplements")
      .insert(rows)
      .select("*");

    if (error) {
      console.warn("loadStarterSupplementsToPatient error:", error.message);
      return [];
    }

    return (data || []).map(mapDbRowToSupplement);
  } catch (err) {
    console.warn("loadStarterSupplementsToPatient exception:", err);
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PATIENT BIOMARKER REPORTS OPERATIONS (SUPABASE)
// ─────────────────────────────────────────────────────────────────────────────

export async function saveLongevityBiomarkerReport(
  userId: string,
  report: LongevityBiomarkerReportInput
): Promise<boolean> {
  if (!userId) return false;
  try {
    const { error } = await supabase
      .from("patient_longevity_biomarker_reports")
      .insert({
        user_id: userId,
        file_name: report.fileName || null,
        file_url: report.fileUrl || null,
        chrono_age: report.chronoAge,
        bio_age: report.bioAge,
        pace_of_aging: report.paceOfAging,
        mortality_score_percent: report.mortalityScorePercent ?? null,
        risk_category: report.riskCategory ?? null,
        biomarkers: report.biomarkers,
        status: "completed",
      });

    if (error) {
      console.warn("saveLongevityBiomarkerReport error:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("saveLongevityBiomarkerReport exception:", err);
    return false;
  }
}

export async function fetchLatestBiomarkerTestAppointment(userId: string): Promise<{
  ok: boolean;
  appointment: { id: string; scheduled_at: string | null; status: string | null; created_at: string | null } | null;
}> {
  if (!userId) return { ok: false, appointment: null };
  try {
    const { data, error } = await supabase
      .from("appointments")
      .select("id, scheduled_at, status, created_at")
      .eq("patient_id", userId)
      .eq("related_to", "Longevity Biomarker Test")
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      console.warn("fetchLatestBiomarkerTestAppointment error:", error.message);
      return { ok: false, appointment: null };
    }

    const activeBooking = (data || []).find(
      (row: any) => row.status !== "cancelled" && row.status !== "rejected"
    );

    return { ok: true, appointment: activeBooking || null };
  } catch (err) {
    console.warn("fetchLatestBiomarkerTestAppointment exception:", err);
    return { ok: false, appointment: null };
  }
}

export async function fetchLatestLongevityBiomarkerReport(userId: string): Promise<{
  ok: boolean;
  report: {
    id: string;
    chrono_age: number | null;
    bio_age: number | null;
    pace_of_aging: number | null;
    biomarkers: Record<string, number> | null;
    created_at: string | null;
  } | null;
}> {
  if (!userId) return { ok: false, report: null };
  try {
    const { data, error } = await supabase
      .from("patient_longevity_biomarker_reports")
      .select("id, chrono_age, bio_age, pace_of_aging, biomarkers, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn("fetchLatestLongevityBiomarkerReport error:", error.message);
      return { ok: false, report: null };
    }

    return { ok: true, report: data || null };
  } catch (err) {
    console.warn("fetchLatestLongevityBiomarkerReport exception:", err);
    return { ok: false, report: null };
  }
}
