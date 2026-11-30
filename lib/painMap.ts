// lib/painMap.ts
// Digital Pain Map & Outcome Tracking Data Store & Utilities for Genestac

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { supabase } from '@/lib/supabase';

export type BodyRegionId =
  | 'head'
  | 'left_shoulder'
  | 'right_shoulder'
  | 'left_elbow'
  | 'right_elbow'
  | 'left_wrist'
  | 'right_wrist'
  | 'upper_back'
  | 'lower_back'
  | 'chest'
  | 'abdomen'
  | 'left_hip'
  | 'right_hip'
  | 'left_knee'
  | 'right_knee'
  | 'left_ankle'
  | 'right_ankle'
  | 'left_foot'
  | 'right_foot';

export type BodyView = 'front' | 'back' | 'left' | 'right';

export interface BodyRegionDef {
  id: BodyRegionId;
  label: string;
  category: 'head_neck' | 'upper_limb' | 'torso' | 'lower_limb';
  views: BodyView[];
}

export const BODY_REGIONS: BodyRegionDef[] = [
  { id: 'head', label: 'Head & Neck', category: 'head_neck', views: ['front', 'back'] },
  { id: 'left_shoulder', label: 'Left Shoulder', category: 'upper_limb', views: ['front', 'back', 'left'] },
  { id: 'right_shoulder', label: 'Right Shoulder', category: 'upper_limb', views: ['front', 'back', 'right'] },
  { id: 'left_elbow', label: 'Left Elbow', category: 'upper_limb', views: ['front', 'back', 'left'] },
  { id: 'right_elbow', label: 'Right Elbow', category: 'upper_limb', views: ['front', 'back', 'right'] },
  { id: 'left_wrist', label: 'Left Wrist', category: 'upper_limb', views: ['front', 'back', 'left'] },
  { id: 'right_wrist', label: 'Right Wrist', category: 'upper_limb', views: ['front', 'back', 'right'] },
  { id: 'upper_back', label: 'Upper Back', category: 'torso', views: ['back'] },
  { id: 'lower_back', label: 'Lower Back', category: 'torso', views: ['back'] },
  { id: 'chest', label: 'Chest', category: 'torso', views: ['front'] },
  { id: 'abdomen', label: 'Abdomen', category: 'torso', views: ['front'] },
  { id: 'left_hip', label: 'Left Hip', category: 'lower_limb', views: ['front', 'back', 'left'] },
  { id: 'right_hip', label: 'Right Hip', category: 'lower_limb', views: ['front', 'back', 'right'] },
  { id: 'left_knee', label: 'Left Knee', category: 'lower_limb', views: ['front', 'back', 'left'] },
  { id: 'right_knee', label: 'Right Knee', category: 'lower_limb', views: ['front', 'back', 'right'] },
  { id: 'left_ankle', label: 'Left Ankle', category: 'lower_limb', views: ['front', 'back', 'left'] },
  { id: 'right_ankle', label: 'Right Ankle', category: 'lower_limb', views: ['front', 'back', 'right'] },
  { id: 'left_foot', label: 'Left Foot', category: 'lower_limb', views: ['front', 'back', 'left'] },
  { id: 'right_foot', label: 'Right Foot', category: 'lower_limb', views: ['front', 'back', 'right'] },
];

export type PainType =
  | 'Sharp'
  | 'Dull'
  | 'Burning'
  | 'Stabbing'
  | 'Throbbing'
  | 'Tingling'
  | 'Numbness';

export type PainDuration =
  | '1_week'
  | '2_weeks'
  | '1_month'
  | '3_months'
  | '1_year';

export type AggravatingFactor =
  | 'walking'
  | 'running'
  | 'standing'
  | 'sitting'
  | 'stairs'
  | 'sleeping';

export type PainMapStatus = 'pending' | 'completed' | 'rejected';

export interface PatientPainMap {
  id: string;
  patient_id?: string | null;
  body_region: BodyRegionId[] | string[] | BodyRegionId | string;
  body_region_label: string[] | string;
  additional_regions?: BodyRegionId[];
  pain_score: number; // 0 to 10
  pain_type: PainType[] | string[];
  duration: PainDuration | string;
  aggravating_factors: AggravatingFactor[] | string[];
  notes?: string | null;
  status?: PainMapStatus | string | null;
  created_at: string;
  updated_at?: string;
}

export interface ClinicalAssessment {
  id: string;
  patient_id?: string;
  doctor_id?: string;
  diagnosis: string;
  flexion_degrees?: number;
  extension_degrees?: number;
  walking_distance_meters?: number;
  stairs_difficulty?: boolean;
  squat_difficulty?: boolean;
  created_at: string;
}

export interface TreatmentOutcome {
  id?: string;
  user_id: string;
  treatment_given?: string; // Entered by doctor on review
  after_treatment_pain_score?: number; // Entered by doctor on review (0-10)
  pain_reduction_timeline?: string; // Entered by doctor on review (e.g. "3 Weeks", "1 Month")
  created_at?: string;
}

export interface ClinicalPainProtocolRecord {
  id: string;
  protocol_name: string;
  category: string;
  downtime: string;
  indication: string;
  primary_focus: string;
  theme_color: string;
  bg_tint: string;
  badge_color: string;
  default_note: string;
  display_order?: number;
}

export interface AICClinicalSummaryResult {
  summary: string;
  riskLevel: 'Low' | 'Moderate' | 'High';
  recommendations: string[];
  alerts: string[];
}

export type PainProfileQuerySource =
  | 'pain_assessment'
  | 'ai_assessment'
  | 'consultation_booking'
  | 'treatment_plan_booking'
  | 'patient_query';

export type PainProfileStatus =
  | 'pending'
  | 'reviewed'
  | 'approved'
  | 'completed'
  | 'rejected';

export interface PatientPainProfile {
  id: string;
  user_id: string;
  pain_map_id?: string | null;
  appointment_id?: string | null;
  protocol_id?: string | null;
  query_source: PainProfileQuerySource;
  query_title: string;
  query_text: string;
  selected_plan?: string | null;
  body_regions: string[];
  body_region_labels: string[];
  pain_score?: number | null;
  pain_types: string[];
  duration?: string | null;
  aggravating_factors: string[];
  ai_summary?: string | null;
  ai_risk_level?: 'Low' | 'Moderate' | 'High' | null;
  ai_recommendations: string[];
  ai_alerts: string[];
  preferred_mode?: string | null;
  preferred_slot?: string | null;
  status: PainProfileStatus | string;
  doctor_notes?: string | null;
  doctor_name?: string | null;
  reviewed_by_doctor_id?: string | null;
  reviewed_at?: string | null;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at?: string;
}

export interface CreatePatientPainProfileInput {
  user_id?: string | null;
  pain_map_id?: string | null;
  appointment_id?: string | null;
  protocol_id?: string | null;
  query_source: PainProfileQuerySource;
  query_title: string;
  query_text: string;
  selected_plan?: string | null;
  body_regions?: string[];
  body_region_labels?: string[];
  pain_score?: number | null;
  pain_types?: string[];
  duration?: string | null;
  aggravating_factors?: string[];
  ai_summary?: string | null;
  ai_risk_level?: 'Low' | 'Moderate' | 'High' | null;
  ai_recommendations?: string[];
  ai_alerts?: string[];
  preferred_mode?: string | null;
  preferred_slot?: string | null;
  status?: PainProfileStatus;
  metadata?: Record<string, any>;
}

const PAIN_DURATION_LABELS: Record<PainDuration, string> = {
  '1_week': '1 week',
  '2_weeks': '2 weeks',
  '1_month': '1 month',
  '3_months': '3 months',
  '1_year': '1 year or longer',
};

/**
 * Determine whether a category label belongs to Pain & Regeneration
 */
export function isPainRegenerationCategory(category?: string | null): boolean {
  if (!category) return false;
  const lower = category.toLowerCase();
  return lower.includes('pain') || lower.includes('regenerat');
}

/**
 * Map BodyRegionId list to human-readable region labels
 */
export function getBodyRegionLabels(regions: (BodyRegionId | string)[]): string[] {
  return regions.map(
    (id) => BODY_REGIONS.find((r) => r.id === id)?.label || String(id).replace(/_/g, ' ')
  );
}

/**
 * Build a concise, readable query text for a pain map assessment submission
 */
export function buildPainAssessmentQueryText(
  map: Pick<PatientPainMap, 'pain_score' | 'pain_type' | 'duration' | 'aggravating_factors' | 'notes'>,
  regionLabels: string[]
): string {
  const areaStr = regionLabels.length > 0 ? regionLabels.join(', ') : 'Unspecified area';
  const durStr = PAIN_DURATION_LABELS[map.duration as PainDuration] || map.duration || 'unspecified duration';
  const typesStr = Array.isArray(map.pain_type) && map.pain_type.length > 0
    ? `${map.pain_type.join(', ')} pain`
    : 'Pain';
  const triggersStr = Array.isArray(map.aggravating_factors) && map.aggravating_factors.length > 0
    ? ` Triggered by: ${map.aggravating_factors.join(', ')}.`
    : '';
  const notesStr = map.notes && map.notes.trim().length > 0
    ? ` Notes: ${map.notes.trim()}`
    : '';

  return `${typesStr} in ${areaStr} (${map.pain_score}/10) for ${durStr}.${triggersStr}${notesStr}`.trim();
}

function parseJsonStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v));
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizePatientPainProfileRow(row: any): PatientPainProfile {
  return {
    ...row,
    body_regions: Array.isArray(row.body_regions) ? row.body_regions : [],
    body_region_labels: Array.isArray(row.body_region_labels) ? row.body_region_labels : [],
    pain_types: Array.isArray(row.pain_types) ? row.pain_types : [],
    aggravating_factors: Array.isArray(row.aggravating_factors) ? row.aggravating_factors : [],
    ai_recommendations: parseJsonStringArray(row.ai_recommendations),
    ai_alerts: parseJsonStringArray(row.ai_alerts),
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    status: row.status || 'pending',
  };
}

/**
 * Clear any legacy local storage pain cache so DB is the sole source of truth
 */
export async function clearPainLocalStorage(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([
      '@genestac_pain_maps_v1',
      '@genestac_pain_visits_v1',
      '@genestac_pain_maps_v2',
      '@genestac_pain_visits_v2',
    ]);
  } catch (e) {
    console.warn('Failed to clear pain local storage:', e);
  }
}

/**
 * Fetch clinical Pain & Regeneration protocols directly from Supabase (`clinical_pain_protocols`)
 */
export async function fetchClinicalPainProtocolsFromDb(): Promise<ClinicalPainProtocolRecord[]> {
  try {
    const { data, error } = await supabase
      .from('clinical_pain_protocols')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('fetchClinicalPainProtocolsFromDb error:', error.message);
      return [];
    }
    return (data || []) as ClinicalPainProtocolRecord[];
  } catch (err) {
    console.warn('fetchClinicalPainProtocolsFromDb exception:', err);
    return [];
  }
}

/**
 * Fetch active Pain & Regeneration treatment plan names directly from Supabase (`clinical_pain_protocols`)
 */
export async function fetchClinicalPainTreatmentPlansFromDb(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('clinical_pain_protocols')
      .select('protocol_name')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('fetchClinicalPainTreatmentPlansFromDb error:', error.message);
      return [];
    }
    return (data || []).map((row: { protocol_name: string }) => row.protocol_name);
  } catch (err) {
    console.warn('fetchClinicalPainTreatmentPlansFromDb exception:', err);
    return [];
  }
}

/**
 * Generate AI Clinical Summary & Risk Prediction based on user-entered pain map data
 */
export function generateAIClinicalSummary(
  painMap: PatientPainMap,
  assessment?: ClinicalAssessment,
  allRegions?: BodyRegionId[]
): AICClinicalSummaryResult {
  let regions: BodyRegionId[] = [];
  if (allRegions && allRegions.length > 0) {
    regions = allRegions;
  } else if (Array.isArray(painMap.body_region)) {
    regions = painMap.body_region as BodyRegionId[];
  } else if (painMap.body_region) {
    regions = [painMap.body_region as BodyRegionId];
  }
  const regionNames = getBodyRegionLabels(regions);
  const regionName = regionNames.join(', ');
  const typesStr = painMap.pain_type.length ? painMap.pain_type.join(', ') : 'Unspecified';
  const factorsStr = painMap.aggravating_factors.length
    ? painMap.aggravating_factors.join(', ')
    : '';

  let riskLevel: 'Low' | 'Moderate' | 'High' = 'Moderate';
  if (
    painMap.pain_score >= 8 ||
    painMap.duration === '1_year' ||
    painMap.duration === '3_months' ||
    regions.length >= 3
  ) {
    riskLevel = 'High';
  } else if (painMap.pain_score <= 4 && regions.length === 1) {
    riskLevel = 'Low';
  }

  const alerts: string[] = [];
  const recommendations: string[] = [];

  if (regions.length > 1) {
    alerts.push(
      `Multi-site pain detected across ${regions.length} anatomical zones (${regionName}). Kinetic chain assessment advised.`
    );
  }

  if (painMap.pain_score >= 7) {
    alerts.push('High pain score (≥7/10). Limit heavy weight-bearing activities.');
    recommendations.push('Schedule urgent orthopedic / regenerative specialist evaluation.');
    recommendations.push('Consider targeted PRP or joint regenerative therapy evaluation.');
  }

  if (assessment?.flexion_degrees !== undefined || assessment?.walking_distance_meters !== undefined) {
    const metrics: string[] = [];
    if (assessment.flexion_degrees !== undefined) {
      metrics.push(`flexion ${assessment.flexion_degrees}°`);
    }
    if (assessment.walking_distance_meters !== undefined) {
      metrics.push(`${assessment.walking_distance_meters}m walking tolerance`);
    }
    if (metrics.length > 0) {
      recommendations.push(`Recorded functional baseline: ${metrics.join(', ')}.`);
    }
  }

  recommendations.push(`Targeted physical therapy for ${regionName} mobilization and strength.`);
  recommendations.push('Monitor daily activity tolerance and symptom progression with your clinician.');

  const durStr = PAIN_DURATION_LABELS[painMap.duration as PainDuration] || painMap.duration;
  const triggerPhrase = factorsStr
    ? `Symptoms are aggravated by ${factorsStr}.`
    : 'No specific aggravating triggers were selected.';
  const notesPhrase =
    painMap.notes && painMap.notes.trim().length > 0
      ? ` Patient notes: "${painMap.notes.trim()}".`
      : '';

  const summary = `Patient reports ${typesStr.toLowerCase()} pain across ${regions.length} area(s) (${regionName}) persisting for ${durStr}. Current pain severity rated at ${painMap.pain_score}/10. ${triggerPhrase}${notesPhrase}`;

  return {
    summary,
    riskLevel,
    recommendations,
    alerts,
  };
}

/**
 * Supabase API: Save Patient Pain Map directly to Supabase table `patient_pain_maps`
 */
export async function savePainMapSupabase(
  map: Omit<PatientPainMap, 'id'> | PatientPainMap
): Promise<PatientPainMap | null> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const patientId = sessionData?.session?.user?.id;
    if (!patientId) {
      Alert.alert('Sign In Required', 'Please sign in to save your pain assessment.');
      return null;
    }

    const regionsArray = Array.isArray(map.body_region)
      ? map.body_region
      : typeof map.body_region === 'string' && map.body_region.length > 0
      ? [map.body_region]
      : [];

    const labelsArray = Array.isArray(map.body_region_label)
      ? map.body_region_label
      : typeof map.body_region_label === 'string' && map.body_region_label.length > 0
      ? [map.body_region_label]
      : [];

    const payload = {
      patient_id: patientId,
      body_region: regionsArray,
      body_region_label: labelsArray,
      pain_score: map.pain_score,
      pain_type: Array.isArray(map.pain_type) ? map.pain_type : [],
      duration: map.duration,
      aggravating_factors: Array.isArray(map.aggravating_factors) ? map.aggravating_factors : [],
      notes: map.notes || null,
      status: map.status || 'pending',
    };

    const { data, error } = await supabase
      .from('patient_pain_maps')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      console.warn('Supabase patient_pain_maps insert error:', error.message);
      Alert.alert('Supabase DB Error', `Failed to insert into patient_pain_maps: ${error.message}`);
      return null;
    }

    const saved = data as PatientPainMap;
    return saved;
  } catch (err: any) {
    console.error('savePainMapSupabase error:', err);
    Alert.alert('Supabase Error', err?.message || 'Failed to insert record into Supabase');
    return null;
  }
}

/**
 * Supabase API: Delete Pain Map from `patient_pain_maps` table
 */
export async function deletePainMapSupabase(mapId: string): Promise<boolean> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return false;

    const { error } = await supabase
      .from('patient_pain_maps')
      .delete()
      .eq('id', mapId)
      .eq('patient_id', userId);

    if (error) {
      console.warn('deletePainMapSupabase error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('deletePainMapSupabase exception:', err);
    return false;
  }
}

/**
 * Supabase API: Fetch Pain Maps for currently authenticated user from `patient_pain_maps`
 */
export async function loadPainMapsSupabase(): Promise<PatientPainMap[]> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return [];

    const { data, error } = await supabase
      .from('patient_pain_maps')
      .select('*')
      .eq('patient_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('loadPainMapsSupabase error:', error.message);
      return [];
    }
    if (data) {
      return data as PatientPainMap[];
    }
  } catch (err) {
    console.warn('loadPainMapsSupabase error:', err);
  }
  return [];
}

/**
 * Supabase API: Save Treatment Outcome directly to Supabase table `treatment_outcomes`
 */
export async function saveTreatmentOutcomeSupabase(
  outcome: Omit<TreatmentOutcome, 'id' | 'user_id'>
): Promise<TreatmentOutcome | null> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) {
      console.warn('Supabase outcome save: User is not authenticated');
    }

    const payload = {
      user_id: userId,
      treatment_given: outcome.treatment_given,
      after_treatment_pain_score: outcome.after_treatment_pain_score,
      pain_reduction_timeline: outcome.pain_reduction_timeline,
    };

    const { data, error } = await supabase
      .from('treatment_outcomes')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      console.error('Supabase treatment_outcomes insert error:', error.message);
      return null;
    }

    return data as TreatmentOutcome;
  } catch (err) {
    console.error('saveTreatmentOutcomeSupabase error:', err);
    return null;
  }
}

/**
 * Supabase API: Delete Treatment Outcome from `treatment_outcomes` table
 */
export async function deleteTreatmentOutcomeSupabase(outcomeId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('treatment_outcomes')
      .delete()
      .eq('id', outcomeId);

    if (error) {
      console.warn('deleteTreatmentOutcomeSupabase error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('deleteTreatmentOutcomeSupabase exception:', err);
    return false;
  }
}

/**
 * Supabase API: Fetch Treatment Outcomes for current user from `treatment_outcomes`
 */
export async function loadTreatmentOutcomesSupabase(): Promise<TreatmentOutcome[]> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (userId) {
      const { data, error } = await supabase
        .from('treatment_outcomes')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data as TreatmentOutcome[];
      }
    }
  } catch (err) {
    console.warn('loadTreatmentOutcomesSupabase error:', err);
  }
  return [];
}

/**
 * Resolve clinical_pain_protocols UUID by protocol/plan name
 */
export async function fetchClinicalPainProtocolIdByName(
  protocolName?: string | null
): Promise<string | null> {
  const cleanName = protocolName?.trim();
  if (!cleanName) return null;
  try {
    const { data, error } = await supabase
      .from('clinical_pain_protocols')
      .select('id, protocol_name')
      .ilike('protocol_name', cleanName)
      .limit(1)
      .maybeSingle();

    if (error || !data?.id) {
      return null;
    }
    return data.id as string;
  } catch (err) {
    console.warn('fetchClinicalPainProtocolIdByName error:', err);
    return null;
  }
}

/**
 * Supabase API: Save a pain-related query into `public.patient_pain_profiles`
 */
export async function savePatientPainProfileSupabase(
  input: CreatePatientPainProfileInput
): Promise<PatientPainProfile | null> {
  try {
    let userId = input.user_id || null;
    if (!userId) {
      const { data: sessionData } = await supabase.auth.getSession();
      userId = sessionData?.session?.user?.id || null;
    }

    if (!userId) {
      console.warn('savePatientPainProfileSupabase skipped: user is not authenticated');
      return null;
    }

    const regions = Array.isArray(input.body_regions) ? input.body_regions : [];
    const regionLabels =
      Array.isArray(input.body_region_labels) && input.body_region_labels.length > 0
        ? input.body_region_labels
        : getBodyRegionLabels(regions);

    const payload = {
      user_id: userId,
      pain_map_id: input.pain_map_id || null,
      appointment_id: input.appointment_id || null,
      protocol_id: input.protocol_id || null,
      query_source: input.query_source,
      query_title: input.query_title.trim() || 'Pain & Regeneration Query',
      query_text: input.query_text.trim() || input.query_title.trim() || 'Pain & Regeneration Query',
      selected_plan: input.selected_plan || null,
      body_regions: regions,
      body_region_labels: regionLabels,
      pain_score: typeof input.pain_score === 'number' ? input.pain_score : null,
      pain_types: Array.isArray(input.pain_types) ? input.pain_types : [],
      duration: input.duration || null,
      aggravating_factors: Array.isArray(input.aggravating_factors) ? input.aggravating_factors : [],
      ai_summary: input.ai_summary || null,
      ai_risk_level: input.ai_risk_level || null,
      ai_recommendations: Array.isArray(input.ai_recommendations) ? input.ai_recommendations : [],
      ai_alerts: Array.isArray(input.ai_alerts) ? input.ai_alerts : [],
      preferred_mode: input.preferred_mode || null,
      preferred_slot: input.preferred_slot || null,
      status: input.status || 'pending',
      metadata: input.metadata || {},
    };

    const { data, error } = await supabase
      .from('patient_pain_profiles')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      console.warn('Supabase patient_pain_profiles insert error:', error.message);
      return null;
    }

    return normalizePatientPainProfileRow(data);
  } catch (err) {
    console.warn('savePatientPainProfileSupabase exception:', err);
    return null;
  }
}

/**
 * Supabase API: Record a Pain & Regeneration consultation or treatment-plan query
 * into `public.patient_pain_profiles`, resolving the protocol ID when a plan is selected.
 */
export async function recordPainConsultationQuerySupabase(params: {
  userId: string;
  appointmentId?: string | null;
  category?: string | null;
  selectedPlan?: string | null;
  queryText: string;
  preferredMode?: string | null;
  preferredSlot?: string | null;
  metadata?: Record<string, any>;
  bodyRegions?: string[];
  bodyRegionLabels?: string[];
  painScore?: number | null;
  painTypes?: string[];
  duration?: string | null;
  aggravatingFactors?: string[];
  aiSummary?: string | null;
  aiRiskLevel?: 'Low' | 'Moderate' | 'High' | null;
  aiRecommendations?: string[];
  aiAlerts?: string[];
}): Promise<PatientPainProfile | null> {
  const cleanPlan = params.selectedPlan?.trim() || null;
  const protocolId = cleanPlan ? await fetchClinicalPainProtocolIdByName(cleanPlan) : null;
  const isPlanBooking = Boolean(cleanPlan);

  const querySource: PainProfileQuerySource = isPlanBooking
    ? 'treatment_plan_booking'
    : 'consultation_booking';

  const queryTitle = cleanPlan
    ? `Treatment Plan Query: ${cleanPlan}`
    : 'Pain & Regeneration Consultation Query';

  return savePatientPainProfileSupabase({
    user_id: params.userId,
    appointment_id: params.appointmentId || null,
    protocol_id: protocolId,
    query_source: querySource,
    query_title: queryTitle,
    query_text: params.queryText,
    selected_plan: cleanPlan,
    body_regions: params.bodyRegions,
    body_region_labels: params.bodyRegionLabels,
    pain_score: params.painScore,
    pain_types: params.painTypes,
    duration: params.duration,
    aggravating_factors: params.aggravatingFactors,
    ai_summary: params.aiSummary,
    ai_risk_level: params.aiRiskLevel,
    ai_recommendations: params.aiRecommendations,
    ai_alerts: params.aiAlerts,
    preferred_mode: params.preferredMode || null,
    preferred_slot: params.preferredSlot || null,
    status: 'pending',
    metadata: {
      category: params.category || 'Pain & Regenerative',
      ...(params.metadata || {}),
    },
  });
}

/**
 * Supabase API: Load all stored pain queries for current user from `public.patient_pain_profiles`
 */
export async function loadPatientPainProfilesSupabase(): Promise<PatientPainProfile[]> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return [];

    const { data, error } = await supabase
      .from('patient_pain_profiles')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('loadPatientPainProfilesSupabase error:', error.message);
      return [];
    }

    return (data || []).map(normalizePatientPainProfileRow);
  } catch (err) {
    console.warn('loadPatientPainProfilesSupabase exception:', err);
    return [];
  }
}

/**
 * Supabase API: Delete a stored query from `public.patient_pain_profiles`
 */
export async function deletePatientPainProfileSupabase(profileId: string): Promise<boolean> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return false;

    const { error } = await supabase
      .from('patient_pain_profiles')
      .delete()
      .eq('id', profileId)
      .eq('user_id', userId);

    if (error) {
      console.warn('deletePatientPainProfileSupabase error:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('deletePatientPainProfileSupabase exception:', err);
    return false;
  }
}

