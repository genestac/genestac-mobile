import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  PatientHairPlan,
  getHairProtocolMeta,
  getHairProtocolByClinicalId,
} from "@/lib/hairTreatment";

interface HairPlanHistoryCardProps {
  historyPlans: PatientHairPlan[];
  onSelectPlan?: (plan: PatientHairPlan) => void;
}

export const HairPlanHistoryCard: React.FC<HairPlanHistoryCardProps> = ({
  historyPlans,
}) => {
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  const toggleExpand = (id?: string) => {
    if (!id) return;
    setExpandedPlanId((prev) => (prev === id ? null : id));
  };

  return (
    <View style={styles.cardContainer}>
      {/* ── CARD HEADER ── */}
      <View style={styles.headerRow}>
        <View style={styles.titleLeft}>
          <View style={styles.iconCircle}>
            <Ionicons name="time" size={17} color="#059669" />
          </View>
          <View>
            <Text style={styles.superTitle}>TREATMENT HISTORY</Text>
            <Text style={styles.headerTitle}>Completed Hair Regrowth Programs</Text>
          </View>
        </View>

        <View style={styles.countBadge}>
          <Ionicons name="checkmark-done" size={12} color="#059669" />
          <Text style={styles.countBadgeText}>
            {historyPlans.length} {historyPlans.length === 1 ? "Program" : "Programs"}
          </Text>
        </View>
      </View>

      {/* ── EMPTY STATE ── */}
      {historyPlans.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="archive-outline" size={24} color="#94A3B8" />
          </View>
          <Text style={styles.emptyTitle}>No Completed Programs Yet</Text>
          <Text style={styles.emptyDesc}>
            Once your doctor-prescribed hair treatment course finishes its clinical duration, your completed protocol and medical regrowth summary will appear here in your permanent record.
          </Text>
        </View>
      ) : (
        /* ── COMPLETED PROGRAMS LIST ── */
        <View style={styles.listContainer}>
          {historyPlans.map((item, index) => {
            const isExpanded = expandedPlanId === (item.id || String(index));
            const protocolMeta = item.assigned_protocol
              ? getHairProtocolMeta(item.assigned_protocol)
              : item.id
              ? getHairProtocolByClinicalId(item.id)?.meta || null
              : null;

            const startDateFormatted = item.treatment_start_date
              ? new Date(item.treatment_start_date).toLocaleDateString("en-US", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Completed";

            const approvedDateFormatted = item.approved_at
              ? new Date(item.approved_at).toLocaleDateString("en-US", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : null;

            return (
              <TouchableOpacity
                key={item.id || `hist-${index}`}
                style={styles.historyItemCard}
                onPress={() => toggleExpand(item.id || String(index))}
                activeOpacity={0.85}
              >
                {/* Item Top Row */}
                <View style={styles.itemHeaderRow}>
                  <View style={styles.itemTitleWrap}>
                    <Text style={styles.programName}>{item.program_name}</Text>
                    <View style={styles.protocolBadgeRow}>
                      {protocolMeta ? (
                        <View
                          style={[
                            styles.protocolPill,
                            { backgroundColor: protocolMeta.bgTint },
                          ]}
                        >
                          <Ionicons
                            name="sparkles"
                            size={10}
                            color={protocolMeta.themeColor}
                          />
                          <Text
                            style={[
                              styles.protocolPillText,
                              { color: protocolMeta.themeColor },
                            ]}
                          >
                            {protocolMeta.type}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.protocolPillDefault}>
                          <Text style={styles.protocolPillDefaultText}>
                            Prescribed Protocol
                          </Text>
                        </View>
                      )}

                      {item.expiry && (
                        <View style={styles.expiryBadge}>
                          <Ionicons name="calendar-outline" size={10} color="#64748B" />
                          <Text style={styles.expiryBadgeText}>
                            Valid: {item.expiry}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <View style={styles.completedBadge}>
                    <Ionicons name="checkmark-circle" size={12} color="#059669" />
                    <Text style={styles.completedBadgeText}>COMPLETED</Text>
                  </View>
                </View>

                {/* Doctor & Date Row */}
                <View style={styles.doctorInfoRow}>
                  <View style={styles.docLeft}>
                    <Ionicons name="medical" size={13} color="#059669" />
                    <Text style={styles.doctorName}>
                      {item.doctor_name || "Dr. Rohan Verma (Trichologist)"}
                    </Text>
                  </View>
                  <Text style={styles.dateText}>{startDateFormatted}</Text>
                </View>

                {/* Doctor Notes Box */}
                {item.doctor_notes && (
                  <View style={styles.notesBox}>
                    <Text style={styles.notesLabel}>PHYSICIAN CLINICAL SUMMARY:</Text>
                    <Text
                      style={styles.notesText}
                      numberOfLines={isExpanded ? undefined : 2}
                    >
                      {item.doctor_notes}
                    </Text>
                  </View>
                )}

                {/* Expanded Details */}
                {isExpanded && (
                  <View style={styles.expandedSection}>
                    <View style={styles.detailDivider} />
                    <View style={styles.detailGrid}>
                      <View style={styles.detailBox}>
                        <Text style={styles.detailBoxLabel}>TREATMENT DAYS</Text>
                        <Text style={styles.detailBoxVal}>
                          Day {item.current_day || 90}
                        </Text>
                      </View>
                      {item.norwood_ludwig_stage && (
                        <View style={styles.detailBox}>
                          <Text style={styles.detailBoxLabel}>STAGE ASSESSED</Text>
                          <Text style={styles.detailBoxVal}>
                            {item.norwood_ludwig_stage}
                          </Text>
                        </View>
                      )}
                      {approvedDateFormatted && (
                        <View style={styles.detailBox}>
                          <Text style={styles.detailBoxLabel}>APPROVED ON</Text>
                          <Text style={styles.detailBoxVal}>
                            {approvedDateFormatted}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}

                {/* Footer Toggle Chevron */}
                <View style={styles.itemFooter}>
                  <Text style={styles.tapToViewText}>
                    {isExpanded ? "Show Less" : "View Clinical Details"}
                  </Text>
                  <Ionicons
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    size={13}
                    color="#64748B"
                  />
                </View>
              </TouchableOpacity>
            );
          })}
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
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  titleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  superTitle: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#059669",
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  countBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  countBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#059669",
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderStyle: "dashed",
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 4,
  },
  emptyDesc: {
    fontSize: 11.5,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 16,
  },
  listContainer: {
    gap: 10,
  },
  historyItemCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  itemHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  itemTitleWrap: {
    flex: 1,
    marginRight: 8,
  },
  programName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },
  protocolBadgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  protocolPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  protocolPillText: {
    fontSize: 10,
    fontWeight: "600",
  },
  protocolPillDefault: {
    backgroundColor: "#E2E8F0",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  protocolPillDefaultText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#475569",
  },
  expiryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  expiryBadgeText: {
    fontSize: 9.5,
    color: "#64748B",
  },
  completedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  completedBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#059669",
    letterSpacing: 0.5,
  },
  doctorInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  docLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  doctorName: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#334155",
  },
  dateText: {
    fontSize: 11,
    color: "#64748B",
  },
  notesBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  notesLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 2,
  },
  notesText: {
    fontSize: 11,
    color: "#334155",
    lineHeight: 15,
  },
  expandedSection: {
    marginTop: 4,
  },
  detailDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginBottom: 8,
  },
  detailGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  detailBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  detailBoxLabel: {
    fontSize: 8.5,
    fontWeight: "700",
    color: "#64748B",
  },
  detailBoxVal: {
    fontSize: 11,
    fontWeight: "600",
    color: "#0F172A",
    marginTop: 1,
  },
  itemFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: 4,
  },
  tapToViewText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#64748B",
  },
});

