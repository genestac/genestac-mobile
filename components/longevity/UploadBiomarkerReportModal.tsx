// components/longevity/UploadBiomarkerReportModal.tsx
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { SafeLinearGradient as LinearGradient } from "@/components/ui/SafeLinearGradient";
import { uploadToCloudinary } from "@/lib/cloudinary";
import {
  LONGEVITY_9_BIOMARKERS,
  calculateLevinePhenoAge,
  getBiomarkerStatus,
  PhenoAgeResult,
} from "@/constants/longevityBiomarkers";

// Graceful DocumentPicker import
let DocumentPickerModule: any = null;
try {
  DocumentPickerModule = require("expo-document-picker");
} catch (e) {
  // Graceful fallback to ImagePicker
}

interface UploadBiomarkerReportModalProps {
  visible: boolean;
  onClose: () => void;
  chronoAge: number;
  initialBiomarkers?: Record<string, number>;
  onReportSuccess: (data: {
    chronoAge: number;
    bioAge: number;
    paceOfAging: number;
    mortalityScorePercent: number;
    riskCategory: string;
    biomarkers: Record<string, number>;
    fileName?: string;
    fileUrl?: string;
  }) => Promise<void> | void;
}

export const UploadBiomarkerReportModal: React.FC<
  UploadBiomarkerReportModalProps
> = ({
  visible,
  onClose,
  chronoAge,
  initialBiomarkers,
  onReportSuccess,
}) => {
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedUri, setSelectedUri] = useState<string | null>(null);
  const [selectedMimeType, setSelectedMimeType] = useState<string>("application/pdf");
  const [submitting, setSubmitting] = useState(false);
  const [ageInput, setAgeInput] = useState<string>(
    chronoAge > 0 ? String(chronoAge) : ""
  );
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [overlayHeight, setOverlayHeight] = useState(0);
  const closedOverlayHeightRef = useRef(0);
  const scrollViewRef = useRef<ScrollView>(null);
  const fieldYMapRef = useRef<Record<string, number>>({});
  const biomarkersContainerYRef = useRef(0);

  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  // Form values for the 9 biomarkers (empty unless previously saved in DB)
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    LONGEVITY_9_BIOMARKERS.forEach((b) => {
      const val = initialBiomarkers?.[b.id];
      initial[b.id] = val !== undefined ? String(val) : "";
    });
    return initial;
  });

  // Sync if initialBiomarkers or chronoAge changes
  useEffect(() => {
    if (chronoAge > 0) {
      setAgeInput(String(chronoAge));
    }
    const updated: Record<string, string> = {};
    LONGEVITY_9_BIOMARKERS.forEach((b) => {
      if (initialBiomarkers && initialBiomarkers[b.id] !== undefined) {
        updated[b.id] = String(initialBiomarkers[b.id]);
      } else {
        updated[b.id] = "";
      }
    });
    setValues(updated);
  }, [initialBiomarkers, chronoAge, visible]);

  // Track software keyboard visibility and height for Android & iOS Modal Dialogs
  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      closedOverlayHeightRef.current = 0;
      return;
    }

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  const scrollToField = (key: string, offsetBase = 0) => {
    setTimeout(() => {
      const y = fieldYMapRef.current[key];
      if (typeof y === "number") {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, offsetBase + y - 16),
          animated: true,
        });
      }
    }, 160);
  };

  const baseOverlayHeight =
    closedOverlayHeightRef.current || overlayHeight || windowHeight;
  const osResizedDelta =
    keyboardHeight > 0 && overlayHeight > 0
      ? Math.max(0, baseOverlayHeight - overlayHeight)
      : 0;
  const androidExtraKeyboardPad =
    Platform.OS === "android" && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - osResizedDelta)
      : 0;

  const topSafeMargin = Math.max(insets.top, 20);
  const effectiveBottomSafe = Math.max(insets.bottom, 20);
  const sheetBottomPadding =
    keyboardHeight > 0 ? 12 : effectiveBottomSafe + 12;
  const availableSheetMaxHeight = Math.max(
    300,
    (overlayHeight || windowHeight) -
      topSafeMargin -
      androidExtraKeyboardPad -
      8
  );

  const handleUpdateValue = (id: string, text: string) => {
    setValues((prev) => ({
      ...prev,
      [id]: text,
    }));
  };

  // Pick Document (PDF / Image)
  const handlePickDocument = async () => {
    try {
      if (
        DocumentPickerModule &&
        typeof DocumentPickerModule.getDocumentAsync === "function"
      ) {
        const docResult = await DocumentPickerModule.getDocumentAsync({
          type: ["application/pdf", "image/*", "*/*"],
          copyToCacheDirectory: true,
        });

        if (
          !docResult.canceled &&
          docResult.assets &&
          docResult.assets.length > 0
        ) {
          const asset = docResult.assets[0];
          setSelectedUri(asset.uri);
          setSelectedFileName(asset.name || "Longevity_Lab_Report.pdf");
          setSelectedMimeType(asset.mimeType || "application/pdf");
          return;
        }
      }

      // Fallback to ImagePicker
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Media gallery permission is required to select lab reports."
        );
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
      });

      if (
        !pickerResult.canceled &&
        pickerResult.assets &&
        pickerResult.assets.length > 0
      ) {
        const asset = pickerResult.assets[0];
        setSelectedUri(asset.uri);
        setSelectedFileName(asset.fileName || "Lab_Report_Scan.jpg");
        setSelectedMimeType(asset.mimeType || "image/jpeg");
      }
    } catch (err) {
      console.error("Document pick error:", err);
      Alert.alert(
        "File Error",
        "Could not access document picker. You can enter biomarker values below directly."
      );
    }
  };

  // Take Photo
  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Camera access is required to photograph your lab test."
        );
        return;
      }

      const cameraResult = await ImagePicker.launchCameraAsync({
        quality: 0.8,
      });

      if (
        !cameraResult.canceled &&
        cameraResult.assets &&
        cameraResult.assets.length > 0
      ) {
        const asset = cameraResult.assets[0];
        setSelectedUri(asset.uri);
        setSelectedFileName("Camera_Lab_Report.jpg");
        setSelectedMimeType(asset.mimeType || "image/jpeg");
      }
    } catch (err) {
      console.error("Camera error:", err);
      Alert.alert("Camera Error", "Could not open camera.");
    }
  };

  // Submit & Calculate
  const handleCalculateAndUnlock = async () => {
    Keyboard.dismiss();
    const effectiveAge = parseFloat(ageInput);
    if (isNaN(effectiveAge) || effectiveAge < 12 || effectiveAge > 110) {
      Alert.alert(
        "Age Required",
        "Please enter your chronological age (between 12 and 110) to compute PhenoAge."
      );
      return;
    }

    const parsedNumbers: Record<string, number> = {};
    for (const b of LONGEVITY_9_BIOMARKERS) {
      const raw = parseFloat(values[b.id]);
      if (isNaN(raw) || raw <= 0) {
        Alert.alert(
          "Invalid Value",
          `Please enter a valid number for ${b.name} (${b.testName}).`
        );
        return;
      }
      parsedNumbers[b.id] = raw;
    }

    setSubmitting(true);
    try {
      let uploadedFileUrl: string | undefined;
      if (selectedUri && selectedFileName) {
        try {
          const uploadRes = await uploadToCloudinary(
            {
              uri: selectedUri,
              name: selectedFileName,
              mimeType: selectedMimeType,
            },
            { folder: "longevity-biomarkers" }
          );
          uploadedFileUrl = uploadRes.secureUrl;
        } catch (uploadErr) {
          console.warn("Lab file upload notice (continuing with values):", uploadErr);
        }
      }

      const result: PhenoAgeResult = calculateLevinePhenoAge(
        effectiveAge,
        parsedNumbers
      );

      await onReportSuccess({
        chronoAge: effectiveAge,
        bioAge: result.bioAge,
        paceOfAging: result.paceOfAging,
        mortalityScorePercent: result.mortalityScorePercent,
        riskCategory: result.riskCategory,
        biomarkers: parsedNumbers,
        fileName: selectedFileName || "Manual_Lab_Entry",
        fileUrl: uploadedFileUrl,
      });

      onClose();

      const diff = result.ageDifference;
      const isYounger = diff < 0;
      Alert.alert(
        "Biological Age Unlocked! 🧬",
        `Your Biological Age is ${result.bioAge} years (Pace of aging: ${
          result.paceOfAging
        }x/yr).\n\n${
          isYounger
            ? `Fantastic! You are biologically ${Math.abs(diff)} years younger than your calendar age.`
            : `Your biological age is ${diff} years above calendar age. Target the highlighted out-of-range biomarkers to reverse this.`
        }\n\nYour Epigenetic Biological Age Clock is now saved to your profile!`,
        [{ text: "View Biological Clock" }]
      );
    } catch (err: any) {
      console.error("Calculation error:", err);
      Alert.alert("Error", "Could not calculate biological age. Please check values.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={styles.modalOverlay}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setOverlayHeight(h);
          if (h > closedOverlayHeightRef.current) {
            closedOverlayHeightRef.current = h;
          }
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={[
            styles.keyboardAvoidWrap,
            androidExtraKeyboardPad > 0 && {
              paddingBottom: androidExtraKeyboardPad,
            },
          ]}
        >
          <Pressable style={styles.backdropDismissArea} onPress={Keyboard.dismiss} />
          <View
            style={[
              styles.modalContent,
              {
                maxHeight: availableSheetMaxHeight,
                paddingBottom: sheetBottomPadding,
                paddingLeft: Math.max(insets.left, 20),
                paddingRight: Math.max(insets.right, 20),
              },
            ]}
          >
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleGroup}>
                <View style={styles.headerBadge}>
                  <Ionicons name="document-attach" size={13} color="#059669" />
                  <Text style={styles.headerBadgeText}>REPORT & BIOMARKER INPUT</Text>
                </View>
                <Text style={styles.modalTitle}>Upload Lab Report</Text>
                <Text style={styles.modalSubtitle}>
                  Attach your lab report and enter the 9 biomarker values from your test
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => {
                  Keyboard.dismiss();
                  onClose();
                }}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={scrollViewRef}
              style={styles.scrollArea}
              contentContainerStyle={[
                styles.scrollContent,
                keyboardHeight > 0 && { paddingBottom: 32 },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
            {/* Upload Action Tiles */}
            <View style={styles.uploadTilesRow}>
              <TouchableOpacity
                style={styles.uploadTile}
                onPress={handlePickDocument}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.uploadTileIconBox,
                    { backgroundColor: "#EEF2FF" },
                  ]}
                >
                  <Ionicons name="document-text" size={22} color="#4F46E5" />
                </View>
                <Text style={styles.uploadTileTitle}>Pick Document / PDF</Text>
                <Text style={styles.uploadTileSub}>PDF, PNG or JPG files</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.uploadTile}
                onPress={handleTakePhoto}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.uploadTileIconBox,
                    { backgroundColor: "#ECFDF5" },
                  ]}
                >
                  <Ionicons name="camera" size={22} color="#059669" />
                </View>
                <Text style={styles.uploadTileTitle}>Scan with Camera</Text>
                <Text style={styles.uploadTileSub}>Take a clear lab photo</Text>
              </TouchableOpacity>
            </View>

            {/* Selected File Notice */}
            {selectedFileName && (
              <View style={styles.selectedFileCard}>
                <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedFileName} numberOfLines={1}>
                    {selectedFileName}
                  </Text>
                  <Text style={styles.selectedFileStatus}>
                    Lab document attached. Enter your 9 biomarker values from the report below.
                  </Text>
                </View>
              </View>
            )}

            {/* Chronological Age Input */}
            <View
              style={styles.biomarkerInputCard}
              onLayout={(e) => {
                fieldYMapRef.current.age = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.biomarkerCardHeader}>
                <View style={styles.markerTitleRow}>
                  <View style={styles.badgeNum}>
                    <Ionicons name="person-outline" size={12} color="#4F46E5" />
                  </View>
                  <View>
                    <Text style={styles.markerName}>Chronological Age</Text>
                    <Text style={styles.markerTest}>
                      Required for PhenoAge calculation
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.inputAndRangeRow}>
                <View style={styles.inputBoxContainer}>
                  <TextInput
                    style={styles.biomarkerTextInput}
                    value={ageInput}
                    onChangeText={setAgeInput}
                    onFocus={() => scrollToField("age", 0)}
                    keyboardType="numeric"
                    placeholder="Enter age"
                    placeholderTextColor="#94A3B8"
                  />
                  <Text style={styles.inputUnitText}>yrs</Text>
                </View>
                <View style={styles.normalRangeBox}>
                  <Text style={styles.normalRangeLabel}>Calendar Age:</Text>
                  <Text style={styles.normalRangeValue}>12 – 110 yrs</Text>
                </View>
              </View>
            </View>

            {/* 9 Biomarkers Form Fields */}
            <View style={styles.formSectionHeader}>
              <Text style={styles.formSectionTitle}>
                9 Required Clinical Biomarkers
              </Text>
              <Text style={styles.formSectionSub}>
                Derived from Serum Albumin, Creatinine, Fasting Glucose, CRP & CBC
              </Text>
            </View>

            <View
              style={styles.biomarkersFormContainer}
              onLayout={(e) => {
                biomarkersContainerYRef.current = e.nativeEvent.layout.y;
              }}
            >
              {LONGEVITY_9_BIOMARKERS.map((b) => {
                const numVal = parseFloat(values[b.id]);
                const st = getBiomarkerStatus(b.id, numVal);

                return (
                  <View
                    key={b.id}
                    style={styles.biomarkerInputCard}
                    onLayout={(e) => {
                      fieldYMapRef.current[b.id] = e.nativeEvent.layout.y;
                    }}
                  >
                    {/* Top Row: Number, Name, Test */}
                    <View style={styles.biomarkerCardHeader}>
                      <View style={styles.markerTitleRow}>
                        <View style={styles.badgeNum}>
                          <Text style={styles.badgeNumText}>{b.number}</Text>
                        </View>
                        <View>
                          <Text style={styles.markerName}>{b.name}</Text>
                          <Text style={styles.markerTest}>
                            Test: <Text style={styles.testHighlight}>{b.testName}</Text>
                          </Text>
                        </View>
                      </View>

                      {/* Status Tag */}
                      {!isNaN(numVal) && (
                        <View
                          style={[
                            styles.statusPill,
                            { backgroundColor: st.bgColor },
                          ]}
                        >
                          <Text style={[styles.statusPillText, { color: st.color }]}>
                            {st.label}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Middle: Input & Standard Unit */}
                    <View style={styles.inputAndRangeRow}>
                      <View style={styles.inputBoxContainer}>
                        <TextInput
                          style={styles.biomarkerTextInput}
                          value={values[b.id]}
                          onChangeText={(txt) => handleUpdateValue(b.id, txt)}
                          onFocus={() =>
                            scrollToField(b.id, biomarkersContainerYRef.current)
                          }
                          keyboardType="numeric"
                          placeholder={String(b.defaultValue)}
                          placeholderTextColor="#94A3B8"
                        />
                        <Text style={styles.inputUnitText}>{b.standardUnit}</Text>
                      </View>

                      <View style={styles.normalRangeBox}>
                        <Text style={styles.normalRangeLabel}>Reference:</Text>
                        <Text style={styles.normalRangeValue}>{b.normalRange}</Text>
                      </View>
                    </View>

                    <Text style={styles.markerDesc}>{b.description}</Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* Action Footer */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => {
                Keyboard.dismiss();
                onClose();
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>Close</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
              onPress={handleCalculateAndUnlock}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={["#059669", "#047857"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.submitGradient}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="calculator" size={17} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>
                      Calculate Biological Age
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    justifyContent: "flex-end",
  },
  backdropDismissArea: {
    flex: 1,
    minHeight: 16,
  },
  keyboardAvoidWrap: {
    flex: 1,
    width: "100%",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    overflow: "hidden",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    flexShrink: 0,
  },
  headerTitleGroup: {
    flex: 1,
    paddingRight: 10,
  },
  headerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF5",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 6,
  },
  headerBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#059669",
    letterSpacing: 0.5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  modalSubtitle: {
    fontSize: 12.5,
    color: "#64748B",
    marginTop: 2,
    lineHeight: 17,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: "#F8FAFC",
  },
  scrollArea: {
    marginTop: 12,
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 16,
    gap: 14,
  },
  uploadTilesRow: {
    flexDirection: "row",
    gap: 10,
  },
  uploadTile: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 12,
    alignItems: "center",
  },
  uploadTileIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  uploadTileTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1E293B",
    textAlign: "center",
  },
  uploadTileSub: {
    fontSize: 10.5,
    color: "#64748B",
    marginTop: 2,
    textAlign: "center",
  },
  selectedFileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 12,
    padding: 10,
  },
  selectedFileName: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#065F46",
  },
  selectedFileStatus: {
    fontSize: 11,
    color: "#047857",
    marginTop: 1,
  },
  presetSection: {
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 6,
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  presetBtnsRow: {
    flexDirection: "row",
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 8,
    paddingVertical: 7,
  },
  presetBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#059669",
  },
  formSectionHeader: {
    marginTop: 4,
  },
  formSectionTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1E293B",
  },
  formSectionSub: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  biomarkersFormContainer: {
    gap: 10,
  },
  biomarkerInputCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  biomarkerCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  markerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  badgeNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeNumText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#4F46E5",
  },
  markerName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  markerTest: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  testHighlight: {
    color: "#4F46E5",
    fontWeight: "600",
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  inputAndRangeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inputBoxContainer: {
    flex: 1.2,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  biomarkerTextInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  inputUnitText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#64748B",
    marginLeft: 4,
  },
  normalRangeBox: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: "flex-end",
  },
  normalRangeLabel: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
  },
  normalRangeValue: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  markerDesc: {
    fontSize: 10.5,
    color: "#64748B",
    lineHeight: 14,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    flexShrink: 0,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  submitBtn: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },
});
