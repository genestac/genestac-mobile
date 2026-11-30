// app/(app)/pain-regeneration.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import TopNavbar from '@/components/dashboard/TopNavbar';
import { CategoryCards } from '@/components/CategoryCards';
import { DigitalBodyMap } from '@/components/pain/DigitalBodyMap';
import { PainAssessmentForm } from '@/components/pain/PainAssessmentForm';
import { OutcomeTracker } from '@/components/pain/OutcomeTracker';
import { AIClinicalSummaryModal } from '@/components/pain/AIClinicalSummaryModal';
import { VerticalGoalBottomNav } from '@/components/dashboard/VerticalGoalBottomNav';
import { getPrimaryGoalInfo, fetchUserPrimaryGoal } from '@/lib/primaryGoal';
import { supabase } from '@/lib/supabase';
import {
  BodyRegionId,
  PatientPainMap,
  PatientPainProfile,
  ClinicalAssessment,
  TreatmentOutcome,
  AICClinicalSummaryResult,
  loadPainMapsSupabase,
  savePainMapSupabase,
  deletePainMapSupabase,
  loadPatientPainProfilesSupabase,
  savePatientPainProfileSupabase,
  deletePatientPainProfileSupabase,
  loadTreatmentOutcomesSupabase,
  saveTreatmentOutcomeSupabase,
  deleteTreatmentOutcomeSupabase,
  fetchClinicalPainTreatmentPlansFromDb,
  clearPainLocalStorage,
  generateAIClinicalSummary,
  getBodyRegionLabels,
  buildPainAssessmentQueryText,
} from '@/lib/painMap';

type PainModuleView = 'map' | 'outcomes' | 'compact';

export default function PainRegenerationScreen() {
  const [painView, setPainView] = useState<PainModuleView>('map');
  const [selectedRegions, setSelectedRegions] = useState<BodyRegionId[]>([]);
  
  const [painMaps, setPainMaps] = useState<PatientPainMap[]>([]);
  const [painProfiles, setPainProfiles] = useState<PatientPainProfile[]>([]);
  const [outcomes, setOutcomes] = useState<TreatmentOutcome[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<string[]>([]);
  
  const [aiSummaryModalVisible, setAiSummaryModalVisible] = useState(false);
  const [aiSummaryResult, setAiSummaryResult] = useState<AICClinicalSummaryResult | null>(null);
  const [aiSummaryContext, setAiSummaryContext] = useState<{
    map: PatientPainMap;
    regions: BodyRegionId[];
    labels: string[];
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isUserPrimaryGoal, setIsUserPrimaryGoal] = useState(false);
  const painGoalInfo = getPrimaryGoalInfo('Pain & Regeneration');

  const loadData = useCallback(async (resetSelection = false) => {
    // Clear legacy local storage cache so Supabase DB is the sole source of truth
    await clearPainLocalStorage();

    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const goal = await fetchUserPrimaryGoal(session.user.id);
      const isGoal = !!goal && (goal.toLowerCase().includes('pain') || goal.toLowerCase().includes('regeneration'));
      setIsUserPrimaryGoal(isGoal);
    }
    const [maps, profileQueries, oList, dbPlans] = await Promise.all([
      loadPainMapsSupabase(),
      loadPatientPainProfilesSupabase(),
      loadTreatmentOutcomesSupabase(),
      fetchClinicalPainTreatmentPlansFromDb(),
    ]);
    setPainMaps(maps);
    setPainProfiles(profileQueries);
    setOutcomes(oList);
    setTreatmentPlans(dbPlans);
    if (resetSelection) {
      // Keep body map unselected for clean new assessment entry
      setSelectedRegions([]);
    }
  }, []);

  useEffect(() => {
    loadData(true);
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData(true);
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const handleToggleRegion = (regionId: BodyRegionId) => {
    setSelectedRegions((prev) => {
      if (prev.includes(regionId)) {
        return prev.filter((id) => id !== regionId);
      } else {
        return [...prev, regionId];
      }
    });
  };

  const handleClearRegions = () => {
    setSelectedRegions([]);
  };

  const handleSaveAssessment = async (
    map: PatientPainMap,
    assessment: ClinicalAssessment,
    allRegions?: BodyRegionId[]
  ): Promise<boolean> => {
    let regionsToSave: BodyRegionId[] = [];
    if (allRegions && allRegions.length > 0) {
      regionsToSave = allRegions;
    } else if (Array.isArray(map.body_region)) {
      regionsToSave = map.body_region as BodyRegionId[];
    } else if (map.body_region) {
      regionsToSave = [map.body_region as BodyRegionId];
    }

    if (regionsToSave.length === 0) {
      Alert.alert(
        'Select Pain Area',
        'Please select at least one pain area on the body map before submitting.'
      );
      return false;
    }

    const labelsToSave = getBodyRegionLabels(regionsToSave);

    // Save a single assessment row with array of body_region and body_region_label (always pending on submit)
    const saved = await savePainMapSupabase({
      ...map,
      status: 'pending',
      body_region: regionsToSave,
      body_region_label: labelsToSave,
      additional_regions: regionsToSave.length > 1 ? regionsToSave : undefined,
    });

    if (!saved) {
      return false;
    }

    // Store the pain assessment query inside patient_pain_profiles
    await savePatientPainProfileSupabase({
      pain_map_id: saved.id,
      query_source: 'pain_assessment',
      query_title: `Pain Assessment: ${labelsToSave.join(', ')}`,
      query_text: buildPainAssessmentQueryText(saved, labelsToSave),
      body_regions: regionsToSave,
      body_region_labels: labelsToSave,
      pain_score: map.pain_score,
      pain_types: Array.isArray(map.pain_type) ? map.pain_type : [],
      duration: map.duration,
      aggravating_factors: Array.isArray(map.aggravating_factors) ? map.aggravating_factors : [],
      status: 'pending',
      metadata: {
        notes: map.notes || null,
        diagnosis: assessment.diagnosis || null,
      },
    });

    const [updatedMaps, updatedProfiles] = await Promise.all([
      loadPainMapsSupabase(),
      loadPatientPainProfilesSupabase(),
    ]);
    setPainMaps(updatedMaps);
    setPainProfiles(updatedProfiles);
    // Clear selected regions on body map for new entry
    setSelectedRegions([]);

    const regionNames = labelsToSave.join(', ');

    Alert.alert(
      'Pain Assessment Saved',
      `Assessment recorded for ${regionsToSave.length} ${regionsToSave.length === 1 ? 'area' : 'areas'} (${regionNames}) successfully.`
    );
    return true;
  };

  const handleDeletePainMap = async (mapId: string) => {
    const success = await deletePainMapSupabase(mapId);
    if (success) {
      const updatedMaps = await loadPainMapsSupabase();
      setPainMaps(updatedMaps);
      Alert.alert('Entry Deleted', 'Pain map record removed from database.');
    }
  };

  const handleDeletePainProfile = async (profileId: string) => {
    const success = await deletePatientPainProfileSupabase(profileId);
    if (success) {
      const updatedProfiles = await loadPatientPainProfilesSupabase();
      setPainProfiles(updatedProfiles);
      Alert.alert('Query Deleted', 'Pain profile query removed from database.');
    }
  };

  const handleGenerateAISummary = (
    map: PatientPainMap,
    assessment: ClinicalAssessment,
    allRegions?: BodyRegionId[]
  ) => {
    const summaryResult = generateAIClinicalSummary(map, assessment, allRegions);
    const regions: BodyRegionId[] =
      allRegions && allRegions.length > 0
        ? allRegions
        : Array.isArray(map.body_region)
        ? (map.body_region as BodyRegionId[])
        : map.body_region
        ? [map.body_region as BodyRegionId]
        : [];
    const regionLabels = getBodyRegionLabels(regions);

    setAiSummaryResult(summaryResult);
    setAiSummaryContext({ map, regions, labels: regionLabels });
    setAiSummaryModalVisible(true);

    // Persist generated AI clinical assessment query to patient_pain_profiles
    savePatientPainProfileSupabase({
      query_source: 'ai_assessment',
      query_title: `AI Pain Assessment: ${regionLabels.join(', ') || 'General'}`,
      query_text: summaryResult.summary,
      body_regions: regions,
      body_region_labels: regionLabels,
      pain_score: map.pain_score,
      pain_types: Array.isArray(map.pain_type) ? map.pain_type : [],
      duration: map.duration,
      aggravating_factors: Array.isArray(map.aggravating_factors) ? map.aggravating_factors : [],
      ai_summary: summaryResult.summary,
      ai_risk_level: summaryResult.riskLevel,
      ai_recommendations: summaryResult.recommendations,
      ai_alerts: summaryResult.alerts,
      status: 'pending',
      metadata: {
        notes: map.notes || null,
      },
    })
      .then((savedProfile) => {
        if (savedProfile) {
          loadPatientPainProfilesSupabase().then(setPainProfiles);
        }
      })
      .catch(() => {});
  };

  const handleAddOutcome = async (outcomeData: Omit<TreatmentOutcome, 'id' | 'user_id'>) => {
    await saveTreatmentOutcomeSupabase(outcomeData);
    const updatedOutcomes = await loadTreatmentOutcomesSupabase();
    setOutcomes(updatedOutcomes);
    Alert.alert('Outcome Saved', 'Treatment outcome record saved to Supabase.');
  };

  const handleDeleteOutcome = async (outcomeId: string) => {
    await deleteTreatmentOutcomeSupabase(outcomeId);
    const updatedOutcomes = await loadTreatmentOutcomesSupabase();
    setOutcomes(updatedOutcomes);
    Alert.alert('Outcome Removed', 'Treatment outcome record deleted from Supabase.');
  };

  return (
    <View style={styles.rootContainer}>
      <TopNavbar userName="User" />

      {/* Header Navigation: Left-aligned Category Heading */}
      <View style={styles.subHeaderNavRow}>
        <View style={styles.subHeaderLeft}>
          {!isUserPrimaryGoal && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.push('/(app)')}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={18} color="#0F172A" />
              <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
          )}

          <View style={styles.headerCategoryPill}>
            <Ionicons name="fitness-outline" size={14} color="#DC2626" />
            <Text style={styles.headerCategoryTitle}>Pain & Regeneration</Text>
          </View>
        </View>

        {isUserPrimaryGoal && (
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.push('/(app)/dashboard/profile')}
            activeOpacity={0.7}
          >
            <Ionicons name="person-outline" size={16} color="#DC2626" />
            <Text style={[styles.backButtonText, { color: '#DC2626' }]}>Profile</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#DC2626']}
            tintColor="#DC2626"
          />
        }
      >
        {/* Featured Interactive Digital Pain Map & Clinical Module */}
        <View style={styles.featuredModuleCard}>
          <View style={styles.featuredHeaderRow}>
            <View style={styles.badgeRow}>
              <View style={styles.iconCircle}>
                <Ionicons name="body" size={15} color="#DC2626" />
              </View>
              <View>
                <Text style={styles.featuredTitle}>Digital Pain Map & History</Text>
                
              </View>
            </View>
          </View>

          {/* Navigation Switcher Tabs */}
          <View style={styles.moduleNavRow}>
            <TouchableOpacity
              style={[styles.moduleTab, painView === 'map' && styles.moduleTabActive]}
              onPress={() => setPainView('map')}
              activeOpacity={0.8}
            >
              <Ionicons
                name="body-outline"
                size={14}
                color={painView === 'map' ? '#DC2626' : '#64748B'}
              />
              <Text
                style={[
                  styles.moduleTabText,
                  painView === 'map' && styles.moduleTabTextActive,
                ]}
              >
                Pain
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleTab, painView === 'outcomes' && styles.moduleTabActive]}
              onPress={() => setPainView('outcomes')}
              activeOpacity={0.8}
            >
              <Ionicons
                name="time-outline"
                size={14}
                color={painView === 'outcomes' ? '#DC2626' : '#64748B'}
              />
              <Text
                style={[
                  styles.moduleTabText,
                  painView === 'outcomes' && styles.moduleTabTextActive,
                ]}
              >
                History
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleTab, painView === 'compact' && styles.moduleTabActive]}
              onPress={() => setPainView(painView === 'compact' ? 'map' : 'compact')}
              activeOpacity={0.8}
            >
              <Ionicons
                name={painView === 'compact' ? 'chevron-down' : 'chevron-up'}
                size={14}
                color="#64748B"
              />
              <Text style={styles.moduleTabText}>
                {painView === 'compact' ? 'Expand' : 'Minimize'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Module Inner Content */}
          {painView === 'map' && (
            <View style={styles.moduleInnerContent}>
              <DigitalBodyMap
                selectedRegions={selectedRegions}
                onToggleRegion={handleToggleRegion}
                onClearRegions={handleClearRegions}
                painScore={painMaps[0]?.pain_score || 0}
              />

              <PainAssessmentForm
                selectedRegions={selectedRegions}
                onSubmitAssessment={handleSaveAssessment}
                onGenerateAISummary={handleGenerateAISummary}
              />
            </View>
          )}

          {painView === 'outcomes' && (
            <View style={styles.moduleInnerContent}>
              <OutcomeTracker
                painMaps={painMaps}
                painProfiles={painProfiles}
                outcomes={outcomes}
                onDeletePainMap={handleDeletePainMap}
                onDeletePainProfile={handleDeletePainProfile}
                onAddOutcome={handleAddOutcome}
                onDeleteOutcome={handleDeleteOutcome}
                onSwitchToMap={() => setPainView('map')}
              />
            </View>
          )}

          {painView === 'compact' && (
            <View style={styles.compactBanner}>
              <Ionicons name="checkmark-circle-outline" size={16} color="#DC2626" />
              <Text style={styles.compactBannerText}>
                {painMaps.length > 0
                  ? `Pain Assessment: ${
                      Array.isArray(painMaps[0].body_region_label)
                        ? painMaps[0].body_region_label.join(', ')
                        : painMaps[0].body_region_label
                    } (${painMaps[0].pain_score}/10 Pain Score • Status: ${
                      painMaps[0].status || 'pending'
                    }).`
                  : painProfiles.length > 0
                  ? `${painProfiles[0].query_title} • Status: ${painProfiles[0].status || 'pending'}.`
                  : 'No pain assessment recorded.'}
              </Text>
              <TouchableOpacity onPress={() => setPainView('map')}>
                <Text style={styles.compactOpenLink}>Open Pain Map →</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ORIGINAL PAIN & REGENERATION CATEGORY CARDS & CONSULTATIONS */}
        <View style={styles.categoryCardsSection}>
          <CategoryCards
            categoryTitle="Pain & Regenerative"
            categoryTagline="Joint relief, stem cell therapy & tissue regeneration strategies."
            consultationSubtitle="Book a consultation with pain management specialists & orthopedic regenerative doctors."
            productsSubtitle="Shop collagen peptides, joint recovery formulas, topical gels & support braces."
            accentColor="#DC2626"
            consultationIcon="medkit"
            productsIcon="cart"
            treatmentPlans={treatmentPlans}
            scrollEnabled={false}
          />
        </View>
      </ScrollView>

      {/* AI Clinical Summary Modal */}
      <AIClinicalSummaryModal
        visible={aiSummaryModalVisible}
        onClose={() => setAiSummaryModalVisible(false)}
        result={aiSummaryResult}
        onRequestDoctor={() => {
          const contextPayload = aiSummaryContext
            ? JSON.stringify({
                regions: aiSummaryContext.regions,
                labels: aiSummaryContext.labels,
                painScore: aiSummaryContext.map.pain_score,
                painTypes: aiSummaryContext.map.pain_type,
                duration: aiSummaryContext.map.duration,
                aggravatingFactors: aiSummaryContext.map.aggravating_factors,
                aiSummary: aiSummaryResult?.summary || null,
                aiRiskLevel: aiSummaryResult?.riskLevel || null,
                aiRecommendations: aiSummaryResult?.recommendations || [],
                aiAlerts: aiSummaryResult?.alerts || [],
              })
            : undefined;

          router.push({
            pathname: '/(app)/consultation',
            params: {
              category: 'Pain & Regenerative',
              concern:
                aiSummaryResult?.summary ||
                'Orthopedic & Pain Management Specialist Evaluation',
              ...(contextPayload ? { painContext: contextPayload } : {}),
            },
          } as any);
        }}
      />

      {isUserPrimaryGoal && (
        <VerticalGoalBottomNav goal={painGoalInfo} activeTab="goal" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: { flex: 1, backgroundColor: '#F8FAFC' },
  subHeaderNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  subHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  backButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerCategoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  headerCategoryTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  categoryCardsSection: {
    paddingHorizontal: 16,
    marginTop: 8,
  },
  featuredModuleCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    marginBottom: 8,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  featuredHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  featuredTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  featuredSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  moduleNavRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
    gap: 4,
    marginBottom: 12,
  },
  moduleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  moduleTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  moduleTabText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  moduleTabTextActive: {
    color: '#DC2626',
    fontWeight: '800',
  },
  moduleInnerContent: {
    gap: 12,
  },
  compactBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    padding: 12,
    borderRadius: 12,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  compactBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#991B1B',
    flex: 1,
    marginLeft: 8,
  },
  compactOpenLink: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
    marginLeft: 8,
  },
});
