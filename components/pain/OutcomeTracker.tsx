// components/pain/OutcomeTracker.tsx
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  PatientPainMap,
  PatientPainProfile,
  PainProfileQuerySource,
  TreatmentOutcome,
} from '@/lib/painMap';

interface OutcomeTrackerProps {
  painMaps?: PatientPainMap[];
  painProfiles?: PatientPainProfile[];
  outcomes?: TreatmentOutcome[];
  onDeletePainMap?: (id: string) => Promise<void> | void;
  onDeletePainProfile?: (id: string) => Promise<void> | void;
  onAddOutcome?: (outcome: Omit<TreatmentOutcome, 'id' | 'user_id'>) => Promise<void>;
  onDeleteOutcome?: (outcomeId: string) => Promise<void> | void;
  onSwitchToMap?: () => void;
}

type QueryFilter = 'all' | 'consults' | 'ai' | 'assessments';

function getScoreBadgeDetails(score: number) {
  if (score <= 3) {
    return {
      severity: 'Mild',
      textColor: '#065F46',
      badgeBg: '#D1FAE5',
      borderColor: '#A7F3D0',
      dotColor: '#10B981',
    };
  }
  if (score <= 6) {
    return {
      severity: 'Moderate',
      textColor: '#92400E',
      badgeBg: '#FEF3C7',
      borderColor: '#FDE68A',
      dotColor: '#F59E0B',
    };
  }
  if (score <= 8) {
    return {
      severity: 'Severe',
      textColor: '#991B1B',
      badgeBg: '#FEE2E2',
      borderColor: '#FECACA',
      dotColor: '#EF4444',
    };
  }
  return {
    severity: 'Extreme',
    textColor: '#881337',
    badgeBg: '#FFE4E6',
    borderColor: '#FDA4AF',
    dotColor: '#E11D48',
  };
}

function getPainTypeIcon(type: string): keyof typeof Ionicons.glyphMap {
  const lower = type.toLowerCase();
  if (lower.includes('sharp')) return 'flash-outline';
  if (lower.includes('burn')) return 'flame-outline';
  if (lower.includes('stab')) return 'navigate-outline';
  if (lower.includes('throb')) return 'pulse-outline';
  if (lower.includes('tingl')) return 'sparkles-outline';
  if (lower.includes('numb')) return 'hand-left-outline';
  if (lower.includes('dull')) return 'ellipse-outline';
  return 'medkit-outline';
}

function getFactorIcon(factor: string): keyof typeof Ionicons.glyphMap {
  const lower = factor.toLowerCase();
  if (lower.includes('walk')) return 'walk-outline';
  if (lower.includes('run')) return 'fitness-outline';
  if (lower.includes('stand')) return 'body-outline';
  if (lower.includes('sit')) return 'easel-outline';
  if (lower.includes('stair')) return 'trending-up-outline';
  if (lower.includes('sleep')) return 'bed-outline';
  return 'alert-circle-outline';
}

function formatDurationLabel(duration: string): string {
  if (!duration) return 'Not specified';
  const mapping: Record<string, string> = {
    '1_week': '1 Week',
    '2_weeks': '2 Weeks',
    '1_month': '1 Month',
    '3_months': '3 Months',
    '1_year': '1 Year+',
  };
  if (mapping[duration]) return mapping[duration];
  return duration.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateTime(isoString?: string): string {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

const STATUS_BADGE_MAP: Record<
  string,
  {
    bg: string;
    text: string;
    border: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
  }
> = {
  completed: {
    bg: '#ECFDF5',
    text: '#047857',
    border: '#A7F3D0',
    icon: 'checkmark-circle-outline',
    label: 'Completed',
  },
  approved: {
    bg: '#ECFDF5',
    text: '#059669',
    border: '#A7F3D0',
    icon: 'checkmark-done-circle-outline',
    label: 'Approved',
  },
  reviewed: {
    bg: '#EFF6FF',
    text: '#2563EB',
    border: '#BFDBFE',
    icon: 'eye-outline',
    label: 'Reviewed',
  },
  rejected: {
    bg: '#FEF2F2',
    text: '#DC2626',
    border: '#FECACA',
    icon: 'close-circle-outline',
    label: 'Rejected',
  },
  pending: {
    bg: '#FEF3C7',
    text: '#B45309',
    border: '#FDE68A',
    icon: 'time-outline',
    label: 'Pending',
  },
};

function getStatusBadgeStyle(status?: string | null) {
  const s = (status || 'pending').toLowerCase();
  return STATUS_BADGE_MAP[s] || STATUS_BADGE_MAP.pending;
}

const QUERY_SOURCE_BADGE_MAP: Record<
  PainProfileQuerySource,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  treatment_plan_booking: {
    label: 'Treatment Plan',
    bg: '#F3E8FF',
    text: '#7C3AED',
    border: '#DDD6FE',
    icon: 'medical-outline',
  },
  consultation_booking: {
    label: 'Consultation',
    bg: '#EFF6FF',
    text: '#2563EB',
    border: '#BFDBFE',
    icon: 'calendar-outline',
  },
  ai_assessment: {
    label: 'AI Assessment',
    bg: '#FAF5FF',
    text: '#9333EA',
    border: '#E9D5FF',
    icon: 'sparkles-outline',
  },
  pain_assessment: {
    label: 'Pain Map',
    bg: '#FEF2F2',
    text: '#DC2626',
    border: '#FECACA',
    icon: 'body-outline',
  },
  patient_query: {
    label: 'Pain Query',
    bg: '#ECFDF5',
    text: '#059669',
    border: '#A7F3D0',
    icon: 'chatbubble-ellipses-outline',
  },
};

function getQuerySourceStyle(source: PainProfileQuerySource | string) {
  return (
    QUERY_SOURCE_BADGE_MAP[source as PainProfileQuerySource] ||
    QUERY_SOURCE_BADGE_MAP.patient_query
  );
}

function getRiskBadgeStyle(risk?: string | null) {
  if (risk === 'High') {
    return { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA' };
  }
  if (risk === 'Moderate') {
    return { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A' };
  }
  return { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0' };
}

const QUERY_FILTERS: { id: QueryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'consults', label: 'Consults & Plans' },
  { id: 'ai', label: 'AI Assessments' },
  { id: 'assessments', label: 'Pain Map' },
];

export const OutcomeTracker: React.FC<OutcomeTrackerProps> = ({
  painMaps = [],
  painProfiles = [],
  outcomes = [],
  onDeletePainMap,
  onDeletePainProfile,
  onDeleteOutcome,
  onSwitchToMap,
}) => {
  const [queryFilter, setQueryFilter] = useState<QueryFilter>('all');

  const filteredPainProfiles = painProfiles.filter((item) => {
    if (queryFilter === 'all') return true;
    if (queryFilter === 'consults') {
      return (
        item.query_source === 'consultation_booking' ||
        item.query_source === 'treatment_plan_booking' ||
        item.query_source === 'patient_query'
      );
    }
    if (queryFilter === 'ai') return item.query_source === 'ai_assessment';
    if (queryFilter === 'assessments') return item.query_source === 'pain_assessment';
    return true;
  });

  const confirmDeletePainProfile = (item: PatientPainProfile) => {
    Alert.alert(
      'Delete Pain Query',
      `Are you sure you want to delete "${item.query_title}" from your pain profile?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (onDeletePainProfile && item.id) {
              onDeletePainProfile(item.id);
            }
          },
        },
      ]
    );
  };
  const getDisplayRegionLabel = (item: PatientPainMap): string => {
    if (Array.isArray(item.body_region_label) && item.body_region_label.length > 0) {
      return item.body_region_label.join(', ');
    }
    if (typeof item.body_region_label === 'string' && item.body_region_label) {
      return item.body_region_label;
    }
    if (Array.isArray(item.body_region) && item.body_region.length > 0) {
      return item.body_region.join(', ');
    }
    return String(item.body_region || 'Assessment');
  };

  const confirmDeletePainMap = (item: PatientPainMap) => {
    const label = getDisplayRegionLabel(item);
    Alert.alert(
      'Delete Assessment Record',
      `Are you sure you want to delete this "${label}" pain record from the database?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (onDeletePainMap && item.id) {
              onDeletePainMap(item.id);
            }
          },
        },
      ]
    );
  };

  const confirmDeleteOutcome = (outcomeId: string, title?: string) => {
    Alert.alert(
      'Delete Outcome Record',
      `Delete "${title || 'Doctor Review Record'}" from treatment_outcomes?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (onDeleteOutcome) {
              onDeleteOutcome(outcomeId);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* ── Section 1: Patient Pain Profile Queries (patient_pain_profiles) ── */}
      <View style={[styles.sectionCard, { marginBottom: 14 }]}>
        <View style={styles.outcomesSectionHeader}>
          <View style={styles.titleWithCount}>
            <View style={[styles.historyIconBadge, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
              <Ionicons name="folder-open-outline" size={15} color="#2563EB" />
            </View>
            <Text style={styles.sectionCardTitle}>Pain Profile & Queries</Text>
            <View style={[styles.countPill, { backgroundColor: '#DBEAFE' }]}>
              <Text style={[styles.countPillText, { color: '#1D4ED8' }]}>
                {painProfiles.length}
              </Text>
            </View>
          </View>
        </View>

        {painProfiles.length > 0 && (
          <View style={styles.filterPillsRow}>
            {QUERY_FILTERS.map((f) => {
              const active = queryFilter === f.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => setQueryFilter(f.id)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {filteredPainProfiles.length === 0 ? (
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="chatbubble-ellipses-outline" size={28} color="#94A3B8" />
            </View>
            <Text style={styles.emptyStateTitle}>
              {painProfiles.length === 0
                ? 'No Pain Profile Queries Yet'
                : 'No Matching Queries'}
            </Text>
            <Text style={styles.emptyStateSub}>
              {painProfiles.length === 0
                ? 'Queries generated from your Pain Assessments, AI Assessments, Treatment Plans, and Specialist Consultations appear here.'
                : 'Try switching the filter tab above to view your other saved pain queries.'}
            </Text>
          </View>
        ) : (
          <View style={styles.cardsList}>
            {filteredPainProfiles.map((item) => {
              const sourceStyle = getQuerySourceStyle(item.query_source);
              const statusStyle = getStatusBadgeStyle(item.status);
              const formattedDate = formatDateTime(item.created_at);
              const hasPainScore = typeof item.pain_score === 'number';
              const scoreInfo = hasPainScore ? getScoreBadgeDetails(item.pain_score!) : null;
              const riskStyle = item.ai_risk_level ? getRiskBadgeStyle(item.ai_risk_level) : null;

              return (
                <View key={item.id} style={styles.painMapCard}>
                  {/* Top Bar: Source Pill + Date + Delete */}
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardTopLeft}>
                      <View
                        style={[
                          styles.sourceBadge,
                          {
                            backgroundColor: sourceStyle.bg,
                            borderColor: sourceStyle.border,
                          },
                        ]}
                      >
                        <Ionicons name={sourceStyle.icon} size={11} color={sourceStyle.text} />
                        <Text style={[styles.sourceBadgeText, { color: sourceStyle.text }]}>
                          {sourceStyle.label}
                        </Text>
                      </View>
                      {!!formattedDate && (
                        <Text style={styles.dateText}>{formattedDate}</Text>
                      )}
                    </View>

                    <View style={styles.cardTopRight}>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: statusStyle.bg,
                            borderColor: statusStyle.border,
                          },
                        ]}
                      >
                        <Ionicons name={statusStyle.icon} size={11} color={statusStyle.text} />
                        <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                          {statusStyle.label}
                        </Text>
                      </View>

                      {onDeletePainProfile && item.id && (
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => confirmDeletePainProfile(item)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {/* Query Title & Body */}
                  <View style={{ gap: 4 }}>
                    <Text style={styles.profileQueryTitle}>{item.query_title}</Text>
                    <Text style={styles.profileQueryText}>{item.query_text}</Text>
                  </View>

                  {/* Meta Badges: Selected Plan, Pain Score, Risk Level, Duration, Mode */}
                  <View style={styles.metaRow}>
                    {!!item.selected_plan && (
                      <View style={styles.planTagPill}>
                        <Ionicons name="ribbon-outline" size={11} color="#7C3AED" />
                        <Text style={styles.planTagText}>{item.selected_plan}</Text>
                      </View>
                    )}

                    {scoreInfo && (
                      <View
                        style={[
                          styles.painScoreBadge,
                          {
                            backgroundColor: scoreInfo.badgeBg,
                            borderColor: scoreInfo.borderColor,
                          },
                        ]}
                      >
                        <View
                          style={[styles.scoreDot, { backgroundColor: scoreInfo.dotColor }]}
                        />
                        <Text style={[styles.painScoreText, { color: scoreInfo.textColor }]}>
                          {item.pain_score}/10 {scoreInfo.severity}
                        </Text>
                      </View>
                    )}

                    {riskStyle && item.ai_risk_level && (
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: riskStyle.bg,
                            borderColor: riskStyle.border,
                          },
                        ]}
                      >
                        <Ionicons name="shield-outline" size={11} color={riskStyle.text} />
                        <Text style={[styles.statusBadgeText, { color: riskStyle.text }]}>
                          {item.ai_risk_level} Risk
                        </Text>
                      </View>
                    )}

                    {!!item.duration && (
                      <View style={styles.durationPill}>
                        <Ionicons name="time-outline" size={11} color="#475569" />
                        <Text style={styles.durationPillText}>
                          {formatDurationLabel(item.duration)}
                        </Text>
                      </View>
                    )}

                    {!!item.preferred_mode && (
                      <View style={styles.durationPill}>
                        <Ionicons
                          name={item.preferred_mode === 'video' ? 'videocam-outline' : 'call-outline'}
                          size={11}
                          color="#475569"
                        />
                        <Text style={styles.durationPillText}>
                          {item.preferred_mode === 'video' ? 'Video' : 'Phone'}
                          {item.preferred_slot ? ` • ${item.preferred_slot.split(' ')[0]}` : ''}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Body Regions */}
                  {Array.isArray(item.body_region_labels) && item.body_region_labels.length > 0 && (
                    <View style={styles.regionChipsRow}>
                      {item.body_region_labels.map((lbl, idx) => (
                        <View key={`pr-lbl-${idx}`} style={styles.regionChipPill}>
                          <Ionicons name="body-outline" size={11} color="#DC2626" />
                          <Text style={styles.regionChipPillText}>{lbl}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* AI Clinical Alerts Preview */}
                  {Array.isArray(item.ai_alerts) && item.ai_alerts.length > 0 && (
                    <View style={styles.aiAlertsBox}>
                      <Text style={styles.aiAlertsTitle}>CLINICAL ALERTS</Text>
                      {item.ai_alerts.map((alertItem, idx) => (
                        <Text key={`al-${idx}`} style={styles.aiAlertsItem}>
                          • {alertItem}
                        </Text>
                      ))}
                    </View>
                  )}

                  {/* AI Recommendations Preview */}
                  {Array.isArray(item.ai_recommendations) && item.ai_recommendations.length > 0 && (
                    <View style={styles.aiRecsBox}>
                      <Text style={styles.aiRecsTitle}>AI RECOMMENDATIONS</Text>
                      {item.ai_recommendations.slice(0, 2).map((rec, idx) => (
                        <Text key={`rec-${idx}`} style={styles.aiRecsItem}>
                          • {rec}
                        </Text>
                      ))}
                    </View>
                  )}

                  {/* Doctor Review Notes (if populated) */}
                  {!!item.doctor_notes && item.doctor_notes.trim().length > 0 && (
                    <View style={styles.doctorNotesBox}>
                      <Ionicons name="medkit-outline" size={13} color="#1D4ED8" style={{ marginTop: 1 }} />
                      <View style={{ flex: 1 }}>
                        {!!item.doctor_name && (
                          <Text style={styles.doctorNotesHeader}>{item.doctor_name}</Text>
                        )}
                        <Text style={styles.doctorNotesText}>{item.doctor_notes}</Text>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* ── Main Section: Patient Pain Maps from Database (patient_pain_maps) ── */}
      <View style={styles.sectionCard}>
        <View style={styles.outcomesSectionHeader}>
          <View style={styles.titleWithCount}>
            <View style={styles.historyIconBadge}>
              <Ionicons name="clipboard-outline" size={15} color="#DC2626" />
            </View>
            <Text style={styles.sectionCardTitle}>Pain History</Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{painMaps.length}</Text>
            </View>
          </View>
          {onSwitchToMap && (
            <TouchableOpacity
              style={styles.newAssessmentBtn}
              onPress={onSwitchToMap}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={14} color="#DC2626" />
              <Text style={styles.newAssessmentBtnText}>New</Text>
            </TouchableOpacity>
          )}
        </View>

        {painMaps.length === 0 ? (
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="bandage-outline" size={32} color="#94A3B8" />
            </View>
            <Text style={styles.emptyStateTitle}>No Pain Assessments Recorded</Text>
            <Text style={styles.emptyStateSub}>
              Assessments logged on the interactive body map are stored in your database (patient_pain_maps) and will appear here.
            </Text>
            {onSwitchToMap && (
              <TouchableOpacity
                style={styles.emptyActionButton}
                onPress={onSwitchToMap}
                activeOpacity={0.8}
              >
                <Ionicons name="body-outline" size={15} color="#FFFFFF" />
                <Text style={styles.emptyActionButtonText}>Open Pain Map</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.cardsList}>
            {painMaps.map((item) => {
              const scoreInfo = getScoreBadgeDetails(item.pain_score);
              const statusStyle = getStatusBadgeStyle(item.status);
              const formattedDate = formatDateTime(item.created_at);
              const formattedDuration = formatDurationLabel(item.duration);

              const regionLabels: string[] = Array.isArray(item.body_region_label)
                ? item.body_region_label
                : item.body_region_label
                ? [item.body_region_label]
                : [];

              return (
                <View key={item.id} style={styles.painMapCard}>
                  {/* Top Bar: Date on Left, Score Badge & Delete on Right */}
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardTopLeft}>
                      {!!formattedDate && (
                        <View style={styles.dateBadge}>
                          <Ionicons name="calendar-outline" size={12} color="#64748B" />
                          <Text style={styles.dateText}>{formattedDate}</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.cardTopRight}>
                      <View
                        style={[
                          styles.painScoreBadge,
                          {
                            backgroundColor: scoreInfo.badgeBg,
                            borderColor: scoreInfo.borderColor,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.scoreDot,
                            { backgroundColor: scoreInfo.dotColor },
                          ]}
                        />
                        <Text
                          style={[
                            styles.painScoreText,
                            { color: scoreInfo.textColor },
                          ]}
                        >
                          {item.pain_score}/10 {scoreInfo.severity}
                        </Text>
                      </View>

                      {onDeletePainMap && item.id && (
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => confirmDeletePainMap(item)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {/* Next Line: Status & Duration Pills */}
                  <View style={styles.metaRow}>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: statusStyle.bg,
                          borderColor: statusStyle.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={statusStyle.icon}
                        size={12}
                        color={statusStyle.text}
                      />
                      <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                        Status: {statusStyle.label}
                      </Text>
                    </View>

                    <View style={styles.durationPill}>
                      <Ionicons name="time-outline" size={12} color="#475569" />
                      <Text style={styles.durationPillText}>Duration: {formattedDuration}</Text>
                    </View>
                  </View>

                  {/* Body Regions Section (Full Card Width) */}
                  <View style={styles.regionsContainer}>
                    <View style={styles.regionsHeaderLeft}>
                      <Ionicons name="fitness-outline" size={13} color="#DC2626" />
                      <Text style={styles.regionsSectionTitle}>
                        TARGETED {regionLabels.length > 1 ? `AREAS (${regionLabels.length})` : 'AREA'}
                      </Text>
                    </View>

                    {/* Region Chips (Full Width Wrap, never cramped) */}
                    <View style={styles.regionChipsRow}>
                      {regionLabels.map((lbl, idx) => (
                        <View key={`lbl-${idx}`} style={styles.regionChipPill}>
                          <Ionicons name="body-outline" size={12} color="#DC2626" />
                          <Text style={styles.regionChipPillText}>{lbl}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* Pain Characteristics / Sensation (if any) */}
                  {Array.isArray(item.pain_type) && item.pain_type.length > 0 && (
                    <View style={styles.chipsSection}>
                      <Text style={styles.chipsSectionTitle}>PAIN SENSATION</Text>
                      <View style={styles.chipsRow}>
                        {item.pain_type.map((t, idx) => (
                          <View key={`pt-${idx}`} style={styles.chipPill}>
                            <Ionicons
                              name={getPainTypeIcon(t)}
                              size={11}
                              color="#DC2626"
                            />
                            <Text style={styles.chipPillText}>{t}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* Aggravating Factors / Triggers (if any) */}
                  {Array.isArray(item.aggravating_factors) &&
                    item.aggravating_factors.length > 0 && (
                      <View style={styles.chipsSection}>
                        <Text style={styles.chipsSectionTitle}>
                          AGGRAVATING FACTORS & TRIGGERS
                        </Text>
                        <View style={styles.chipsRow}>
                          {item.aggravating_factors.map((f, idx) => (
                            <View key={`af-${idx}`} style={styles.factorChipPill}>
                              <Ionicons
                                name={getFactorIcon(f)}
                                size={11}
                                color="#D97706"
                              />
                              <Text style={styles.factorChipPillText}>
                                {f.replace(/_/g, ' ').replace(/\b\w/g, (c) =>
                                  c.toUpperCase()
                                )}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    )}

                  {/* Notes Callout Box (if any) */}
                  {!!item.notes && item.notes.trim().length > 0 && (
                    <View style={styles.notesBox}>
                      <Ionicons
                        name="document-text-outline"
                        size={13}
                        color="#475569"
                        style={{ marginTop: 1 }}
                      />
                      <Text style={styles.notesText}>{item.notes}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* ── Secondary Section: Doctor Treatment Outcomes (treatment_outcomes) ── */}
      {outcomes.length > 0 && (
        <View style={[styles.sectionCard, { marginTop: 14 }]}>
          <View style={styles.outcomesSectionHeader}>
            <View style={styles.titleWithCount}>
              <Ionicons name="medkit-outline" size={16} color="#2563EB" />
              <Text style={styles.sectionCardTitle}>
                Doctor Evaluations & Treatments
              </Text>
              <View style={[styles.countPill, { backgroundColor: '#EFF6FF' }]}>
                <Text style={[styles.countPillText, { color: '#2563EB' }]}>
                  {outcomes.length}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.cardsList}>
            {outcomes.map((item, idx) => {
              const hasScore =
                item.after_treatment_pain_score !== undefined &&
                item.after_treatment_pain_score !== null;
              const scoreVal = item.after_treatment_pain_score ?? 0;
              const scoreColor = !hasScore
                ? '#64748B'
                : scoreVal <= 3
                ? '#10B981'
                : scoreVal <= 6
                ? '#F59E0B'
                : '#EF4444';

              return (
                <View
                  key={item.id || `to-${idx}`}
                  style={styles.treatmentOutcomeCard}
                >
                  <View style={styles.toHeaderRow}>
                    <View style={styles.toTitleBox}>
                      <Ionicons
                        name={
                          item.treatment_given
                            ? 'shield-checkmark'
                            : 'time-outline'
                        }
                        size={15}
                        color={item.treatment_given ? '#2563EB' : '#64748B'}
                      />
                      <Text style={styles.toTreatmentTitle} numberOfLines={2}>
                        {item.treatment_given || 'Pending Doctor Review'}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <View
                        style={[
                          styles.toScoreBadge,
                          { backgroundColor: scoreColor },
                        ]}
                      >
                        <Text style={styles.toScoreBadgeText}>
                          {hasScore
                            ? `After: ${scoreVal}/10`
                            : 'Pending Review'}
                        </Text>
                      </View>
                      {onDeleteOutcome && item.id && (
                        <TouchableOpacity
                          onPress={() =>
                            confirmDeleteOutcome(
                              item.id!,
                              item.treatment_given
                            )
                          }
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          activeOpacity={0.7}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={16}
                            color="#94A3B8"
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  <View style={styles.toDetailsRow}>
                    <View style={styles.toMetaPill}>
                      <Ionicons
                        name="time-outline"
                        size={12}
                        color="#64748B"
                      />
                      <Text style={styles.toMetaText}>
                        Timeline:{' '}
                        {item.pain_reduction_timeline || 'Awaiting Review'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  sectionCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  outcomesSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleWithCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B',
  },
  countPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  countPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#DC2626',
  },
  newAssessmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  newAssessmentBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  emptyStateContainer: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyStateTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 4,
  },
  emptyStateSub: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 14,
    maxWidth: 260,
  },
  emptyActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  emptyActionButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  cardsList: {
    gap: 12,
  },
  painMapCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cardTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  painScoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  scoreDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  painScoreText: {
    fontSize: 10,
    fontWeight: '800',
  },
  deleteBtn: {
    padding: 4,
    marginLeft: 2,
  },
  regionsContainer: {
    gap: 6,
  },
  regionsHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  regionsSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  durationPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  regionChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  regionChipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  regionChipPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991B1B',
  },
  chipsSection: {
    gap: 4,
  },
  chipsSectionTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  chipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  chipPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B91C1C',
  },
  factorChipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  factorChipPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 3,
    borderLeftColor: '#CBD5E1',
    borderRadius: 6,
    padding: 8,
  },
  notesText: {
    flex: 1,
    fontSize: 11,
    color: '#334155',
    lineHeight: 15,
  },
  treatmentOutcomeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  toHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  toTitleBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toTreatmentTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  toScoreBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  toScoreBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  toDetailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  toMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  toMetaText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  filterPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterPillActive: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  sourceBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  profileQueryTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  profileQueryText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  planTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  planTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6D28D9',
  },
  aiAlertsBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 8,
    gap: 3,
  },
  aiAlertsTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#991B1B',
    letterSpacing: 0.5,
  },
  aiAlertsItem: {
    fontSize: 11,
    color: '#7F1D1D',
    lineHeight: 15,
  },
  aiRecsBox: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 8,
    padding: 8,
    gap: 3,
  },
  aiRecsTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.5,
  },
  aiRecsItem: {
    fontSize: 11,
    color: '#115E59',
    lineHeight: 15,
  },
  doctorNotesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
    borderRadius: 6,
    padding: 8,
  },
  doctorNotesHeader: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1E40AF',
    marginBottom: 2,
  },
  doctorNotesText: {
    fontSize: 11,
    color: '#1E3A8A',
    lineHeight: 15,
  },
});
