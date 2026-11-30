// components/hairTreatment/HairPlanIntakeCard.tsx
// Database-Driven Clinical Hair Protocol Intake, Review Flow & Prescribed Regimen

import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  PatientHairPlan,
  ClinicalHairProtocolRecord,
  getAllClinicalHairProtocols,
  fetchClinicalHairProtocolsFromDb,
  getHairProtocolMeta,
  getHairProtocolByClinicalId,
  getDailyProtocolForHairType,
  getGrowthTimelineForHair,
  getChecklistForHair,
  DailyProtocolItem,
  HairChecklistItem,
} from "@/lib/hairTreatment";

function getShortDowntime(downtime?: string): string {
  if (!downtime) return "Minimal";
  if (downtime.toLowerCase().includes("zero")) return "Zero DT";
  if (downtime.includes("24")) return "<24h";
  if (downtime.includes("3–5") || downtime.includes("3-5")) return "3–5d";
  if (downtime.includes("1–2") || downtime.includes("1-2")) return "1–2d";
  if (downtime.includes("7–10") || downtime.includes("7-10")) return "7–10d";
  const parts = downtime.split(" ");
  return `${parts[0] || ""} ${parts[1] || ""}`.trim();
}

interface HairPlanIntakeCardProps {
  patientHairPlan?: PatientHairPlan | null;
  onSelectProgramAndBook: (programName: string, protocolId: string) => void | Promise<void>;
  onResetPlanState: () => void | Promise<void>;
  onCompletePlan?: () => void | Promise<void>;
  onToggleChecklist?: (id: string) => void;
  onToggleDailyItem?: (id: string) => void;
}

export const HairPlanIntakeCard: React.FC<HairPlanIntakeCardProps> = ({
  patientHairPlan,
  onSelectProgramAndBook,
  onResetPlanState,
  onCompletePlan,
  onToggleChecklist,
  onToggleDailyItem,
}) => {
  const [protocols, setProtocols] = useState<ClinicalHairProtocolRecord[]>(() => {
    return getAllClinicalHairProtocols();
  });
  const [selectedProtocolId, setSelectedProtocolId] = useState<string>(() => {
    const initial = getAllClinicalHairProtocols();
    return initial[0]?.id || "69e4069f-46d6-4bb6-ac39-f5e8ecf00015";
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [activeChecklistTab, setActiveChecklistTab] = useState<"do" | "dont">("do");

  // Sync clinical hair protocols from Supabase DB on mount
  useEffect(() => {
    fetchClinicalHairProtocolsFromDb().then(() => {
      const refreshed = getAllClinicalHairProtocols();
      if (refreshed.length > 0) {
        setProtocols(refreshed);
        setSelectedProtocolId((prev) => {
          const exists = refreshed.some((p) => p.id === prev);
          return exists ? prev : refreshed[0].id;
        });
      }
    });
  }, []);

  const isApproved = patientHairPlan?.status === "approved" && !!patientHairPlan.assigned_protocol;
  const isPending = patientHairPlan?.status === "pending";
  const isRejected = patientHairPlan?.status === "rejected";

  const selectedProtocol =
    protocols.find((p) => p.id === selectedProtocolId) || protocols[0];

  // Prescribed data when approved
  const assignedProtocolName = patientHairPlan?.assigned_protocol || selectedProtocol?.meta.type || "Medical Hair Restoration";
  const prescribedMeta = getHairProtocolMeta(assignedProtocolName);
  const growthTimeline = getGrowthTimelineForHair(assignedProtocolName);
  const dailyItems: DailyProtocolItem[] =
    patientHairPlan?.daily_protocol && patientHairPlan.daily_protocol.length > 0
      ? patientHairPlan.daily_protocol
      : getDailyProtocolForHairType(assignedProtocolName);
  const checklists: HairChecklistItem[] =
    patientHairPlan?.checklists && patientHairPlan.checklists.length > 0
      ? patientHairPlan.checklists
      : getChecklistForHair(assignedProtocolName);

  const filteredChecklists = checklists.filter((c) => c.type === activeChecklistTab);

  return (
    <View style={styles.cardContainer}>
      {/* ── CARD HEADER ── */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={[styles.iconCircle, { backgroundColor: prescribedMeta.bgTint }]}>
            <Ionicons name="sparkles" size={16} color={prescribedMeta.themeColor} />
          </View>
          <View>
            <Text style={styles.superTitle}>CLINICAL PROGRAM INTAKE</Text>
            <Text style={styles.mainTitle}>
              {isApproved
                ? assignedProtocolName
                : isPending
                ? patientHairPlan?.program_name || "Doctor Evaluation in Progress"
                : isRejected
                ? "Program Evaluation"
                : "Hair Restoration Protocols"}
            </Text>
          </View>
        </View>

        {/* Status Badges */}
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
      {/* STATE A: INTAKE PROTOCOL SELECTION (COMPACT 2-COLUMN CARDS)          */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {!isApproved && !isPending && !isRejected && (
        <View style={styles.intakeSection}>
          <View style={styles.intakeHeaderRow}>
            <View style={styles.intakeBadge}>
              <Ionicons name="sparkles" size={11} color="#EC4899" />
              <Text style={styles.intakeBadgeText}>SELECT CLINICAL PROTOCOL</Text>
            </View>
          </View>

          {/* Compact 2-Column Cards Grid */}
          <View style={styles.programsGrid}>
            {protocols.map((protocol) => {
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

          {/* Selected Protocol Mini Summary */}
          {selectedProtocol && (
            <View style={styles.selectedProtocolMiniSummary}>
              <Ionicons
                name="shield-checkmark"
                size={13}
                color={selectedProtocol.meta.themeColor}
              />
              <Text style={styles.selectedProtocolMiniText} numberOfLines={1}>
                <Text
                  style={{
                    fontWeight: "700",
                    color: selectedProtocol.meta.themeColor,
                  }}
                >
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
              if (selectedProtocol && !isSubmitting) {
                try {
                  setIsSubmitting(true);
                  await onSelectProgramAndBook(
                    selectedProtocol.meta.type,
                    selectedProtocol.id
                  );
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
                <Text style={styles.bookCheckupBtnText}>Click to Continue</Text>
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
              <Text style={styles.successCalloutTitle}>
                Program Selected Successfully
              </Text>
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
              {patientHairPlan?.program_name ||
                selectedProtocol?.meta.type ||
                "Clinical Protocol"}
            </Text>
            <Text style={styles.awaitingDesc}>
              Program selected successfully. Our team will contact you soon. Clinical hair restoration protocols remain locked until your trichologist evaluates your scalp health, Norwood/Ludwig stage, and follicular density.
            </Text>
          </View>

          {/* Clinical Checkup Milestones */}
          <View style={styles.reviewFlowCard}>
            <View style={styles.flowStepRow}>
              <View style={styles.flowStepIconCircleDone}>
                <Ionicons name="checkmark" size={14} color="#059669" />
              </View>
              <View style={styles.flowStepTextWrap}>
                <Text style={styles.flowStepTitle}>
                  Program Selected Successfully
                </Text>
                <Text style={styles.flowStepSub}>
                  {patientHairPlan?.program_name ||
                    selectedProtocol?.meta.type ||
                    "Clinical Protocol"}{" "}
                  • Our team will contact you soon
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
                  Clinical Scalp & Follicle Evaluation
                </Text>
                <Text style={styles.flowStepSub}>
                  Trichologist reviews trichoscopy, follicular miniaturization & DHT sensitivity
                </Text>
              </View>
            </View>

            <View style={styles.flowStepLine} />

            <View style={styles.flowStepRow}>
              <View style={styles.flowStepIconCirclePending}>
                <Ionicons name="lock-closed" size={13} color="#94A3B8" />
              </View>
              <View style={styles.flowStepTextWrap}>
                <Text style={styles.flowStepTitlePending}>
                  Prescription & Multi-Phase Regrowth Protocol Unlock
                </Text>
                <Text style={styles.flowStepSub}>
                  Your prescribed hair regrowth regimen & clinical checklist will automatically appear here once doctor review is completed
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
              <Text style={styles.rejectedStatusText}>
                REVIEW COMPLETED — NOT RECOMMENDED
              </Text>
            </View>
            <Text style={styles.rejectedProgramName}>
              {patientHairPlan?.program_name || "Selected Protocol"}
            </Text>
            <Text style={styles.rejectedDesc}>
              {patientHairPlan?.doctor_notes ||
                "Based on clinical evaluation of your scalp condition, this treatment plan is not currently suitable. Your doctor advises an alternative therapy."}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.retryBtn}
            onPress={onResetPlanState}
            activeOpacity={0.8}
          >
            <Ionicons name="refresh" size={15} color="#FFFFFF" />
            <Text style={styles.retryBtnText}>Select Alternative Protocol</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* STATE D: DOCTOR APPROVED & PRESCRIBED REGIMEN                       */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isApproved && (
        <View style={styles.approvedSection}>
          {/* Prescribed Banner */}
          <View style={[styles.prescribedBanner, { borderColor: prescribedMeta.themeColor }]}>
            <View style={styles.prescribedTopRow}>
              <View style={[styles.rxSymbolCircle, { backgroundColor: prescribedMeta.bgTint }]}>
                <Ionicons name="medical" size={16} color={prescribedMeta.themeColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prescribedDoctorTitle}>
                  {patientHairPlan?.doctor_name
                    ? `Prescribed by Dr. ${patientHairPlan.doctor_name}`
                    : "Prescribed Clinical Regrowth Protocol"}
                </Text>
                <Text style={styles.prescribedDate}>
                  {patientHairPlan?.treatment_start_date
                    ? `Active since ${new Date(patientHairPlan.treatment_start_date).toLocaleDateString()}`
                    : "Active Clinical Care"}
                </Text>
              </View>
            </View>

            {patientHairPlan?.doctor_notes && (
              <View style={styles.doctorNotesBox}>
                <Ionicons name="document-text-outline" size={13} color="#475569" />
                <Text style={styles.doctorNotesText}>
                  {patientHairPlan.doctor_notes}
                </Text>
              </View>
            )}
          </View>

          {/* Growth Timeline Phases */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Ionicons name="trending-up" size={15} color={prescribedMeta.themeColor} />
              <Text style={styles.sectionTitle}>Regrowth Progression Timeline</Text>
            </View>
            <View style={styles.timelineRow}>
              {growthTimeline.map((item, idx) => (
                <View key={item.month} style={styles.timelineCol}>
                  <View
                    style={[
                      styles.timelineCircle,
                      idx === 0 && {
                        backgroundColor: prescribedMeta.themeColor,
                        borderColor: prescribedMeta.themeColor,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.timelineCircleText,
                        idx === 0 && { color: "#FFFFFF" },
                      ]}
                    >
                      M{item.month}
                    </Text>
                  </View>
                  <Text style={styles.timelinePhaseText} numberOfLines={1}>
                    {item.phase}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Daily Protocol Checklist */}
          {dailyItems.length > 0 && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeader}>
                <Ionicons name="checkmark-circle-outline" size={15} color="#059669" />
                <Text style={styles.sectionTitle}>Daily Regrowth Items</Text>
              </View>
              <View style={styles.itemsList}>
                {dailyItems.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.dailyItemRow,
                      item.completed && styles.dailyItemRowDone,
                    ]}
                    onPress={() => onToggleDailyItem && onToggleDailyItem(item.id)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={item.completed ? "checkbox" : "square-outline"}
                      size={18}
                      color={item.completed ? "#059669" : "#94A3B8"}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.dailyItemTitle,
                          item.completed && styles.dailyItemTitleDone,
                        ]}
                      >
                        {item.title}
                      </Text>
                      <Text style={styles.dailyItemSubtitle}>
                        {item.dosage} • {item.subtitle}
                      </Text>
                    </View>
                    <View style={styles.dosageBadge}>
                      <Text style={styles.dosageBadgeText}>{item.badge}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Clinical Do's & Don'ts Checklist */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Ionicons name="list" size={15} color="#0284C7" />
              <Text style={styles.sectionTitle}>Clinical Guidelines & Precautions</Text>
            </View>

            {/* Do / Don't Tabs */}
            <View style={styles.tabSwitchRow}>
              <TouchableOpacity
                style={[
                  styles.tabSwitchBtn,
                  activeChecklistTab === "do" && styles.tabSwitchBtnActiveDo,
                ]}
                onPress={() => setActiveChecklistTab("do")}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={13}
                  color={activeChecklistTab === "do" ? "#FFFFFF" : "#059669"}
                />
                <Text
                  style={[
                    styles.tabSwitchText,
                    activeChecklistTab === "do" && styles.tabSwitchTextActive,
                  ]}
                >
                  Clinical Do's
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabSwitchBtn,
                  activeChecklistTab === "dont" && styles.tabSwitchBtnActiveDont,
                ]}
                onPress={() => setActiveChecklistTab("dont")}
              >
                <Ionicons
                  name="close-circle"
                  size={13}
                  color={activeChecklistTab === "dont" ? "#FFFFFF" : "#E11D48"}
                />
                <Text
                  style={[
                    styles.tabSwitchText,
                    activeChecklistTab === "dont" && styles.tabSwitchTextActive,
                  ]}
                >
                  Avoid (Don'ts)
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.itemsList}>
              {filteredChecklists.map((check) => (
                <TouchableOpacity
                  key={check.id}
                  style={[
                    styles.guidelineRow,
                    check.completed && styles.guidelineRowDone,
                  ]}
                  onPress={() => onToggleChecklist && onToggleChecklist(check.id)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={check.completed ? "checkbox" : "square-outline"}
                    size={16}
                    color={check.completed ? (activeChecklistTab === "do" ? "#059669" : "#E11D48") : "#94A3B8"}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.guidelineTitle,
                        check.completed && styles.guidelineTitleDone,
                      ]}
                    >
                      {check.title}
                    </Text>
                    <Text style={styles.guidelineDesc}>{check.desc}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Complete / Actions Row */}
          <View style={styles.approvedActionsRow}>
            <TouchableOpacity
              style={styles.completeBtn}
              onPress={onCompletePlan}
              activeOpacity={0.8}
            >
              <Ionicons name="checkmark-done" size={15} color="#FFFFFF" />
              <Text style={styles.completeBtnText}>Mark Program Completed</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.changeProgBtnApproved}
              onPress={onResetPlanState}
              activeOpacity={0.8}
            >
              <Text style={styles.changeProgBtnTextApproved}>Change Plan</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  superTitle: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.8,
  },
  mainTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  rxBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#D1FAE5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rxBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#065F46",
  },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pendingBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#92400E",
  },
  rejectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFE4E6",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rejectedBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#BE123C",
  },
  intakeSection: {
    marginTop: 2,
  },
  intakeHeaderRow: {
    marginBottom: 10,
  },
  intakeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FDF2F8",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  intakeBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#EC4899",
    letterSpacing: 0.6,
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
    backgroundColor: "#EC4899",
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
  awaitingActionsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  changeProgBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  changeProgBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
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
    marginBottom: 6,
  },
  rejectedStatusText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#E11D48",
    letterSpacing: 0.6,
  },
  rejectedProgramName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 4,
  },
  rejectedDesc: {
    fontSize: 11.5,
    color: "#881337",
    lineHeight: 16,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#E11D48",
    paddingVertical: 11,
    borderRadius: 10,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  approvedSection: {
    marginTop: 4,
  },
  prescribedBanner: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1.5,
    marginBottom: 14,
  },
  prescribedTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rxSymbolCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  prescribedDoctorTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  prescribedDate: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  doctorNotesBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  doctorNotesText: {
    fontSize: 11.5,
    color: "#334155",
    lineHeight: 16,
    flex: 1,
  },
  sectionBlock: {
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  timelineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  timelineCol: {
    alignItems: "center",
    width: "23%",
  },
  timelineCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  timelineCircleText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  timelinePhaseText: {
    fontSize: 9,
    color: "#64748B",
    textAlign: "center",
  },
  itemsList: {
    gap: 6,
  },
  dailyItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  dailyItemRowDone: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0",
  },
  dailyItemTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
  },
  dailyItemTitleDone: {
    color: "#166534",
    textDecorationLine: "line-through",
  },
  dailyItemSubtitle: {
    fontSize: 10,
    color: "#64748B",
    marginTop: 1,
  },
  dosageBadge: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dosageBadgeText: {
    fontSize: 9,
    fontWeight: "600",
    color: "#475569",
  },
  tabSwitchRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  tabSwitchBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
  },
  tabSwitchBtnActiveDo: {
    backgroundColor: "#059669",
  },
  tabSwitchBtnActiveDont: {
    backgroundColor: "#E11D48",
  },
  tabSwitchText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  tabSwitchTextActive: {
    color: "#FFFFFF",
  },
  guidelineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  guidelineRowDone: {
    opacity: 0.6,
  },
  guidelineTitle: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#0F172A",
  },
  guidelineTitleDone: {
    textDecorationLine: "line-through",
  },
  guidelineDesc: {
    fontSize: 10,
    color: "#64748B",
    marginTop: 1,
  },
  approvedActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  completeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#059669",
    paddingVertical: 10,
    borderRadius: 8,
  },
  completeBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  changeProgBtnApproved: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  changeProgBtnTextApproved: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#475569",
  },
});

