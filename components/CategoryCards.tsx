import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { LongevityPlanSection } from "@/constants/longevityPlans";
import { trackBookConsultation } from "@/lib/metaPixel";
import {
  getRecommendedProtocolForProgram,
  getChecklistForLaser,
  upsertPatientSkinPlan,
} from "@/lib/skinLaser";
import {
  getRecommendedHairProtocol,
  getDailyProtocolForHairType,
  getChecklistForHair,
  upsertPatientHairPlan,
} from "@/lib/hairTreatment";
import {
  isPainRegenerationCategory,
  recordPainConsultationQuerySupabase,
} from "@/lib/painMap";

interface CategoryCardsProps {
  categoryTitle: string;
  categoryTagline?: string;
  consultationSubtitle: string;
  productsSubtitle?: string;
  treatmentPlanSubtitle?: string;
  accentColor: string;
  consultationIcon?: keyof typeof Ionicons.glyphMap;
  productsIcon?: keyof typeof Ionicons.glyphMap;
  treatmentIcon?: keyof typeof Ionicons.glyphMap;
  treatmentPlans?: string[];
  structuredSections?: LongevityPlanSection[];
  scrollEnabled?: boolean;
}

export const CategoryCards: React.FC<CategoryCardsProps> = ({
  categoryTitle,
  consultationSubtitle,
  accentColor,
  consultationIcon = "calendar",
  scrollEnabled = true,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [email, setEmail] = useState("");
  const [selectedPlanTitle, setSelectedPlanTitle] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        if (session.user.user_metadata?.full_name) {
          setName(session.user.user_metadata.full_name);
        }
        if (session.user.email) {
          setEmail(session.user.email);
        }
        if (session.user.phone) {
          setPhone(session.user.phone);
        }
      }
    });
  }, []);

  const handleBookConsultationPress = () => {
    router.push({
      pathname: "/(app)/consultation",
      params: { category: categoryTitle },
    } as any);
  };

  const handleSubmitConsultation = async () => {
    if (!name.trim()) {
      Alert.alert("Missing Information", "Please enter your Name.");
      return;
    }
    if (!phone.trim()) {
      Alert.alert("Missing Information", "Please enter your Phone Number.");
      return;
    }
    if (!age.trim()) {
      Alert.alert("Missing Information", "Please enter your Age.");
      return;
    }
    if (!email.trim()) {
      Alert.alert("Missing Information", "Please enter your Email ID.");
      return;
    }

    setIsSubmitting(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const patientId = sessionData?.session?.user?.id || null;

      const { data: staffData } = await supabase
        .from("staffs")
        .select("id")
        .limit(1)
        .maybeSingle();

      const doctorId = staffData?.id || null;

      const scheduledAt = new Date().toISOString();
      const bookingTitle = selectedPlanTitle
        ? `Book Plan: ${selectedPlanTitle}`
        : `Book Consultation - ${categoryTitle}`;

      const appointmentPayload: Record<string, any> = {
        patient_id: patientId,
        scheduled_at: scheduledAt,
        status: "pending",
        title: bookingTitle,
        type: categoryTitle,
        related_to: categoryTitle,
        notes: `Selected Plan: ${selectedPlanTitle || "General"}, Patient Name: ${name.trim()}, Phone: ${phone.trim()}, Age: ${age.trim()}, Email: ${email.trim()}`,
        plan_details: {
          patient_name: name.trim(),
          phone: phone.trim(),
          age: age.trim(),
          email: email.trim(),
          category: categoryTitle,
          selected_plan: selectedPlanTitle || null,
        },
      };

      if (doctorId) {
        appointmentPayload.doctor_id = doctorId;
      }

      let insertResult = await supabase
        .from("appointments")
        .insert([appointmentPayload]);

      if (
        insertResult.error &&
        (insertResult.error.code === "23503" ||
          insertResult.error.message?.includes("foreign key"))
      ) {
        delete appointmentPayload.doctor_id;
        insertResult = await supabase
          .from("appointments")
          .insert([appointmentPayload]);
      }

      const { error } = insertResult;

      if (error) {
        console.error("Error inserting into appointments table:", error);
        let errorMsg = error.message;
        if (error.code === "42501") {
          errorMsg =
            "Row-Level Security (RLS) policy restricted this insert. Please run the RLS SQL policy for table 'appointments' in Supabase SQL Editor.";
        }
        Alert.alert("Booking Error", errorMsg);
        return;
      }

      setShowModal(false);
      setSelectedPlanTitle("");

      // Record patient skin plan if Skin/Laser category
      if (
        categoryTitle.toLowerCase().includes("skin") &&
        sessionData?.session?.user
      ) {
        try {
          const planName = selectedPlanTitle || "Skin Laser Treatment";
          const recommendedProtocol =
            getRecommendedProtocolForProgram(planName);

          await upsertPatientSkinPlan({
            user_id: sessionData.session.user.id,
            program_name: planName,
            status: "pending",
            assigned_protocol: recommendedProtocol,
            current_day: 1,
            comfort_level: 3,
            checklists: getChecklistForLaser(recommendedProtocol),
          });
        } catch (_) {}
      }

      // Record patient hair plan if Hair category
      if (
        categoryTitle.toLowerCase().includes("hair") &&
        sessionData?.session?.user
      ) {
        try {
          const planName = selectedPlanTitle || "Medical Hair Restoration";
          const recommendedProtocol = getRecommendedHairProtocol(planName);

          await upsertPatientHairPlan({
            user_id: sessionData.session.user.id,
            program_name: planName,
            status: "pending",
            assigned_protocol: recommendedProtocol,
            current_day: 1,
            daily_protocol: getDailyProtocolForHairType(recommendedProtocol),
            checklists: getChecklistForHair(recommendedProtocol),
          });
        } catch (_) {}
      }

      // Record pain-related query in patient_pain_profiles when Pain & Regeneration category
      if (
        isPainRegenerationCategory(categoryTitle) &&
        sessionData?.session?.user
      ) {
        try {
          await recordPainConsultationQuerySupabase({
            userId: sessionData.session.user.id,
            category: categoryTitle,
            selectedPlan: selectedPlanTitle || null,
            queryText: selectedPlanTitle
              ? `Treatment plan inquiry: ${selectedPlanTitle}`
              : "General Pain & Regeneration consultation inquiry",
            metadata: {
              patient_name: name.trim(),
              phone: phone.trim(),
              age: age.trim(),
              email: email.trim(),
              booked_from: "category_cards_modal",
            },
          });
        } catch (_) {}
      }

      // Meta Tracking: Book Consultation event
      trackBookConsultation({
        doctorId: doctorId || undefined,
        doctorName: selectedPlanTitle
          ? `Genestac: ${selectedPlanTitle}`
          : `Genestac ${categoryTitle} Specialist`,
        specialty: categoryTitle,
        fee: 0,
        appointmentDate: scheduledAt,
      }).catch(() => {});

      Alert.alert(
        "Consultation Booked",
        selectedPlanTitle
          ? `Your booking request for "${selectedPlanTitle}" has been submitted. Our longevity team will reach out shortly.`
          : "Your consultation request has been booked with pending status. Our team will contact you soon.",
        [{ text: "OK" }],
      );
    } catch (err: any) {
      console.error("Unexpected error submitting consultation:", err);
      Alert.alert(
        "Booking Error",
        "An unexpected error occurred. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const Container = scrollEnabled ? ScrollView : View;
  const containerProps = scrollEnabled
    ? {
        style: styles.scrollContainer,
        contentContainerStyle: styles.contentContainer,
        showsVerticalScrollIndicator: false,
      }
    : {
        style: styles.embeddedContainer,
      };

  return (
    <Container {...(containerProps as any)}>
      {/* Card 1: Book Your Consultation */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View
            style={[styles.iconCircle, { backgroundColor: `${accentColor}15` }]}
          >
            <Ionicons name={consultationIcon} size={22} color={accentColor} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.cardTag}>1-ON-1 DOCTOR SESSION</Text>
            <Text style={styles.cardTitle}>Book Your Consultation</Text>
          </View>
        </View>

        <Text style={styles.cardSubtitle}>{consultationSubtitle}</Text>

        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: accentColor }]}
          onPress={handleBookConsultationPress}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>Book Consultation</Text>
          <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Popup Consultation Modal Form */}
      <Modal
        visible={showModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalOverlay}>
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              style={styles.modalKeyboardAvoid}
            >
              <View style={styles.modalCard}>
                {/* Header */}
                <View style={styles.modalHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.modalCategoryBadge,
                        { color: accentColor },
                      ]}
                    >
                      {categoryTitle.toUpperCase()}
                    </Text>
                    <Text style={styles.modalTitle}>Book Consultation</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowModal(false)}
                    style={styles.closeBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="close" size={22} color="#64748B" />
                  </TouchableOpacity>
                </View>

                {selectedPlanTitle ? (
                  <View
                    style={[
                      styles.selectedPlanBanner,
                      { borderColor: `${accentColor}40` },
                    ]}
                  >
                    <View style={styles.selectedPlanBannerLeft}>
                      <Ionicons
                        name="ribbon-outline"
                        size={16}
                        color={accentColor}
                      />
                      <Text
                        style={styles.selectedPlanBannerText}
                        numberOfLines={1}
                      >
                        Selected Plan: {selectedPlanTitle}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedPlanTitle("")}>
                      <Ionicons name="close-circle" size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                ) : null}

                <Text style={styles.modalSubtitle}>
                  Fill in your details below to schedule your consultation with
                  our specialist team.
                </Text>

                {/* Form Fields */}
                <View style={styles.formGroup}>
                  <Text style={styles.inputLabel}>User Name</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter your full name"
                    placeholderTextColor="#94A3B8"
                    value={name}
                    onChangeText={setName}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.inputLabel}>Phone Number</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter your contact number"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </View>

                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.inputLabel}>Age</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. 28"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={age}
                      onChangeText={setAge}
                    />
                  </View>
                  <View style={[styles.formGroup, { flex: 2 }]}>
                    <Text style={styles.inputLabel}>Email ID</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="name@example.com"
                      placeholderTextColor="#94A3B8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      value={email}
                      onChangeText={setEmail}
                    />
                  </View>
                </View>

                {/* Submit Action Buttons */}
                <View style={styles.modalActionsRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => setShowModal(false)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.submitBtn,
                      {
                        backgroundColor: accentColor,
                        opacity: isSubmitting ? 0.7 : 1,
                      },
                    ]}
                    onPress={handleSubmitConsultation}
                    activeOpacity={0.85}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.submitBtnText}>Submit Request</Text>
                        <Ionicons
                          name="checkmark-circle"
                          size={18}
                          color="#FFFFFF"
                        />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </Container>
  );
};

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  embeddedContainer: {
    width: "100%",
    gap: 12,
  },
  contentContainer: {
    padding: 14,
    gap: 12,
    paddingBottom: 30,
  },
  card: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTextWrap: {
    flex: 1,
  },
  cardTag: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  cardSubtitle: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 18,
    marginBottom: 14,
  },
  primaryBtn: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    gap: 8,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  /* Modal Styling */
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-start",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 20,
  },
  modalKeyboardAvoid: {
    width: "100%",
    maxWidth: 480,
    alignItems: "center",
  },
  modalCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  modalCategoryBadge: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  selectedPlanBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
  },
  selectedPlanBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  selectedPlanBannerText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  modalSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 18,
  },
  formGroup: {
    marginBottom: 14,
  },
  formRow: {
    flexDirection: "row",
    gap: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: "#0F172A",
  },
  modalActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
  submitBtn: {
    flex: 2,
    flexDirection: "row",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  /* Treatment Modal Styling */
  treatmentModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
  },
  treatmentModalCard: {
    width: "94%",
    maxWidth: 560,
    height: "88%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 18,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
    display: "flex",
    flexDirection: "column",
  },
  treatmentModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  treatmentModalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  treatmentIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  treatmentModalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  treatmentModalSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
    marginBottom: 12,
    lineHeight: 17,
  },

  /* Structured Headers, Search & Tabs */
  structuredHeaderContainer: {
    marginBottom: 12,
    gap: 10,
  },
  searchBarRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    height: 38,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    paddingHorizontal: 8,
  },
  tabPillsContainer: {
    gap: 6,
    paddingRight: 10,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  tabPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },

  /* Content Scroll Area */
  treatmentListScroll: {
    flex: 1,
    marginBottom: 12,
  },
  treatmentListContent: {
    gap: 14,
    paddingRight: 2,
  },

  /* Section Styling */
  sectionGroup: {
    gap: 10,
    marginBottom: 6,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sectionIconDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionTitleText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    flex: 1,
  },
  sectionBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  sectionBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  sectionSubtitleText: {
    fontSize: 12,
    color: "#64748B",
    marginTop: -4,
    marginBottom: 4,
  },

  /* Structured Card Item */
  structuredCardItem: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 14,
    gap: 8,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  itemHeaderRow: {
    gap: 6,
  },
  itemNameText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    lineHeight: 19,
  },
  priceTagBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  priceTagText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#FFFFFF",
    flexShrink: 1,
    lineHeight: 16,
  },

  /* Meta Tags */
  metaTagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  freqTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  freqTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
  badgeTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeTagText: {
    fontSize: 11,
    fontWeight: "700",
  },
  noteTag: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  noteTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#92400E",
  },

  /* Details Box */
  itemDetailsBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#F1F5F9",
    borderRadius: 8,
    padding: 10,
  },
  itemDetailsText: {
    fontSize: 12,
    color: "#334155",
    lineHeight: 17,
  },

  bookThisPlanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
    marginTop: 2,
    alignSelf: "flex-end",
  },
  bookThisPlanText: {
    fontSize: 12,
    fontWeight: "700",
  },

  /* Simple Fallback View */
  treatmentPlanItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  planNumberBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  planNumberText: {
    fontSize: 12,
    fontWeight: "800",
  },
  treatmentPlanText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
  },

  /* Footer */
  treatmentModalFooter: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  closeActionBtn: {
    width: "100%",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  closeActionBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
