// app/(app)/hair-treatment.tsx
// Comprehensive Hair Treatment & Restoration Specialty Hub
// Photo Progression Journal (Before/After Slider & Ghost Camera), Norwood/Ludwig Assessment, Daily Protocol & Shedding Log

import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import TopNavbar from "@/components/dashboard/TopNavbar";
import { CategoryCards } from "@/components/CategoryCards";
import { VerticalGoalBottomNav } from "@/components/dashboard/VerticalGoalBottomNav";
import { getPrimaryGoalInfo, fetchUserPrimaryGoal } from "@/lib/primaryGoal";
import { supabase } from "@/lib/supabase";

import {
  HairTreatmentProfile,
  DEFAULT_HAIR_PROFILE,
  loadHairProfile,
  saveHairProfile,
  HairProgressionPhoto,
  HairStageAssessment,
  SheddingLog,
  calculateTreatmentDays,
  PatientHairPlan,
  fetchActivePatientHairPlan,
  fetchPatientHairPlanHistory,
  upsertPatientHairPlan,
  deletePatientHairPlan,
  clearPatientHairPlanLocalStorage,
  fetchClinicalHairProtocolsFromDb,
  fetchClinicalHairTreatmentPlansFromDb,
  getAllClinicalHairProtocols,
  getHairProtocolByClinicalId,
  getDailyProtocolForHairType,
  getChecklistForHair,
} from "@/lib/hairTreatment";

import { HairProgressionPhotoJournalCard } from "@/components/hairTreatment/HairProgressionPhotoJournalCard";
import { NorwoodLudwigAssessmentCard } from "@/components/hairTreatment/NorwoodLudwigAssessmentCard";
import { DailyRegrowthProtocolCard } from "@/components/hairTreatment/DailyRegrowthProtocolCard";
import { HairSheddingDensityLogCard } from "@/components/hairTreatment/HairSheddingDensityLogCard";
import { HairPlanIntakeCard } from "@/components/hairTreatment/HairPlanIntakeCard";
import { HairPlanHistoryCard } from "@/components/hairTreatment/HairPlanHistoryCard";

type ActiveTab = "all" | "journal" | "stage" | "protocol" | "shedding" | "plans" | "history";

export default function HairTreatmentScreen() {
  const [profile, setProfile] = useState<HairTreatmentProfile>(DEFAULT_HAIR_PROFILE);
  const [activeTab, setActiveTab] = useState<ActiveTab>("all");
  const [isUserPrimaryGoal, setIsUserPrimaryGoal] = useState<boolean>(false);
  const [patientHairPlan, setPatientHairPlan] = useState<PatientHairPlan | null>(null);
  const [historyPlans, setHistoryPlans] = useState<PatientHairPlan[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<string[]>(() => {
    const cached = getAllClinicalHairProtocols();
    return cached.length > 0 ? cached.map((p) => p.meta.type) : [];
  });
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const goalInfo = getPrimaryGoalInfo("Hair Treatment");

  const syncHairPlanFromDb = useCallback(async (uid: string) => {
    await clearPatientHairPlanLocalStorage(uid);
    const [plan, history] = await Promise.all([
      fetchActivePatientHairPlan(uid),
      fetchPatientHairPlanHistory(uid),
    ]);
    setPatientHairPlan(plan);
    setHistoryPlans(history);

    if (plan?.status === "approved" && plan.assigned_protocol) {
      const prescribedItems =
        plan.daily_protocol && plan.daily_protocol.length > 0
          ? plan.daily_protocol
          : getDailyProtocolForHairType(plan.assigned_protocol);
      setProfile((prev) => ({
        ...prev,
        dailyProtocol: {
          ...prev.dailyProtocol,
          todayItems: prescribedItems,
        },
      }));
    } else {
      setProfile((prev) => ({
        ...prev,
        dailyProtocol: {
          ...prev.dailyProtocol,
          todayItems: [],
        },
      }));
    }
  }, []);

  useEffect(() => {
    async function init() {
      const protocolsDb = await fetchClinicalHairProtocolsFromDb();
      const dbPlanNames = Object.keys(protocolsDb);
      if (dbPlanNames.length > 0) {
        setTreatmentPlans(dbPlanNames);
      } else {
        const livePlans = await fetchClinicalHairTreatmentPlansFromDb();
        if (livePlans.length > 0) {
          setTreatmentPlans(livePlans);
        }
      }

      const data = await loadHairProfile();
      setProfile(data);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id || null;
      setCurrentUserId(uid);

      if (!uid) {
        await clearPatientHairPlanLocalStorage();
        setPatientHairPlan(null);
        setHistoryPlans([]);
        return;
      }

      const goal = await fetchUserPrimaryGoal(uid);
      const isGoal =
        !!goal &&
        (goal.toLowerCase().includes("hair") ||
          goal.toLowerCase().includes("hai"));
      setIsUserPrimaryGoal(isGoal);

      await syncHairPlanFromDb(uid);
    }
    init();
  }, [syncHairPlanFromDb]);

  useFocusEffect(
    useCallback(() => {
      if (currentUserId) {
        syncHairPlanFromDb(currentUserId).catch(() => {});
      }
    }, [currentUserId, syncHairPlanFromDb])
  );

  const ensureAuthenticatedUser = async (): Promise<string | null> => {
    if (currentUserId) return currentUserId;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const uid = session?.user?.id || null;
    if (uid) {
      setCurrentUserId(uid);
      return uid;
    }
    Alert.alert("Sign In Required", "Please sign in to save your clinical hair plan.");
    return null;
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const protocolsDb = await fetchClinicalHairProtocolsFromDb();
      const dbPlanNames = Object.keys(protocolsDb);
      if (dbPlanNames.length > 0) {
        setTreatmentPlans(dbPlanNames);
      }

      const uid = currentUserId;
      if (uid) {
        await syncHairPlanFromDb(uid);
      }
    } catch (err) {
      console.warn("onRefresh error in hair treatment:", err);
    } finally {
      setRefreshing(false);
    }
  }, [currentUserId, syncHairPlanFromDb]);

  // Update & persist helper
  const updateProfile = (
    updater:
      | HairTreatmentProfile
      | ((prev: HairTreatmentProfile) => HairTreatmentProfile)
  ) => {
    setProfile((prev) => {
      const nextProfile = typeof updater === "function" ? updater(prev) : updater;
      saveHairProfile(nextProfile);
      return nextProfile;
    });
  };

  // 1. Photo Journal Handlers
  const handleAddPhoto = (newPhoto: HairProgressionPhoto) => {
    updateProfile((prev) => ({
      ...prev,
      photos: [...prev.photos, newPhoto],
      lastUpdatedDate: new Date().toISOString(),
    }));
  };

  const handleDeletePhoto = (photoId: string) => {
    updateProfile((prev) => ({
      ...prev,
      photos: prev.photos.filter((p) => p.id !== photoId),
      lastUpdatedDate: new Date().toISOString(),
    }));
  };

  // 2. Stage Assessment Handlers
  const handleUpdateAssessment = (newAssessment: HairStageAssessment) => {
    updateProfile((prev) => ({
      ...prev,
      currentStageAssessment: newAssessment,
      stageHistory: [...prev.stageHistory, newAssessment],
      lastUpdatedDate: new Date().toISOString(),
    }));

    const uid = currentUserId;
    if (uid && patientHairPlan) {
      upsertPatientHairPlan({
        ...patientHairPlan,
        norwood_ludwig_stage: newAssessment.selectedStage,
        hair_loss_pattern: newAssessment.pattern,
      }).then((saved) => setPatientHairPlan(saved));
    }
  };

  // 3. Daily Protocol Handlers
  const handleToggleProtocolItem = (itemId: string) => {
    const updatedItems = profile.dailyProtocol.todayItems.map((item) => {
      if (item.id === itemId) {
        const nowCompleted = !item.completed;
        const nowTime = nowCompleted
          ? new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : undefined;
        return { ...item, completed: nowCompleted, time: nowTime };
      }
      return item;
    });

    const allCompleted = updatedItems.every((i) => i.completed);
    let newStreak = profile.dailyProtocol.streak;
    if (allCompleted) {
      newStreak += 1;
      Alert.alert(
        "🎉 Daily Protocol Completed!",
        `Outstanding! You finished all regrowth steps today. Your streak is now ${newStreak} days! 🔥`
      );
    }

    updateProfile((prev) => ({
      ...prev,
      dailyProtocol: {
        ...prev.dailyProtocol,
        todayItems: updatedItems,
        streak: newStreak,
      },
      lastUpdatedDate: new Date().toISOString(),
    }));

    const uid = currentUserId;
    if (uid && patientHairPlan && patientHairPlan.status === "approved") {
      upsertPatientHairPlan({
        ...patientHairPlan,
        daily_protocol: updatedItems,
      }).then((saved) => setPatientHairPlan(saved));
    }
  };

  // 4. Shedding Log Handlers
  const handleAddSheddingLog = (newLog: SheddingLog) => {
    updateProfile((prev) => ({
      ...prev,
      sheddingLogs: [...prev.sheddingLogs, newLog],
      lastUpdatedDate: new Date().toISOString(),
    }));
  };

  // 5. Clinical Protocol Intake & Status Handlers
  const handleSelectProgramAndBook = async (programName: string, protocolId: string) => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    const matched = getHairProtocolByClinicalId(protocolId);
    const actualProtoName = matched?.meta.type || programName;

    const newPlan: Partial<PatientHairPlan> & { user_id: string; program_name: string } = {
      user_id: uid,
      program_name: actualProtoName,
      status: "pending",
      assigned_protocol: actualProtoName,
      current_day: 1,
      daily_protocol: getDailyProtocolForHairType(actualProtoName),
      checklists: getChecklistForHair(actualProtoName),
    };

    const saved = await upsertPatientHairPlan(newPlan);
    setPatientHairPlan(saved);

    Alert.alert(
      "Program Selected Successfully",
      "Our team will contact you soon."
    );
  };

  const handleResetPlanState = async () => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    await deletePatientHairPlan(uid);
    setPatientHairPlan(null);
    setProfile((prev) => ({
      ...prev,
      dailyProtocol: {
        ...prev.dailyProtocol,
        todayItems: [],
      },
    }));
    const history = await fetchPatientHairPlanHistory(uid);
    setHistoryPlans(history);
  };

  const handleCompletePlan = async () => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    const protocolName = patientHairPlan?.assigned_protocol || "Medical Hair Restoration";

    await upsertPatientHairPlan({
      id: patientHairPlan?.id,
      user_id: uid,
      program_name: patientHairPlan?.program_name || protocolName,
      assigned_protocol: protocolName,
      status: "completed",
      current_day: daysElapsed,
      norwood_ludwig_stage: profile.currentStageAssessment.selectedStage,
      doctor_notes: patientHairPlan?.doctor_notes || "Clinical hair restoration program successfully completed.",
      daily_protocol: patientHairPlan?.daily_protocol || getDailyProtocolForHairType(protocolName),
      checklists: patientHairPlan?.checklists || getChecklistForHair(protocolName),
      treatment_start_date: patientHairPlan?.treatment_start_date || profile.treatmentStartDate.split("T")[0],
    });

    setPatientHairPlan(null);
    const history = await fetchPatientHairPlanHistory(uid);
    setHistoryPlans(history);

    Alert.alert(
      "Program Completed 🎉",
      "Your hair restoration protocol has been marked completed and saved to Treatment History."
    );
  };

  const handleToggleChecklist = (id: string) => {
    if (!patientHairPlan) return;
    const currentChecklists = patientHairPlan.checklists || getChecklistForHair(patientHairPlan.assigned_protocol || "");
    const updated = currentChecklists.map((c) =>
      c.id === id ? { ...c, completed: !c.completed } : c
    );

    const uid = currentUserId;
    if (uid) {
      upsertPatientHairPlan({
        ...patientHairPlan,
        checklists: updated,
      }).then((saved) => setPatientHairPlan(saved));
    }
  };

  // Check if hair program exists in DB and is doctor-approved
  const isProgramApproved = patientHairPlan?.status === "approved";

  // If plan is not approved, ensure activeTab does not get stuck on an approved-only tab
  useEffect(() => {
    if (
      !isProgramApproved &&
      ["protocol", "journal", "stage", "shedding"].includes(activeTab)
    ) {
      setActiveTab("all");
    }
  }, [isProgramApproved, activeTab]);

  // Calculated stats
  const daysElapsed = calculateTreatmentDays(
    patientHairPlan?.treatment_start_date ||
      (profile.dailyProtocol.todayItems.length > 0 ? profile.treatmentStartDate : null)
  );
  const completedProtocolCount = profile.dailyProtocol.todayItems.filter(
    (i) => i.completed
  ).length;
  const totalProtocolCount = profile.dailyProtocol.todayItems.length;
  const latestShedding =
    profile.sheddingLogs.length > 0
      ? profile.sheddingLogs[profile.sheddingLogs.length - 1]
      : null;

  return (
    <View style={styles.rootContainer}>
      {/* ── TOP APP NAVBAR ── */}
      <TopNavbar userName="User" />

      {/* ── SUBHEADER NAVIGATION ── */}
      <View style={styles.subHeaderNavRow}>
        <View style={styles.subHeaderLeft}>
          {!isUserPrimaryGoal && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.push("/(app)")}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={20} color="#0F172A" />
              <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
          )}

          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerCategoryTitle}>Hair Treatment</Text>
            <Text style={styles.headerSubtitle}>
              Trichology & Follicle Longevity OS
            </Text>
          </View>
        </View>

        {isUserPrimaryGoal && (
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.push("/(app)/dashboard/profile")}
            activeOpacity={0.7}
          >
            <Ionicons name="person-outline" size={16} color="#EC4899" />
            <Text style={[styles.backButtonText, { color: "#EC4899" }]}>Profile</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── HORIZONTAL CATEGORY FILTER TABS ── */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScrollContent}
        >
          <TouchableOpacity
            style={[styles.tabChip, activeTab === "all" && styles.tabChipActive]}
            onPress={() => setActiveTab("all")}
            activeOpacity={0.8}
          >
            <Ionicons
              name="sparkles"
              size={13}
              color={activeTab === "all" ? "#FFFFFF" : "#64748B"}
            />
            <Text
              style={[
                styles.tabChipText,
                activeTab === "all" && styles.tabChipTextActive,
              ]}
            >
              Overview
            </Text>
          </TouchableOpacity>

          {isProgramApproved && (
            <>
              <TouchableOpacity
                style={[
                  styles.tabChip,
                  activeTab === "protocol" && styles.tabChipActive,
                ]}
                onPress={() => setActiveTab("protocol")}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="checkbox-outline"
                  size={13}
                  color={activeTab === "protocol" ? "#FFFFFF" : "#64748B"}
                />
                <Text
                  style={[
                    styles.tabChipText,
                    activeTab === "protocol" && styles.tabChipTextActive,
                  ]}
                >
                  Clinical Protocol
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabChip,
                  activeTab === "journal" && styles.tabChipActive,
                ]}
                onPress={() => setActiveTab("journal")}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="images-outline"
                  size={13}
                  color={activeTab === "journal" ? "#FFFFFF" : "#64748B"}
                />
                <Text
                  style={[
                    styles.tabChipText,
                    activeTab === "journal" && styles.tabChipTextActive,
                  ]}
                >
                  Photo Journal
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabChip,
                  activeTab === "stage" && styles.tabChipActive,
                ]}
                onPress={() => setActiveTab("stage")}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="git-network-outline"
                  size={13}
                  color={activeTab === "stage" ? "#FFFFFF" : "#64748B"}
                />
                <Text
                  style={[
                    styles.tabChipText,
                    activeTab === "stage" && styles.tabChipTextActive,
                  ]}
                >
                  Norwood / Ludwig
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabChip,
                  activeTab === "shedding" && styles.tabChipActive,
                ]}
                onPress={() => setActiveTab("shedding")}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="analytics-outline"
                  size={13}
                  color={activeTab === "shedding" ? "#FFFFFF" : "#64748B"}
                />
                <Text
                  style={[
                    styles.tabChipText,
                    activeTab === "shedding" && styles.tabChipTextActive,
                  ]}
                >
                  Shedding Log
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            style={[
              styles.tabChip,
              activeTab === "plans" && styles.tabChipActive,
            ]}
            onPress={() => setActiveTab("plans")}
            activeOpacity={0.8}
          >
            <Ionicons
              name="medkit-outline"
              size={13}
              color={activeTab === "plans" ? "#FFFFFF" : "#64748B"}
            />
            <Text
              style={[
                styles.tabChipText,
                activeTab === "plans" && styles.tabChipTextActive,
              ]}
            >
              Doctor Care
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabChip,
              activeTab === "history" && styles.tabChipActive,
            ]}
            onPress={() => setActiveTab("history")}
            activeOpacity={0.8}
          >
            <Ionicons
              name="time-outline"
              size={13}
              color={activeTab === "history" ? "#FFFFFF" : "#64748B"}
            />
            <Text
              style={[
                styles.tabChipText,
                activeTab === "history" && styles.tabChipTextActive,
              ]}
            >
              History {historyPlans.length > 0 ? `(${historyPlans.length})` : ""}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* ── MAIN SCROLLABLE CONTENT ── */}
      <ScrollView
        style={styles.mainScrollView}
        contentContainerStyle={styles.scrollContentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#EC4899"]}
            tintColor="#EC4899"
          />
        }
      >
        

        {/* ── TAB: OVERVIEW & PROTOCOL ── */}
        {(activeTab === "all" || activeTab === "protocol") && (
          <View style={styles.sectionWrap}>
            {/* 1. CLINICAL PROGRAM INTAKE / REVIEW / PRESCRIBED CARD */}
            <HairPlanIntakeCard
              patientHairPlan={patientHairPlan}
              onSelectProgramAndBook={handleSelectProgramAndBook}
              onResetPlanState={handleResetPlanState}
              onCompletePlan={handleCompletePlan}
              onToggleChecklist={handleToggleChecklist}
              onToggleDailyItem={handleToggleProtocolItem}
            />

            {/* 2. DAILY REGROWTH PROTOCOL TRACKER (Visible only if program is approved in DB) */}
            {isProgramApproved && (
              <DailyRegrowthProtocolCard
                items={profile.dailyProtocol.todayItems}
                streak={profile.dailyProtocol.streak}
                onToggleItem={handleToggleProtocolItem}
              />
            )}
          </View>
        )}

        {/* ── TAB: PHOTO JOURNAL (Visible only if program is approved in DB) ── */}
        {isProgramApproved && (activeTab === "all" || activeTab === "journal") && (
          <HairProgressionPhotoJournalCard
            photos={profile.photos}
            treatmentStartDate={profile.treatmentStartDate}
            onAddPhoto={handleAddPhoto}
            onDeletePhoto={handleDeletePhoto}
          />
        )}

        {/* ── TAB: NORWOOD / LUDWIG (Visible only if program is approved in DB) ── */}
        {isProgramApproved && (activeTab === "all" || activeTab === "stage") && (
          <NorwoodLudwigAssessmentCard
            assessment={profile.currentStageAssessment}
            onUpdateAssessment={handleUpdateAssessment}
          />
        )}

        {/* ── TAB: SHEDDING LOG (Visible only if program is approved in DB) ── */}
        {isProgramApproved && (activeTab === "all" || activeTab === "shedding") && (
          <HairSheddingDensityLogCard
            logs={profile.sheddingLogs}
            onAddLog={handleAddSheddingLog}
          />
        )}

        {/* ── TAB: DOCTOR CARE ── */}
        {(activeTab === "all" || activeTab === "plans") && (
          <CategoryCards
            categoryTitle="Hair Treatment & Hair Care"
            categoryTagline="Dermatological therapies, follicle density log & medical hair restoration solutions."
            consultationSubtitle="Schedule a 1-on-1 virtual consultation with leading trichologists & hair restoration surgeons."
            productsSubtitle="Purchase medical-grade hair growth serums (Minoxidil 5%), LLLT caps & follicular vitamin complexes."
            accentColor="#EC4899"
            consultationIcon="sparkles"
            productsIcon="cart"
            treatmentPlans={treatmentPlans}
          />
        )}

        {/* ── TAB: TREATMENT HISTORY ── */}
        {activeTab === "history" && (
          <HairPlanHistoryCard historyPlans={historyPlans} />
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ── 2-TAB BOTTOM NAVIGATION (IF USER PRIMARY GOAL) ── */}
      {isUserPrimaryGoal && (
        <VerticalGoalBottomNav goal={goalInfo} activeTab="goal" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  subHeaderNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  subHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
  },
  backButtonText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  headerTitleWrap: {},
  headerCategoryTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  headerSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  tabsWrapper: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 8,
  },
  tabsScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "transparent",
  },
  tabChipActive: {
    backgroundColor: "#EC4899",
  },
  tabChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  tabChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  mainScrollView: {
    flex: 1,
  },
  scrollContentContainer: {
    paddingTop: 14,
    paddingBottom: 24,
  },
  sectionWrap: {
    paddingHorizontal: 16,
  },
  quickVitalsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#FCE7F3",
    shadowColor: "#EC4899",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  quickVitalItem: {
    alignItems: "center",
    flex: 1,
  },
  quickVitalLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  quickVitalVal: {
    fontSize: 12,
    fontWeight: "800",
  },
  quickVitalDivider: {
    width: 1,
    height: 24,
    backgroundColor: "#F1F5F9",
  },
});
