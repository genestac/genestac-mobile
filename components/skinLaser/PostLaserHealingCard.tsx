// components/skinLaser/PostLaserHealingCard.tsx
// Post-Laser Healing & Recovery Tracker: 7-Day Timeline & Clinical Do's & Don'ts Checklist

import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  LayoutAnimation,
  UIManager,
} from "react-native";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import {
  LaserSession,
  ChecklistItem,
  HealingDayInfo,
  LaserTreatmentType,
  LaserProtocolMeta,
  getHealingTimelineForLaser,
  getLaserProtocolMeta,
  getAvailableLaserProtocols,
  getAllClinicalProtocols,
  ClinicalProtocolRecord,
  DEFAULT_PROTOCOL_IDS,
  fetchClinicalProtocolsFromDb,
  PatientSkinPlan,
} from "@/lib/skinLaser";

function getShortDowntime(downtime?: string): string {
  if (!downtime) return "Minimal";
  if (downtime.includes("5–7") || downtime.includes("5-7")) return "5–7d";
  if (downtime.includes("24")) return "<24h";
  if (downtime.includes("2–4") || downtime.includes("2-4")) return "2–4h";
  if (downtime.includes("1–2") || downtime.includes("1-2")) return "1–2d";
  if (downtime.includes("2–3") || downtime.includes("2-3")) return "2–3d";
  const parts = downtime.split(" ");
  return `${parts[0] || ""} ${parts[1] || ""}`.trim();
}

interface PostLaserHealingCardProps {
  session: LaserSession;
  checklists: ChecklistItem[];
  onUpdateSession: (updated: Partial<LaserSession>) => void;
  onToggleChecklist: (id: string) => void;
  onResetSession: (
    laserType: LaserTreatmentType,
    sessionDate?: string,
    notes?: string,
  ) => void;
  patientSkinPlan?: PatientSkinPlan | null;
  onSelectProgramAndBook?: (programName: string) => void | Promise<void>;
  onResetPlanState?: () => void;
  onCompletePlan?: () => void;
}

export const PostLaserHealingCard: React.FC<PostLaserHealingCardProps> = ({
  session,
  checklists,
  onUpdateSession,
  onToggleChecklist,
  onResetSession,
  patientSkinPlan,
  onSelectProgramAndBook,
  onResetPlanState,
  onCompletePlan,
}) => {
  const insets = useSafeAreaInsets();
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(
    session.currentDay || 1,
  );
  const [checklistTab, setChecklistTab] = useState<"do" | "dont">("do");
  const [showNewSessionModal, setShowNewSessionModal] =
    useState<boolean>(false);
  const [selectedLaserType, setSelectedLaserType] =
    useState<LaserTreatmentType>(
      session.laserType || "CO2 Fractional Resurfacing",
    );
  const [isProtocolDropdownOpen, setIsProtocolDropdownOpen] =
    useState<boolean>(false);
  const [protocolsSyncTick, setProtocolsSyncTick] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Sync clinical protocols dynamically from Supabase database
  useEffect(() => {
    fetchClinicalProtocolsFromDb().then(() => {
      setProtocolsSyncTick((prev) => prev + 1);
    });
  }, []);

  const availableLaserTypes = getAvailableLaserProtocols();

  // Clinical Protocols from Database Table (clinical_skin_protocols)
  const clinicalProtocols = getAllClinicalProtocols();
  const [selectedProtocolId, setSelectedProtocolId] = useState<string>(
    clinicalProtocols[0]?.id || DEFAULT_PROTOCOL_IDS["CO2 Fractional Resurfacing"]
  );

  const isApproved =
    patientSkinPlan?.status === "approved" && !!patientSkinPlan.assigned_protocol;
  const isPending = patientSkinPlan?.status === "pending";
  const isRejected = patientSkinPlan?.status === "rejected";

  const selectedProtocol =
    clinicalProtocols.find((p) => p.id === selectedProtocolId) ||
    clinicalProtocols[0];

  // Dynamic protocol timelines & metadata (queried live from Supabase or cached)
  const timelineDays = getHealingTimelineForLaser(session.laserType);
  const protocolMeta = getLaserProtocolMeta(session.laserType);
  const selectedProtocolMeta = getLaserProtocolMeta(selectedLaserType);

  // Protocols to display: Show 2 by default, or all when dropdown is open.
  // When collapsed, always ensure the currently selected protocol is visible in the top 2.
  const displayedProtocols = useMemo(() => {
    if (isProtocolDropdownOpen) {
      return availableLaserTypes;
    }
    const isSelectedInTopTwo =
      availableLaserTypes.indexOf(selectedLaserType) < 2;
    if (isSelectedInTopTwo) {
      return availableLaserTypes.slice(0, 2);
    }
    return [
      selectedLaserType,
      availableLaserTypes[0],
    ];
  }, [isProtocolDropdownOpen, selectedLaserType, availableLaserTypes, protocolsSyncTick]);

  const [treatmentNotes, setTreatmentNotes] = useState<string>(
    session.notes || protocolMeta.defaultNote,
  );

  // Find info for selected day from current session's timeline
  const currentDayInfo: HealingDayInfo =
    timelineDays.find((d) => d.day === selectedDayNumber) || timelineDays[0];

  const filteredChecklists = checklists.filter((c) => c.type === checklistTab);
  const doCount = checklists.filter(
    (c) => c.type === "do" && c.completed,
  ).length;
  const doTotal = checklists.filter((c) => c.type === "do").length;
  const dontCount = checklists.filter(
    (c) => c.type === "dont" && c.completed,
  ).length;
  const dontTotal = checklists.filter((c) => c.type === "dont").length;

  // Sync state whenever session prop changes
  useEffect(() => {
    if (session.laserType) {
      setSelectedLaserType(session.laserType);
    }
    if (session.currentDay) {
      setSelectedDayNumber(session.currentDay);
    }
    if (session.notes) {
      setTreatmentNotes(session.notes);
    }
  }, [session.laserType, session.currentDay, session.notes]);

  const handleOpenNewSessionModal = () => {
    setSelectedLaserType(session.laserType || "CO2 Fractional Resurfacing");
    const currentMeta = getLaserProtocolMeta(session.laserType);
    setTreatmentNotes(session.notes || currentMeta.defaultNote);
    setIsProtocolDropdownOpen(false);
    setShowNewSessionModal(true);
  };

  const handleStartSession = () => {
    const newNotes = treatmentNotes.trim() || selectedProtocolMeta.defaultNote;
    // Single atomic call to switch protocol, reset timeline to day 1, and load tailored checklist
    onResetSession(selectedLaserType, new Date().toISOString(), newNotes);
    setSelectedDayNumber(1);
    setIsProtocolDropdownOpen(false);
    setShowNewSessionModal(false);
    const newTimeline = getHealingTimelineForLaser(selectedLaserType);
    Alert.alert(
      "Laser Protocol Initiated",
      `Active protocol started for ${selectedLaserType}. Day 1 (${newTimeline[0]?.shortLabel || "Care"}) protocol is now active.`,
    );
  };

  return (
    <View style={styles.cardContainer}>
      {/* ── CARD HEADER ── */}
      <View style={styles.headerRow}>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: isApproved ? protocolMeta.bgTint : "#FFE4E6" },
            ]}
          >
            <Ionicons
              name="sparkles"
              size={17}
              color={isApproved ? protocolMeta.themeColor : "#E11D48"}
            />
          </View>
          <View style={styles.titleWrap}>
            <Text
              style={[
                styles.cardSuperTitle,
                { color: isApproved ? protocolMeta.themeColor : "#E11D48" },
              ]}
              numberOfLines={1}
            >
              AESTHETIC DERMATOLOGY
            </Text>
          </View>
        </View>

        {isApproved ? (
          <View style={styles.rxBadge}>
            <Ionicons name="shield-checkmark" size={13} color="#059669" />
            <Text style={styles.rxBadgeText}>Doctor Prescribed</Text>
          </View>
        ) : isPending ? (
          <View style={styles.pendingBadge}>
            <Ionicons name="time" size={13} color="#D97706" />
            <Text style={styles.pendingBadgeText}>Pending Doctor Review</Text>
          </View>
        ) : isRejected ? (
          <View style={styles.rejectedBadge}>
            <Ionicons name="close-circle" size={13} color="#E11D48" />
            <Text style={styles.rejectedBadgeText}>Not Recommended</Text>
          </View>
        ) : null}
      </View>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* STATE A: NO PROTOCOL SELECTED / INTAKE SELECTOR                     */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {!isApproved && !isPending && !isRejected && (
        <View style={styles.programSelectionSection}>
          <View style={styles.intakeHeaderRow}>
            <View style={styles.intakeBadge}>
              <Ionicons name="sparkles" size={11} color="#0284C7" />
              <Text style={styles.intakeBadgeText}>SELECT CLINICAL PROTOCOL</Text>
            </View>
          </View>

          {/* Compact 2-Column Clinical Protocol Cards */}
          <View style={styles.programsGrid}>
            {clinicalProtocols.map((protocol) => {
              const isSelected = selectedProtocolId === protocol.id;
              const meta = protocol.meta;
              return (
                <TouchableOpacity
                  key={protocol.id}
                  style={[
                    styles.compactCard,
                    isSelected && {
                      borderColor: meta.themeColor,
                      backgroundColor: meta.bgTint,
                    },
                  ]}
                  onPress={() => setSelectedProtocolId(protocol.id)}
                  activeOpacity={0.8}
                >
                  <View style={styles.compactCardHeader}>
                    <Ionicons
                      name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                      size={16}
                      color={isSelected ? meta.themeColor : "#94A3B8"}
                    />
                    <View
                      style={[
                        styles.compactDowntimeBadge,
                        { backgroundColor: isSelected ? "#FFFFFF" : "#F1F5F9" },
                      ]}
                    >
                      <Text
                        style={[
                          styles.compactDowntimeText,
                          { color: isSelected ? meta.themeColor : "#64748B" },
                        ]}
                      >
                        {getShortDowntime(meta.downtime)}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.compactCardTitle,
                      isSelected && { color: meta.themeColor, fontWeight: "700" },
                    ]}
                    numberOfLines={2}
                  >
                    {meta.type}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Selected Protocol Summary */}
          {selectedProtocol && (
            <View style={styles.selectedProtocolMiniSummary}>
              <Ionicons name="shield-checkmark" size={13} color={selectedProtocol.meta.themeColor} />
              <Text style={styles.selectedProtocolMiniText} numberOfLines={1}>
                <Text style={{ fontWeight: "700", color: selectedProtocol.meta.themeColor }}>
                  {selectedProtocol.meta.type}
                </Text>
                {" • "}
                {selectedProtocol.meta.category || "Clinical Protocol"}
              </Text>
            </View>
          )}

          {/* Primary Action Button */}
          <TouchableOpacity
            style={[
              styles.bookCheckupBtn,
              selectedProtocol && {
                backgroundColor: selectedProtocol.meta.themeColor,
              },
            ]}
            disabled={isSubmitting}
            onPress={async () => {
              if (onSelectProgramAndBook && selectedProtocol && !isSubmitting) {
                try {
                  setIsSubmitting(true);
                  await onSelectProgramAndBook(selectedProtocol.meta.type);
                } finally {
                  setIsSubmitting(false);
                }
              }
            }}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                <Text style={styles.bookCheckupBtnText}>
                  Click to Continue
                </Text>
                <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* STATE B: CONSULTATION BOOKED / PENDING DOCTOR REVIEW                */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isPending && (
        <View style={styles.awaitingSection}>
          {/* Success Callout Banner */}
          <View style={styles.successCalloutBanner}>
            <Ionicons name="checkmark-circle" size={22} color="#059669" />
            <View style={{ flex: 1 }}>
              <Text style={styles.successCalloutTitle}>Program Selected Successfully</Text>
              <Text style={styles.successCalloutSub}>
                Our team will contact you soon.
              </Text>
            </View>
          </View>

          <View style={styles.awaitingBanner}>
            <View style={styles.awaitingStatusBadge}>
              <View style={styles.amberDot} />
              <Text style={styles.awaitingStatusText}>PENDING DOCTOR REVIEW</Text>
            </View>
            <Text style={styles.awaitingProgramName}>
              {patientSkinPlan?.program_name || selectedProtocol?.meta.type || "Clinical Protocol"}
            </Text>
            <Text style={styles.awaitingDesc}>
              Program selected successfully. Our team will contact you soon. Clinical laser protocols remain locked until your dermatologist evaluates your barrier health and completes the review.
            </Text>
          </View>

          {/* Clinical Checkup Milestones */}
          <View style={styles.reviewFlowCard}>
            <View style={styles.flowStepRow}>
              <View style={styles.flowStepIconCircleDone}>
                <Ionicons name="checkmark" size={14} color="#059669" />
              </View>
              <View style={styles.flowStepTextWrap}>
                <Text style={styles.flowStepTitle}>Program Selected Successfully</Text>
                <Text style={styles.flowStepSub}>
                  {patientSkinPlan?.program_name || selectedProtocol?.meta.type || "Clinical Protocol"} • Our team will contact you soon
                </Text>
              </View>
            </View>

            <View style={styles.flowStepLine} />

            <View style={styles.flowStepRow}>
              <View style={styles.flowStepIconCircleActive}>
                <Ionicons name="medical" size={14} color="#D97706" />
              </View>
              <View style={styles.flowStepTextWrap}>
                <Text style={[styles.flowStepTitle, { color: "#D97706" }]}>
                  Clinical Checkup & Skin Barrier Evaluation
                </Text>
                <Text style={styles.flowStepSub}>
                  Doctor reviews skin phototype, melanin depth & tissue tolerance
                </Text>
              </View>
            </View>

            <View style={styles.flowStepLine} />

            <View style={styles.flowStepRow}>
              <View style={styles.flowStepIconCirclePending}>
                <Ionicons name="lock-closed" size={13} color="#94A3B8" />
              </View>
              <View style={styles.flowStepTextWrap}>
                <Text style={styles.flowStepTitlePending}>Prescription & 7-Day Protocol Unlock</Text>
                <Text style={styles.flowStepSub}>
                  Your prescribed laser protocol & recovery steps will automatically appear here once doctor review is completed
                </Text>
              </View>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.awaitingActionsRow}>
            <TouchableOpacity
              style={[styles.changeProgBtn, { flex: 1, justifyContent: "center" }]}
              onPress={onResetPlanState}
              activeOpacity={0.8}
            >
              <Ionicons name="swap-horizontal" size={14} color="#64748B" />
              <Text style={styles.changeProgBtnText}>Change Program</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* STATE C: DOCTOR REVIEWED — REJECTED / NOT RECOMMENDED              */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isRejected && (
        <View style={styles.rejectedSection}>
          <View style={styles.rejectedBanner}>
            <View style={styles.rejectedStatusBadge}>
              <Ionicons name="close-circle" size={13} color="#E11D48" />
              <Text style={styles.rejectedStatusText}>REVIEW COMPLETED — NOT RECOMMENDED</Text>
            </View>
            <Text style={styles.rejectedProgramName}>
              {patientSkinPlan?.program_name || selectedProtocol?.meta.type || "Clinical Protocol"}
            </Text>
            <Text style={styles.rejectedDesc}>
              Following your clinical evaluation, our dermatologist determined that laser treatment is currently contraindicated for your skin barrier condition.
            </Text>

            {patientSkinPlan?.doctor_notes && (
              <View style={styles.rejectedNotesBox}>
                <View style={styles.rejectedNotesHeader}>
                  <Ionicons name="medical" size={13} color="#E11D48" />
                  <Text style={styles.rejectedNotesLabel}>
                    {patientSkinPlan.doctor_name || "Doctor"} Clinical Evaluation:
                  </Text>
                </View>
                <Text style={styles.rejectedNotesText}>
                  {patientSkinPlan.doctor_notes}
                </Text>
              </View>
            )}
          </View>

          {/* Action Buttons */}
          <View style={styles.rejectedActionsRow}>
            <TouchableOpacity
              style={styles.rejectedResetBtn}
              onPress={onResetPlanState}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={14} color="#FFFFFF" />
              <Text style={styles.rejectedResetBtnText}>Select Another Program</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.rejectedConsultBtn}
              onPress={() => router.push("/(app)/consultation" as any)}
              activeOpacity={0.8}
            >
              <Ionicons name="calendar-outline" size={14} color="#E11D48" />
              <Text style={styles.rejectedConsultBtnText}>Consultation</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* STATE D: DOCTOR APPROVED — SHOW PRESCRIBED PROTOCOL ONLY          */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isApproved && (
        <View style={styles.approvedSection}>
          {/* Doctor Prescription Header Card */}
          <View style={styles.rxCard}>
            <View style={styles.rxCardHeader}>
              <View style={styles.rxDoctorInfo}>
                <View style={styles.rxStethCircle}>
                  <Ionicons name="medical" size={16} color="#059669" />
                </View>
                <View>
                  <Text style={styles.rxProgramTag}>
                    Program: {patientSkinPlan?.program_name || "Lasers and skin tightening"}
                  </Text>
                </View>
              </View>
              <View style={styles.rxVerifiedBadge}>
                <Ionicons name="checkmark-circle" size={13} color="#059669" />
                <Text style={styles.rxVerifiedText}>DOCTOR APPROVED</Text>
              </View>
            </View>

            {patientSkinPlan?.doctor_notes && (
              <View style={styles.rxNotesBox}>
                <Text style={styles.rxNotesLabel}>PHYSICIAN CLINICAL INSTRUCTION:</Text>
                <Text style={styles.rxNotesText}>{patientSkinPlan.doctor_notes}</Text>
              </View>
            )}
          </View>

      {/* ── ACTIVE SESSION BANNER ── */}
      <View style={styles.sessionBanner}>
        <View style={styles.sessionBannerLeft}>
          <View
            style={[
              styles.pulseDot,
              { backgroundColor: protocolMeta.themeColor },
            ]}
          />
          <View>
            <Text style={styles.sessionTypeLabel}>{session.laserType}</Text>
            
          </View>
        </View>
        <View
          style={[
            styles.dayBadge,
            { backgroundColor: protocolMeta.themeColor },
          ]}
        >
          <Text style={styles.dayBadgeText}>DAY {session.currentDay}</Text>
        </View>
      </View>

      {/* ── 7-DAY HEALING TIMELINE STEPPER ── */}
      <Text style={styles.sectionMiniLabel}>7-DAY HEALING PROGRESSION</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.timelineScroller}
      >
        {timelineDays.map((dayItem) => {
          const isSelected = selectedDayNumber === dayItem.day;
          const isPast = dayItem.day < session.currentDay;
          const isCurrent = dayItem.day === session.currentDay;

          return (
            <TouchableOpacity
              key={`day-${dayItem.day}`}
              style={[
                styles.dayPill,
                isSelected && styles.dayPillSelected,
                isCurrent && !isSelected && styles.dayPillCurrent,
              ]}
              onPress={() => {
                setSelectedDayNumber(dayItem.day);
                onUpdateSession({ currentDay: dayItem.day });
              }}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.dayIconCircle,
                  { backgroundColor: isSelected ? "#FFFFFF" : dayItem.bgTint },
                ]}
              >
                <Ionicons
                  name={dayItem.icon as any}
                  size={14}
                  color={dayItem.themeColor}
                />
              </View>
              <Text
                style={[
                  styles.dayPillDayText,
                  isSelected && styles.dayPillTextSelected,
                ]}
              >
                Day {dayItem.day}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.dayPillStageText,
                  isSelected && styles.dayPillStageTextSelected,
                ]}
              >
                {dayItem.shortLabel ||
                  dayItem.stageName.split(":")[1]?.trim() ||
                  `Day ${dayItem.day}`}
              </Text>

              {isCurrent && <View style={styles.activePillDot} />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ── SELECTED DAY CLINICAL DETAIL CARD ── */}
      <View
        style={[
          styles.stageDetailCard,
          {
            backgroundColor: currentDayInfo.bgTint,
            borderColor: currentDayInfo.themeColor + "35",
          },
        ]}
      >
        <View style={styles.stageDetailHeader}>
          <View style={styles.stageTagWrap}>
            <View
              style={[
                styles.stageNumberPill,
                { backgroundColor: currentDayInfo.themeColor },
              ]}
            >
              <Text style={styles.stageNumberText}>
                DAY {currentDayInfo.day}
              </Text>
            </View>
            <Text
              style={[
                styles.stageHeading,
                { color: currentDayInfo.themeColor },
              ]}
            >
              {currentDayInfo.headline}
            </Text>
          </View>
        </View>

        {/* Expected Symptoms */}
        <Text style={styles.bulletCategoryTitle}>
          Expected Skin Sensations:
        </Text>
        {currentDayInfo.expectedSymptoms.map((symptom, idx) => (
          <View key={`sym-${idx}`} style={styles.bulletRow}>
            <Ionicons
              name="alert-circle-outline"
              size={14}
              color={currentDayInfo.themeColor}
            />
            <Text style={styles.bulletText}>{symptom}</Text>
          </View>
        ))}

        {/* Care Instructions */}
        <Text style={[styles.bulletCategoryTitle, { marginTop: 10 }]}>
          Dermatology Care Protocol:
        </Text>
        {currentDayInfo.careInstructions.map((instruction, idx) => (
          <View key={`care-${idx}`} style={styles.bulletRow}>
            <Ionicons name="checkmark-done" size={14} color="#059669" />
            <Text style={styles.bulletText}>{instruction}</Text>
          </View>
        ))}

        {/* Day 7 Complete Protocol Action */}
        {selectedDayNumber === 7 && onCompletePlan && (
          <TouchableOpacity
            style={styles.completeProtocolButton}
            onPress={onCompletePlan}
            activeOpacity={0.85}
          >
            <Ionicons name="ribbon-outline" size={17} color="#FFFFFF" />
            <Text style={styles.completeProtocolButtonText}>
              Mark 7-Day Protocol Completed & Save to History
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── DO'S & DON'TS CLINICAL CHECKLIST ── */}
      <View style={styles.checklistSection}>
        <View style={styles.checklistHeader}>
          <Text style={styles.sectionMiniLabel}>COMPLIANCE CHECKLIST</Text>
          <Text style={styles.checklistTitle}>Laser Healing Guidance</Text>

          {/* Toggle Do's vs Don'ts on next line */}
          <View style={styles.checklistTabContainer}>
            <TouchableOpacity
              style={[
                styles.checklistTab,
                checklistTab === "do" && styles.checklistTabActiveDo,
              ]}
              onPress={() => setChecklistTab("do")}
              activeOpacity={0.8}
            >
              <Ionicons
                name="checkmark-circle"
                size={14}
                color={checklistTab === "do" ? "#FFFFFF" : "#059669"}
              />
              <Text
                style={[
                  styles.checklistTabText,
                  checklistTab === "do" && styles.checklistTabTextActive,
                ]}
              >
                Do's ({doCount}/{doTotal})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.checklistTab,
                checklistTab === "dont" && styles.checklistTabActiveDont,
              ]}
              onPress={() => setChecklistTab("dont")}
              activeOpacity={0.8}
            >
              <Ionicons
                name="close-circle"
                size={14}
                color={checklistTab === "dont" ? "#FFFFFF" : "#E11D48"}
              />
              <Text
                style={[
                  styles.checklistTabText,
                  checklistTab === "dont" && styles.checklistTabTextActive,
                ]}
              >
                Don'ts ({dontCount}/{dontTotal})
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Checklist Items */}
        <View style={styles.checklistItemsList}>
          {filteredChecklists.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.checkItemCard,
                item.completed && styles.checkItemCardCompleted,
              ]}
              onPress={() => onToggleChecklist(item.id)}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.checkboxCircle,
                  item.completed &&
                    (item.type === "do"
                      ? styles.checkboxCircleDone
                      : styles.checkboxCircleDontDone),
                ]}
              >
                {item.completed && (
                  <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                )}
              </View>

              <View style={styles.checkTextWrap}>
                <View style={styles.checkTopRow}>
                  <Text
                    style={[
                      styles.checkItemTitle,
                      item.completed && styles.checkItemTitleDone,
                    ]}
                  >
                    {item.title}
                  </Text>
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryBadgeText}>
                      {item.category}
                    </Text>
                  </View>
                </View>
                <Text style={styles.checkItemDesc}>{item.desc}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Action buttons below approved plan */}
      <View style={styles.postApprovedRow}>
        <TouchableOpacity
          style={styles.requestReviewBtn}
          onPress={() =>
            router.push({
              pathname: "/(app)/consultation",
              params: {
                category: "Skin Laser Treatment",
                plan: "Follow-up Checkup",
              },
            } as any)
          }
          activeOpacity={0.8}
        >
          <Ionicons name="calendar-outline" size={14} color="#0284C7" />
          <Text style={styles.requestReviewBtnText}>
            Request Follow-up Consultation
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.resetPlanBtn}
          onPress={onResetPlanState}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={13} color="#64748B" />
          <Text style={styles.resetPlanBtnText}>Switch Program</Text>
        </TouchableOpacity>
      </View>
    </View>
  )}

      {/* ── NEW SESSION MODAL ── */}
      <Modal
        visible={showNewSessionModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowNewSessionModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => {
              setShowNewSessionModal(false);
              setIsProtocolDropdownOpen(false);
            }}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom + 16, 28) },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="sparkles" size={18} color="#E11D48" />
                <View>
                  <Text style={styles.modalTitle}>Select Laser Protocol</Text>
                  <Text style={styles.modalSubHeader}>
                    Currently Active:{" "}
                    <Text
                      style={{
                        fontWeight: "800",
                        color: protocolMeta.themeColor,
                      }}
                    >
                      {session.laserType}
                    </Text>
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setShowNewSessionModal(false);
                  setIsProtocolDropdownOpen(false);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 420 }}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <View style={styles.protocolSectionHeader}>
                <Text style={styles.modalFieldLabel}>
                  Select Clinical Treatment Protocol
                </Text>
                <Text style={styles.protocolCountTag}>
                  {isProtocolDropdownOpen
                    ? `All (${availableLaserTypes.length})`
                    : `Showing 2 of ${availableLaserTypes.length}`}
                </Text>
              </View>

              {displayedProtocols.map((type) => {
                const isSelected = selectedLaserType === type;
                const meta = getLaserProtocolMeta(type);
                return (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.typeSelectorRow,
                      isSelected && {
                        backgroundColor: meta.bgTint,
                        borderColor: meta.themeColor,
                      },
                    ]}
                    onPress={() => {
                      setSelectedLaserType(type);
                      setTreatmentNotes(meta.defaultNote);
                      if (isProtocolDropdownOpen) {
                        try {
                          LayoutAnimation.configureNext(
                            LayoutAnimation.Presets.easeInEaseOut,
                          );
                        } catch (e) {}
                        setIsProtocolDropdownOpen(false);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={isSelected ? "radio-button-on" : "radio-button-off"}
                      size={18}
                      color={isSelected ? meta.themeColor : "#94A3B8"}
                    />
                    <View style={{ flex: 1, marginLeft: 8 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <Text
                          style={[
                            styles.typeSelectorText,
                            isSelected && {
                              color: meta.themeColor,
                              fontWeight: "800",
                            },
                          ]}
                        >
                          {type}
                        </Text>
                        <View
                          style={[
                            styles.modalDowntimeTag,
                            {
                              backgroundColor: isSelected
                                ? meta.themeColor + "18"
                                : "#F1F5F9",
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.modalDowntimeText,
                              {
                                color: isSelected ? meta.themeColor : "#64748B",
                              },
                            ]}
                          >
                            {meta.downtime.split(" ")[0]}{" "}
                            {meta.downtime.split(" ")[1]}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={styles.typeSelectorSubtitle}
                        numberOfLines={1}
                      >
                        {meta.indication}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}

              {/* DROPDOWN EXPAND/COLLAPSE TOGGLE */}
              <TouchableOpacity
                style={[
                  styles.dropdownToggleBtn,
                  isProtocolDropdownOpen && styles.dropdownToggleBtnOpen,
                ]}
                onPress={() => {
                  try {
                    LayoutAnimation.configureNext(
                      LayoutAnimation.Presets.easeInEaseOut,
                    );
                  } catch (e) {}
                  setIsProtocolDropdownOpen((prev) => !prev);
                }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.dropdownToggleText,
                    isProtocolDropdownOpen && { color: "#64748B" },
                  ]}
                >
                  {isProtocolDropdownOpen
                    ? "Show less protocols"
                    : `Click to see more (${Math.max(0, availableLaserTypes.length - 2)} more protocols)`}
                </Text>
                <Ionicons
                  name={isProtocolDropdownOpen ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={isProtocolDropdownOpen ? "#64748B" : "#0284C7"}
                />
              </TouchableOpacity>

              {/* Protocol Highlights Preview Card */}
              {selectedProtocolMeta && (
                <View
                  style={[
                    styles.protocolPreviewCard,
                    {
                      backgroundColor: selectedProtocolMeta.bgTint,
                      borderColor: selectedProtocolMeta.themeColor + "35",
                    },
                  ]}
                >
                  <View style={styles.protocolPreviewHeader}>
                    <Ionicons
                      name="shield-checkmark"
                      size={14}
                      color={selectedProtocolMeta.themeColor}
                    />
                    <Text
                      style={[
                        styles.protocolPreviewTitle,
                        { color: selectedProtocolMeta.themeColor },
                      ]}
                    >
                      {selectedProtocolMeta.type} Protocol
                    </Text>
                  </View>
                  <Text style={styles.protocolPreviewFocus}>
                    <Text style={{ fontWeight: "700" }}>Core Care Focus: </Text>
                    {selectedProtocolMeta.primaryFocus}
                  </Text>
                  <Text style={styles.protocolPreviewDowntime}>
                    <Text style={{ fontWeight: "700" }}>
                      Expected Downtime:{" "}
                    </Text>
                    {selectedProtocolMeta.downtime}
                  </Text>
                </View>
              )}

              <Text style={[styles.modalFieldLabel, { marginTop: 14 }]}>
                Clinical Treatment Notes
              </Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Protocol session notes and specific target areas"
                placeholderTextColor="#94A3B8"
                value={treatmentNotes}
                onChangeText={setTreatmentNotes}
                multiline
                numberOfLines={2}
              />
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setShowNewSessionModal(false);
                  setIsProtocolDropdownOpen(false);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmBtn,
                  { backgroundColor: selectedProtocolMeta.themeColor },
                ]}
                onPress={handleStartSession}
                activeOpacity={0.8}
              >
                <Ionicons name="flash" size={15} color="#FFFFFF" />
                <Text style={styles.confirmBtnText}>
                  Activate
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  headerRow: {
    flexDirection: "column",
    alignItems: "center",
    marginBottom: 10,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFE4E6",
    alignItems: "center",
    justifyContent: "center",
  },
  titleWrap: {
    flex: 1,
  },
  cardSuperTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#E11D48",
    letterSpacing: 0.5,
  },
  actionButtonRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  newSessionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  newSessionBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#E11D48",
  },
  sessionBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 14,
  },
  sessionBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#10B981",
  },
  sessionTypeLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  sessionSub: {
    fontSize: 11,
    fontWeight: "500",
    color: "#64748B",
    marginTop: 1,
  },
  dayBadge: {
    backgroundColor: "#0F172A",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  dayBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  sectionMiniLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  timelineScroller: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 6,
    marginBottom: 10,
  },
  dayPill: {
    width: 72,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  dayPillSelected: {
    backgroundColor: "#0F172A",
    borderColor: "#0F172A",
  },
  dayPillCurrent: {
    borderColor: "#E11D48",
    borderWidth: 1.5,
  },
  dayIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  dayPillDayText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#334155",
  },
  dayPillTextSelected: {
    color: "#FFFFFF",
  },
  dayPillStageText: {
    fontSize: 9,
    fontWeight: "600",
    color: "#64748B",
    marginTop: 1,
  },
  dayPillStageTextSelected: {
    color: "#E2E8F0",
  },
  activePillDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#E11D48",
    marginTop: 3,
  },
  stageDetailCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  stageDetailHeader: {
    marginBottom: 10,
  },
  stageTagWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stageNumberPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  stageNumberText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  stageHeading: {
    fontSize: 13,
    fontWeight: "800",
    flex: 1,
  },
  bulletCategoryTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 4,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginBottom: 4,
  },
  bulletText: {
    fontSize: 11,
    fontWeight: "500",
    color: "#475569",
    flex: 1,
    lineHeight: 16,
  },
  checklistSection: {
    marginTop: 4,
  },
  checklistHeader: {
    marginBottom: 10,
  },
  checklistTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  checklistTabContainer: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#F1F5F9",
    padding: 4,
    borderRadius: 10,
    marginTop: 8,
  },
  checklistTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  checklistTabActiveDo: {
    backgroundColor: "#059669",
  },
  checklistTabActiveDont: {
    backgroundColor: "#E11D48",
  },
  checklistTabText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#475569",
  },
  checklistTabTextActive: {
    color: "#FFFFFF",
  },
  completeProtocolButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#059669",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginTop: 14,
    gap: 8,
  },
  completeProtocolButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  checklistItemsList: {
    gap: 8,
  },
  checkItemCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#F8FAFC",
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  checkItemCardCompleted: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
  },
  checkboxCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#94A3B8",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkboxCircleDone: {
    backgroundColor: "#059669",
    borderColor: "#059669",
  },
  checkboxCircleDontDone: {
    backgroundColor: "#E11D48",
    borderColor: "#E11D48",
  },
  checkTextWrap: {
    flex: 1,
  },
  checkTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  checkItemTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
    flex: 1,
  },
  checkItemTitleDone: {
    color: "#64748B",
  },
  categoryBadge: {
    backgroundColor: "#EEF2F6",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  categoryBadgeText: {
    fontSize: 9,
    fontWeight: "600",
    color: "#475569",
  },
  checkItemDesc: {
    fontSize: 11,
    fontWeight: "400",
    color: "#64748B",
    lineHeight: 15,
  },
  protocolBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  protocolBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  modalDowntimeTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  modalDowntimeText: {
    fontSize: 9.5,
    fontWeight: "700",
  },
  typeSelectorSubtitle: {
    fontSize: 10.5,
    color: "#64748B",
    marginTop: 2,
  },
  protocolPreviewCard: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    marginTop: 6,
    marginBottom: 8,
  },
  protocolPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  protocolPreviewTitle: {
    fontSize: 12,
    fontWeight: "800",
  },
  protocolPreviewFocus: {
    fontSize: 11,
    color: "#334155",
    lineHeight: 16,
    marginTop: 2,
  },
  protocolPreviewDowntime: {
    fontSize: 11,
    color: "#334155",
    lineHeight: 16,
    marginTop: 2,
  },
  switchLinkText: {
    fontSize: 9.5,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 18,
    paddingHorizontal: 20,
    maxHeight: "85%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  modalSubHeader: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  protocolSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  protocolCountTag: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dropdownToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: 8,
    marginTop: 2,
    marginBottom: 10,
  },
  dropdownToggleBtnOpen: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
  },
  dropdownToggleText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0284C7",
  },
  modalFieldLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  typeSelectorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 6,
    backgroundColor: "#F8FAFC",
  },
  typeSelectorRowSelected: {
    backgroundColor: "#FFF1F2",
    borderColor: "#FDA4AF",
  },
  typeSelectorText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  typeSelectorTextSelected: {
    color: "#E11D48",
    fontWeight: "800",
  },
  modalInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#0F172A",
    marginBottom: 16,
  },
  modalActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  confirmBtn: {
    flex: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#E11D48",
    paddingVertical: 12,
    borderRadius: 10,
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  rxBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rxBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#059669",
  },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pendingBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#D97706",
  },
  rejectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rejectedBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#E11D48",
  },
  programSelectionSection: {
    marginTop: 4,
  },
  intakeBanner: {
    backgroundColor: "#FFF1F2",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#FECDD3",
    marginBottom: 14,
  },
  intakeBadge: {
    backgroundColor: "#FFE4E6",
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    marginBottom: 6,
  },
  intakeBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#E11D48",
    letterSpacing: 0.6,
  },
  intakeHeaderRow: {
    marginBottom: 10,
  },
  programsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
    marginBottom: 10,
  },
  compactCard: {
    width: "48.5%",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1.2,
    borderColor: "#E2E8F0",
    minHeight: 66,
    justifyContent: "space-between",
  },
  compactCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  compactDowntimeBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  compactDowntimeText: {
    fontSize: 9.5,
    fontWeight: "700",
  },
  compactCardTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
    lineHeight: 16,
  },
  selectedProtocolMiniSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  selectedProtocolMiniText: {
    fontSize: 11,
    color: "#475569",
    flex: 1,
  },
  bookCheckupBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#E11D48",
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  bookCheckupBtnText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  awaitingSection: {
    marginTop: 4,
  },
  awaitingBanner: {
    backgroundColor: "#FFFBEB",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#FDE68A",
    marginBottom: 14,
  },
  awaitingStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEF3C7",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  amberDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#D97706",
  },
  awaitingStatusText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#D97706",
    letterSpacing: 0.6,
  },
  awaitingProgramName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 4,
  },
  awaitingDesc: {
    fontSize: 11.5,
    color: "#78350F",
    lineHeight: 16,
  },
  reviewFlowCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 14,
  },
  flowStepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  flowStepIconCircleDone: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
  },
  flowStepIconCircleActive: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
  },
  flowStepIconCirclePending: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  flowStepTextWrap: {
    flex: 1,
  },
  flowStepTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
  },
  flowStepTitlePending: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
  },
  flowStepSub: {
    fontSize: 10.5,
    color: "#64748B",
    marginTop: 1,
  },
  flowStepLine: {
    width: 2,
    height: 12,
    backgroundColor: "#CBD5E1",
    marginLeft: 12,
    marginVertical: 2,
  },
  successCalloutBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#86EFAC",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    gap: 10,
  },
  successCalloutTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#166534",
  },
  successCalloutSub: {
    fontSize: 11.5,
    color: "#15803D",
    marginTop: 2,
    lineHeight: 16,
  },
  awaitingActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  viewConsultationBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
  },
  viewConsultationBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0284C7",
  },
  changeProgBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
  },
  changeProgBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  rejectedSection: {
    marginTop: 4,
  },
  rejectedBanner: {
    backgroundColor: "#FFF1F2",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#FECDD3",
    marginBottom: 14,
  },
  rejectedStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFE4E6",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 8,
  },
  rejectedStatusText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#E11D48",
    letterSpacing: 0.5,
  },
  rejectedProgramName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 4,
  },
  rejectedDesc: {
    fontSize: 11.5,
    color: "#64748B",
    lineHeight: 16,
  },
  rejectedNotesBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  rejectedNotesHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
  },
  rejectedNotesLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#E11D48",
    letterSpacing: 0.5,
  },
  rejectedNotesText: {
    fontSize: 11.5,
    color: "#334155",
    lineHeight: 16,
  },
  rejectedActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  rejectedResetBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#E11D48",
  },
  rejectedResetBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  rejectedConsultBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  rejectedConsultBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#E11D48",
  },

  approvedSection: {
    marginTop: 4,
  },
  rxCard: {
    backgroundColor: "#F0FDF4",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    marginBottom: 12,
  },
  rxCardHeader: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rxDoctorInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  rxStethCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center",
  },
  rxDoctorName: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#0F172A",
  },
  rxProgramTag: {
    fontSize: 10,
    fontWeight: "600",
    color: "#059669",
    marginTop: 1,
  },
  rxVerifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  rxVerifiedText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#059669",
    letterSpacing: 0.5,
  },
  rxNotesBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    padding: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#DCFCE7",
  },
  rxNotesLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#059669",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  rxNotesText: {
    fontSize: 11,
    color: "#334155",
    lineHeight: 15,
  },
  postApprovedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  requestReviewBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    paddingVertical: 10,
    borderRadius: 10,
  },
  requestReviewBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0284C7",
  },
  resetPlanBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F1F5F9",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  resetPlanBtnText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#64748B",
  },
});
