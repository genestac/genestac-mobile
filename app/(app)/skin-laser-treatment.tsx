// app/(app)/skin-laser-treatment.tsx
// Comprehensive Skin & Laser Specialty Care Hub
// Healing Recovery Timeline, AM/PM Skincare Routine Checklist & Completed History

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
  SkinLaserProfile,
  DEFAULT_SKIN_LASER_PROFILE,
  loadSkinLaserProfile,
  saveSkinLaserProfile,
  LaserSession,
  LaserTreatmentType,
  SkincareStep,
  getChecklistForLaser,
  getLaserProtocolMeta,
  getRecommendedProtocolForProgram,
  fetchClinicalProtocolsFromDb,
  fetchClinicalTreatmentPlansFromDb,
  getAllClinicalProtocols,
  clearPatientSkinPlanLocalStorage,
  PatientSkinPlan,
  fetchActivePatientSkinPlan,
  fetchPatientSkinPlanHistory,
  upsertPatientSkinPlan,
  deletePatientSkinPlan,
} from "@/lib/skinLaser";

import { PostLaserHealingCard } from "@/components/skinLaser/PostLaserHealingCard";
import { AmPmSkincareRoutineCard } from "@/components/skinLaser/AmPmSkincareRoutineCard";
import { SkinPlanHistoryCard } from "@/components/skinLaser/SkinPlanHistoryCard";

type ActiveTab = "procedure" | "history";

export default function SkinLaserTreatmentScreen() {
  const [profile, setProfile] = useState<SkinLaserProfile>(
    DEFAULT_SKIN_LASER_PROFILE
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("procedure");
  const [isUserPrimaryGoal, setIsUserPrimaryGoal] = useState<boolean>(false);
  const [patientSkinPlan, setPatientSkinPlan] = useState<PatientSkinPlan | null>(null);
  const [historyPlans, setHistoryPlans] = useState<PatientSkinPlan[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<string[]>(() => {
    const cached = getAllClinicalProtocols();
    return cached.length > 0 ? cached.map((p) => p.meta.type) : [];
  });
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const goalInfo = getPrimaryGoalInfo("Skin Laser Treatment");

  const syncSkinPlanFromDb = useCallback(async (uid: string) => {
    await clearPatientSkinPlanLocalStorage(uid);
    const [plan, history] = await Promise.all([
      fetchActivePatientSkinPlan(uid),
      fetchPatientSkinPlanHistory(uid),
    ]);
    setPatientSkinPlan(plan);
    setHistoryPlans(history);

    if (plan?.status === "approved" && plan.assigned_protocol) {
      const assignedProto = plan.assigned_protocol as LaserTreatmentType;
      setProfile((prev) => ({
        ...prev,
        laserSession: {
          isActive: true,
          laserType: assignedProto,
          sessionDate: plan.treatment_start_date || new Date().toISOString(),
          currentDay: plan.current_day || 1,
          comfortLevel: plan.comfort_level || 3,
          notes: plan.doctor_notes || prev.laserSession.notes,
        },
        checklists:
          plan.checklists && plan.checklists.length > 0
            ? plan.checklists
            : getChecklistForLaser(assignedProto),
      }));
    }
  }, []);

  useEffect(() => {
    async function init() {
      const protocolsDb = await fetchClinicalProtocolsFromDb();
      const dbPlanNames = Object.keys(protocolsDb);
      if (dbPlanNames.length > 0) {
        setTreatmentPlans(dbPlanNames);
      } else {
        const livePlans = await fetchClinicalTreatmentPlansFromDb();
        if (livePlans.length > 0) {
          setTreatmentPlans(livePlans);
        }
      }

      const data = await loadSkinLaserProfile();
      setProfile(data);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id || null;
      setCurrentUserId(uid);

      if (!uid) {
        await clearPatientSkinPlanLocalStorage();
        setPatientSkinPlan(null);
        setHistoryPlans([]);
        return;
      }

      const goal = await fetchUserPrimaryGoal(uid);
      const isGoal =
        !!goal &&
        (goal.toLowerCase().includes("skin") ||
          goal.toLowerCase().includes("laser"));
      setIsUserPrimaryGoal(isGoal);

      await syncSkinPlanFromDb(uid);
    }
    init();
  }, [syncSkinPlanFromDb]);

  useFocusEffect(
    useCallback(() => {
      if (currentUserId) {
        syncSkinPlanFromDb(currentUserId).catch(() => {});
      }
    }, [currentUserId, syncSkinPlanFromDb])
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
    Alert.alert("Sign In Required", "Please sign in to save your clinical skin plan.");
    return null;
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const protocolsDb = await fetchClinicalProtocolsFromDb();
      const dbPlanNames = Object.keys(protocolsDb);
      if (dbPlanNames.length > 0) {
        setTreatmentPlans(dbPlanNames);
      }
      const uid = currentUserId;
      if (uid) {
        await syncSkinPlanFromDb(uid);
      }
    } catch (err) {
      console.warn("onRefresh error in skin laser treatment:", err);
    } finally {
      setRefreshing(false);
    }
  }, [currentUserId, syncSkinPlanFromDb]);

  // Update & persist helper with functional updater support
  const updateProfile = (
    updater: SkinLaserProfile | ((prev: SkinLaserProfile) => SkinLaserProfile)
  ) => {
    setProfile((prev) => {
      const nextProfile = typeof updater === "function" ? updater(prev) : updater;
      saveSkinLaserProfile(nextProfile);
      return nextProfile;
    });
  };

  // 1. LASER HEALING TIMELINE HANDLERS
  const handleUpdateSession = (updated: Partial<LaserSession>) => {
    const nextSession = { ...profile.laserSession, ...updated };
    updateProfile((prev) => ({
      ...prev,
      laserSession: nextSession,
      lastUpdatedDate: new Date().toISOString(),
    }));

    const uid = currentUserId;
    if (uid && patientSkinPlan) {
      const protocol = nextSession.laserType;
      upsertPatientSkinPlan({
        id: patientSkinPlan.id,
        user_id: uid,
        program_name: patientSkinPlan.program_name || protocol,
        assigned_protocol: protocol,
        status: patientSkinPlan.status || "pending",
        current_day: nextSession.currentDay,
        comfort_level: nextSession.comfortLevel,
        doctor_notes: nextSession.notes,
        checklists: profile.checklists,
        treatment_start_date: nextSession.sessionDate?.split("T")[0],
      }).then((saved) => setPatientSkinPlan(saved));
    }
  };

  const handleResetSession = async (
    laserType: LaserTreatmentType,
    sessionDate?: string,
    notes?: string
  ) => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    const meta = getLaserProtocolMeta(laserType);
    const date = sessionDate || new Date().toISOString();
    const finalNotes =
      notes && notes.trim().length > 0
        ? notes.trim()
        : `Started new ${laserType} recovery protocol on ${new Date().toLocaleDateString()}. ${meta.defaultNote}`;

    const newSession: LaserSession = {
      isActive: true,
      laserType,
      sessionDate: date,
      currentDay: 1,
      comfortLevel: 3,
      notes: finalNotes,
    };

    const newChecklists = getChecklistForLaser(laserType);

    updateProfile((prev) => ({
      ...prev,
      laserSession: newSession,
      checklists: newChecklists,
      lastUpdatedDate: new Date().toISOString(),
    }));

    const planToSave: Partial<PatientSkinPlan> & { user_id: string; program_name: string } = {
      id: patientSkinPlan?.id,
      user_id: uid,
      program_name: patientSkinPlan?.program_name || laserType,
      status: patientSkinPlan?.status || "pending",
      assigned_protocol: laserType,
      treatment_start_date: date.split("T")[0],
      current_day: 1,
      comfort_level: 3,
      checklists: newChecklists,
      doctor_notes: finalNotes,
    };

    const saved = await upsertPatientSkinPlan(planToSave);
    setPatientSkinPlan(saved);
  };

  const handleToggleChecklist = (id: string) => {
    const updatedChecklists = profile.checklists.map((c) =>
      c.id === id ? { ...c, completed: !c.completed } : c
    );

    updateProfile((prev) => ({
      ...prev,
      checklists: updatedChecklists,
      lastUpdatedDate: new Date().toISOString(),
    }));

    const uid = currentUserId;
    if (uid && patientSkinPlan) {
      const protocol = profile.laserSession.laserType;
      upsertPatientSkinPlan({
        id: patientSkinPlan.id,
        user_id: uid,
        program_name: patientSkinPlan.program_name || protocol,
        assigned_protocol: protocol,
        status: patientSkinPlan.status || "pending",
        current_day: profile.laserSession.currentDay,
        comfort_level: profile.laserSession.comfortLevel,
        doctor_notes: profile.laserSession.notes,
        checklists: updatedChecklists,
        treatment_start_date: profile.laserSession.sessionDate?.split("T")[0],
      }).then((saved) => setPatientSkinPlan(saved));
    }
  };

  // 1B. CLINICAL PROGRAM & DOCTOR APPROVAL HANDLERS
  const handleSelectProgramAndBook = async (programName: string) => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    const recommendedProtocol = getRecommendedProtocolForProgram(programName);

    const newPlan: Partial<PatientSkinPlan> & { user_id: string; program_name: string } = {
      user_id: uid,
      program_name: programName,
      status: "pending",
      assigned_protocol: recommendedProtocol,
      current_day: 1,
      comfort_level: 3,
      checklists: getChecklistForLaser(recommendedProtocol),
    };

    const saved = await upsertPatientSkinPlan(newPlan);
    setPatientSkinPlan(saved);

    Alert.alert(
      "Program Selected Successfully",
      "Our team will contact you soon."
    );
  };

  const handleResetPlanState = async () => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    await deletePatientSkinPlan(uid);
    setPatientSkinPlan(null);
    const history = await fetchPatientSkinPlanHistory(uid);
    setHistoryPlans(history);
  };

  const handleCompletePlan = async () => {
    const uid = await ensureAuthenticatedUser();
    if (!uid) return;

    const protocol = patientSkinPlan?.assigned_protocol || profile.laserSession.laserType;

    await upsertPatientSkinPlan({
      id: patientSkinPlan?.id,
      user_id: uid,
      program_name: patientSkinPlan?.program_name || protocol,
      assigned_protocol: protocol,
      status: "completed",
      current_day: 7,
      comfort_level: profile.laserSession.comfortLevel,
      checklists: profile.checklists,
      doctor_notes: profile.laserSession.notes,
      treatment_start_date: profile.laserSession.sessionDate?.split("T")[0],
    });

    setPatientSkinPlan(null);
    const history = await fetchPatientSkinPlanHistory(uid);
    setHistoryPlans(history);

    Alert.alert(
      "Program Completed 🎉",
      "Your recovery protocol has been marked completed and saved to Treatment History."
    );
  };

  // 2. AM / PM SKINCARE ROUTINE HANDLERS
  const handleToggleRoutineStep = (stepId: string, category: "AM" | "PM") => {
    const isAm = category === "AM";
    const targetSteps = isAm ? profile.routine.amSteps : profile.routine.pmSteps;
    const updatedSteps = targetSteps.map((s) =>
      s.id === stepId ? { ...s, completed: !s.completed } : s
    );

    // Check if all steps in this category are completed to update streak
    const allDone = updatedSteps.every((s) => s.completed);
    let newStreak = profile.routine.streakDays;
    if (allDone) {
      newStreak += 1;
      Alert.alert(
        "🎉 Routine Completed!",
        `You completed all ${category} skincare steps! Streak increased to ${newStreak} days.`
      );
    }

    const updatedRoutine = {
      ...profile.routine,
      amSteps: isAm ? updatedSteps : profile.routine.amSteps,
      pmSteps: !isAm ? updatedSteps : profile.routine.pmSteps,
      streakDays: newStreak,
    };

    updateProfile({
      ...profile,
      routine: updatedRoutine,
    });
  };

  const handleAddRoutineStep = (
    step: Omit<SkincareStep, "id" | "stepNumber" | "completed">
  ) => {
    const isAm = step.category === "AM";
    const targetSteps = isAm ? profile.routine.amSteps : profile.routine.pmSteps;
    const newStepItem: SkincareStep = {
      ...step,
      id: `${step.category.toLowerCase()}-${Date.now()}`,
      stepNumber: targetSteps.length + 1,
      completed: false,
    };

    const updatedSteps = [...targetSteps, newStepItem];
    const updatedRoutine = {
      ...profile.routine,
      amSteps: isAm ? updatedSteps : profile.routine.amSteps,
      pmSteps: !isAm ? updatedSteps : profile.routine.pmSteps,
    };

    updateProfile({
      ...profile,
      routine: updatedRoutine,
    });
    Alert.alert("Step Added", `${step.name} added to ${step.category} routine.`);
  };

  const handleResetRoutine = (category: "AM" | "PM") => {
    const isAm = category === "AM";
    const targetSteps = isAm ? profile.routine.amSteps : profile.routine.pmSteps;
    const resetSteps = targetSteps.map((s) => ({ ...s, completed: false }));

    const updatedRoutine = {
      ...profile.routine,
      amSteps: isAm ? resetSteps : profile.routine.amSteps,
      pmSteps: !isAm ? resetSteps : profile.routine.pmSteps,
    };

    updateProfile({
      ...profile,
      routine: updatedRoutine,
    });
  };

  // Plan approval status (Only 'approved' unlocks prescribed laser & routines)
  const isPlanApproved =
    patientSkinPlan?.status === "approved" && !!patientSkinPlan.assigned_protocol;

  return (
    <View style={styles.rootContainer}>
      {/* ── TOP APP NAVBAR ── */}
      <TopNavbar userName="User" />

      {/* ── SUBHEADER NAVIGATION: Left Aligned ── */}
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
            <Text style={styles.headerCategoryTitle}>Skin & Laser Care</Text>
            <Text style={styles.headerSubtitle}>
              Aesthetic Dermatology • Recovery & Barrier Care
            </Text>
          </View>
        </View>

        {isUserPrimaryGoal && (
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.push("/(app)/dashboard/profile")}
            activeOpacity={0.7}
          >
            <Ionicons name="person-outline" size={16} color="#0284C7" />
            <Text style={[styles.backButtonText, { color: "#0284C7" }]}>Profile</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── HORIZONTAL CATEGORY FILTER TABS: PROCEDURE & HISTORY ONLY ── */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScrollContent}
        >
          {/* 1. PROCEDURE TAB */}
          <TouchableOpacity
            style={[
              styles.tabChip,
              activeTab === "procedure" && styles.tabChipActive,
            ]}
            onPress={() => setActiveTab("procedure")}
            activeOpacity={0.8}
          >
            <Ionicons
              name="sparkles"
              size={13}
              color={activeTab === "procedure" ? "#FFFFFF" : "#64748B"}
            />
            <Text
              style={[
                styles.tabChipText,
                activeTab === "procedure" && styles.tabChipTextActive,
              ]}
            >
              Procedure
            </Text>
          </TouchableOpacity>

          {/* 2. HISTORY TAB */}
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
            colors={["#0284C7"]}
            tintColor="#0284C7"
          />
        }
      >
        {/* ── TAB 1: PROCEDURE CONTENT ── */}
        {activeTab === "procedure" && (
          <>
            {/* 1. POST-LASER HEALING & RECOVERY TRACKER */}
            <PostLaserHealingCard
              session={profile.laserSession}
              checklists={profile.checklists}
              onUpdateSession={handleUpdateSession}
              onToggleChecklist={handleToggleChecklist}
              onResetSession={handleResetSession}
              patientSkinPlan={patientSkinPlan}
              onSelectProgramAndBook={handleSelectProgramAndBook}
              onResetPlanState={handleResetPlanState}
              onCompletePlan={handleCompletePlan}
            />

            {/* 2. AM / PM SKINCARE ROUTINE CHECKLIST (Visible only if program is approved) */}
            {isPlanApproved && (
              <AmPmSkincareRoutineCard
                routine={profile.routine}
                onToggleStep={handleToggleRoutineStep}
                onAddStep={handleAddRoutineStep}
                onResetRoutine={handleResetRoutine}
              />
            )}

            {/* 3. 1-ON-1 DOCTOR CONSULTATIONS */}
            <View style={styles.categoryCardsSection}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="shield-checkmark" size={16} color="#0284C7" />
                <Text style={styles.sectionHeaderText}>
                  Doctor Consultations
                </Text>
              </View>
              <CategoryCards
                categoryTitle="Skin Laser Treatment"
                categoryTagline="Advanced skincare, laser resurfacing & aesthetic dermatological care."
                consultationSubtitle="Book a consultation with certified laser dermatologists for skin resurfacing & rejuvenation."
                productsSubtitle="Purchase post-laser healing creams, soothing gels & clinical sunscreen protection packs."
                accentColor="#0284C7"
                consultationIcon="sparkles"
                productsIcon="cart"
                treatmentPlans={treatmentPlans}
                scrollEnabled={false}
              />
            </View>
          </>
        )}

        {/* ── TAB 2: COMPLETED SKIN PROGRAMS HISTORY ── */}
        {activeTab === "history" && (
          <SkinPlanHistoryCard historyPlans={historyPlans} />
        )}
      </ScrollView>

      {/* ── BOTTOM NAV FOR USER WHOSE PRIMARY GOAL IS SKIN LASER ── */}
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  subHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  headerTitleWrap: {
    alignItems: "flex-start",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  headerCategoryTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "left",
  },
  headerSubtitle: {
    fontSize: 10,
    fontWeight: "500",
    color: "#64748B",
    marginTop: 1,
    textAlign: "left",
  },
  tabsWrapper: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 8,
  },
  tabsScrollContent: {
    paddingHorizontal: 16,
    gap: 46,
    margin:"auto"
  },
  tabChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  tabChipActive: {
    backgroundColor: "#0284C7",
    borderColor: "#0284C7",
  },
  tabChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  tabChipTextActive: {
    color: "#FFFFFF",
  },
  mainScrollView: {
    flex: 1,
  },
  scrollContentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  categoryCardsSection: {
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  sectionHeaderText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  routineLockedCard: {
    backgroundColor: "#FFFBEB",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FDE68A",
    marginBottom: 16,
  },
  routineLockedIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  routineLockedTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#92400E",
    marginBottom: 6,
    textAlign: "center",
  },
  routineLockedDesc: {
    fontSize: 12,
    color: "#78350F",
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 16,
  },
  routineLockedBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#D97706",
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  routineLockedBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
