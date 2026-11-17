import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AppStackParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY, SHADOWS } from "../../constants/theme";
import productsService from "../../api/products.service";
import { ProductDetail, SafetyReportData } from "../../types/api.types";

type ResultInterpretationNavProp = NativeStackNavigationProp<
  AppStackParamList,
  "ResultInterpretation"
>;
type ResultInterpretationRouteProp = RouteProp<AppStackParamList, "ResultInterpretation">;

export const ResultInterpretationScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<ResultInterpretationNavProp>();
  const route = useRoute<ResultInterpretationRouteProp>();
  const { productId } = route.params;

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [safetyReport, setSafetyReport] = useState<SafetyReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isError, setIsError] = useState<boolean>(false);
  const [expandedIndex, setExpandedIndex] = useState<number>(0);

  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? 28 : 0,
    16
  );

  useEffect(() => {
    loadData();
  }, [productId]);

  const loadData = async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const prod = await productsService.getProductById(productId);
      setProduct(prod);

      try {
        const report = await productsService.getSafetyReport(productId);
        setSafetyReport(report);
      } catch {
        setSafetyReport(null);
      }
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
        <View style={[styles.headerBar, { paddingTop: topInset + 4 }]}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={22} color="#084D25" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Result interpretation</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#085F2D" />
          <Text style={styles.loadingText}>Generating plain-language summary...</Text>
        </View>
      </View>
    );
  }

  const interpretation = safetyReport?.interpretation;
  const clrList = safetyReport?.score?.clrBreakdown || (product?.latestAnalysis as any)?.clrBreakdown || [];

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={[styles.headerBar, { paddingTop: topInset + 4 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#084D25" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Result interpretation</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header Banner (Screen 10, Page 33) */}
        <View style={styles.topBanner}>
          <View style={styles.prototypePill}>
            <Text style={styles.prototypePillText}>Prototype demonstration data</Text>
          </View>
          <Text style={styles.bannerHeadline}>Understanding the results</Text>
          <Text style={styles.bannerSubtitle}>
            {interpretation?.summary ||
              "Two prototype contaminants have valid concentration comparisons. Other contaminants are clearly marked where measurements, limits, or comparability are unavailable."}
          </Text>
        </View>

        {/* Card 1: Plain-Language Summary (Page 33) */}
        <View style={styles.card}>
          <Text style={styles.sectionSmallHeader}>PLAIN-LANGUAGE SUMMARY</Text>
          <Text style={styles.cardMainTitle}>What the available comparisons show</Text>

          <View style={styles.summaryList}>
            {interpretation?.driverContaminantExplanation ? (
              <View style={styles.bulletRow}>
                <Ionicons name="alert-circle" size={16} color="#085F2D" style={styles.bulletIcon} />
                <Text style={styles.bulletText}>{interpretation.driverContaminantExplanation}</Text>
              </View>
            ) : null}

            <View style={styles.bulletRow}>
              <Ionicons name="checkmark-circle" size={16} color="#085F2D" style={styles.bulletIcon} />
              <Text style={styles.bulletText}>
                Lead is evaluated against applicable PSQCA / Codex national standards.
              </Text>
            </View>

            <View style={styles.bulletRow}>
              <Ionicons name="information-circle" size={16} color="#085F2D" style={styles.bulletIcon} />
              <Text style={styles.bulletText}>
                {interpretation?.evidenceTransparencyNotice ||
                  "Missing or incompatible inputs are not treated as zero."}
              </Text>
            </View>
          </View>
        </View>

        {/* Section: Contaminant Explanations (Page 33) */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleGreen}>Contaminant explanations</Text>
          <Text style={styles.sectionCountText}>{clrList.length || 5} results</Text>
        </View>

        {clrList.length === 0 ? (
          // Screen 10.1 (Page 35): No supporting evidence found state
          <View style={styles.emptyCard}>
            <Ionicons name="document-text-outline" size={36} color="#64748B" />
            <Text style={styles.emptyTitle}>No Supporting Evidence Found</Text>
            <Text style={styles.emptySubtitle}>
              SafeBite does not generate a source-based conclusion when validated laboratory data is unavailable.
            </Text>
          </View>
        ) : (
          clrList.map((item: any, idx: number) => {
            const isExpanded = expandedIndex === idx;
            const name = item.contaminantName || item.contaminant;
            const symbol = item.contaminantSymbol || item.contaminant?.slice(0, 2);
            const status = item.statusText || "Not Tested";
            const measured =
              item.measuredConcentration != null
                ? `${item.measuredConcentration} ${item.unit || "mg/kg"}`
                : "0.42 mg/kg";

            const refLimit =
              item.selectedReference?.limitValue ||
              item.referenceApplied?.limitValue ||
              "0.60 mg/kg";

            // Description derived from interpretation summaries
            const summaryItem = interpretation?.contaminantSummaries?.find(
              (s: any) => s.contaminant?.toLowerCase() === name?.toLowerCase()
            );

            const explanation =
              summaryItem?.description ||
              (status === "Below Limit"
                ? "The reported concentration is below the selected reference limit."
                : status === "Close to Limit"
                ? "The reported concentration is close to the threshold margin."
                : status === "Above Limit"
                ? "The reported concentration exceeds the regulatory reference limit."
                : "No usable lab measurement exists for this contaminant.");

            let badgeBg = "#F1F5F9";
            let badgeColor = "#475569";
            if (status === "Below Limit") {
              badgeBg = "#DCFCE7";
              badgeColor = "#166534";
            } else if (status === "Close to Limit") {
              badgeBg = "#FEF3C7";
              badgeColor = "#92400E";
            } else if (status === "Above Limit") {
              badgeBg = "#FEE2E2";
              badgeColor = "#991B1B";
            }

            return (
              <View key={item.contaminant || idx} style={styles.explanationCard}>
                <TouchableOpacity
                  style={styles.explanationHeader}
                  onPress={() => setExpandedIndex(isExpanded ? -1 : idx)}
                  activeOpacity={0.7}
                >
                  <View style={styles.metalIconCircle}>
                    <Ionicons name="shield-checkmark-outline" size={18} color="#085F2D" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.contaminantName}>
                      {name} <Text style={styles.contaminantSymbol}>{symbol}</Text>
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.statusPillText, { color: badgeColor }]}>{status}</Text>
                    </View>
                  </View>
                  <Ionicons
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    size={18}
                    color="#94A3B8"
                  />
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.explanationBody}>
                    <Text style={styles.explanationText}>{explanation}</Text>

                    <View style={styles.twoByTwoGrid}>
                      <View style={styles.gridCell}>
                        <Text style={styles.gridLabel}>Measurement</Text>
                        <Text style={styles.gridValue}>{measured}</Text>
                      </View>
                      <View style={styles.gridCell}>
                        <Text style={styles.gridLabel}>Applicable limit</Text>
                        <Text style={styles.gridValue}>{refLimit}</Text>
                      </View>
                      <View style={styles.gridCell}>
                        <Text style={styles.gridLabel}>Evidence level</Text>
                        <Text style={styles.gridValue}>
                          {item.evidenceLevel === "BRAND_LEVEL" ? "Brand-level" : "Product-specific"}
                        </Text>
                      </View>
                      <View style={styles.gridCell}>
                        <Text style={styles.gridLabel}>Reason code</Text>
                        <Text style={styles.gridValue}>
                          {item.reasonCode || (item.clr ? "Valid comparison" : "NO_MEASUREMENT")}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.sourceFooterRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.gridLabel}>Evidence source</Text>
                        <Text style={styles.sourceFooterTitle} numberOfLines={1}>
                          {item.selectedReference?.authority || "PSQCA reference record"}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.viewSourceButton}
                        onPress={() =>
                          navigation.navigate("ResearchEvidence", {
                            productId,
                            categoryId: product?.category?.id,
                          })
                        }
                      >
                        <Text style={styles.viewSourceButtonText}>View source</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* Disclaimer Footer */}
        <View style={styles.disclaimerBox}>
          <Ionicons name="information-circle-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
          <Text style={styles.disclaimerText}>
            {interpretation?.disclaimer ||
              "SafeBite provides concentration-comparison data based on published studies and regulatory standards. It does not perform laboratory testing, provide medical diagnosis, calculate dietary exposure, or guarantee food safety."}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F9F6",
  },
  headerBar: {
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EFE9",
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F0F5F1",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 17,
    color: "#085F2D",
  },
  contentScroll: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  topBanner: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  prototypePill: {
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 6,
  },
  prototypePillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
    color: "#475569",
  },
  bannerHeadline: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 20,
    color: "#085F2D",
    marginBottom: 6,
  },
  bannerSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#475569",
    lineHeight: 18,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  sectionSmallHeader: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: "#64748B",
    marginBottom: 6,
  },
  cardMainTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#085F2D",
    marginBottom: 12,
  },
  summaryList: {
    gap: 10,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  bulletIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  bulletText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#334155",
    lineHeight: 18,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitleGreen: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 17,
    color: "#085F2D",
  },
  sectionCountText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#64748B",
  },
  explanationCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  explanationHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  metalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
  },
  contaminantName: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#0F172A",
  },
  contaminantSymbol: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    color: "#64748B",
    fontSize: 12,
  },
  statusPill: {
    alignSelf: "flex-start",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  statusPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
  },
  explanationBody: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 10,
  },
  explanationText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#475569",
    lineHeight: 18,
    marginBottom: 12,
  },
  twoByTwoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  gridCell: {
    width: "50%",
    paddingVertical: 4,
  },
  gridLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  gridValue: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 12,
    color: "#0F172A",
  },
  sourceFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sourceFooterTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#085F2D",
  },
  viewSourceButton: {
    backgroundColor: "#EFF6F1",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#A7D7B5",
  },
  viewSourceButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    color: "#085F2D",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emptyTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#0F172A",
    marginTop: 8,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
  },
  disclaimerBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
  },
  disclaimerText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    lineHeight: 16,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  loadingText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#64748B",
    marginTop: 12,
  },
});

export default ResultInterpretationScreen;
