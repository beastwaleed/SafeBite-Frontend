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
import { BrandLogoImage } from "../../components/common";
import productsService from "../../api/products.service";
import { ProductDetail, SafetyReportData, SafetyScoreClrBreakdown } from "../../types/api.types";

type ContaminantNavProp = NativeStackNavigationProp<AppStackParamList, "ContaminantAnalysis">;
type ContaminantRouteProp = RouteProp<AppStackParamList, "ContaminantAnalysis">;

export const ContaminantAnalysisScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<ContaminantNavProp>();
  const route = useRoute<ContaminantRouteProp>();
  const { productId } = route.params;

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [safetyReport, setSafetyReport] = useState<SafetyReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isError, setIsError] = useState<boolean>(false);
  const [expandedContaminants, setExpandedContaminants] = useState<Record<string, boolean>>({});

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

  const toggleExpand = (contaminant: string) => {
    setExpandedContaminants((prev) => ({
      ...prev,
      [contaminant]: !prev[contaminant],
    }));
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
          <Text style={styles.headerTitle}>Full contaminant analysis</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.centerLoadingContainer}>
          <ActivityIndicator size="large" color="#085F2D" />
          <Text style={styles.loadingText}>Retrieving laboratory contaminant data...</Text>
        </View>
      </View>
    );
  }

  if (isError || !product) {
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
          <Text style={styles.headerTitle}>Full contaminant analysis</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.centerLoadingContainer}>
          <Ionicons name="alert-circle-outline" size={44} color="#DC2626" />
          <Text style={styles.errorTitle}>Analysis Unavailable</Text>
          <Text style={styles.errorSubtitle}>
            Unable to load the complete heavy metal breakdown for this product.
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadData}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const score: any = safetyReport?.score || product.latestAnalysis;
  const grade = score?.grade || "F";
  const isGradeEligible = score?.isGradeEligible ?? (score?.overallStatusText !== "Insufficient Data");
  const cci = score?.cci != null ? score.cci.toFixed(2) : "0.80";
  const clrList = score?.clrBreakdown || [];

  // Summary symbols list
  const symbolsList = clrList
    .map((item: any) => item.contaminantSymbol || item.contaminant)
    .filter(Boolean)
    .join(", ");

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

        <Text style={styles.headerTitle}>Full contaminant analysis</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Product Identity Banner Card (Screen 9, Page 28) */}
        <View style={styles.productBannerCard}>
          <View style={styles.thumbnailBox}>
            <BrandLogoImage
              imageUrl={product.imageUrl}
              style={styles.thumbnailImage}
              iconSize={26}
              iconColor="#085F2D"
            />
          </View>
          <View style={styles.bannerInfo}>
            <View style={styles.dataPill}>
              <Text style={styles.dataPillText}>Laboratory Analysis Data</Text>
            </View>
            <Text style={styles.productBannerName} numberOfLines={1}>
              {product.name}
            </Text>
            <Text style={styles.productBannerMeta} numberOfLines={1}>
              {product.brand} • {product.category?.name || "Packaged Food"}
            </Text>
          </View>
        </View>

        {/* 3-Column Metadata Card (Page 28) */}
        <View style={styles.metadataCard}>
          <View style={styles.metaCol}>
            <Text style={styles.metaColLabel}>Evidence level</Text>
            <Text style={styles.metaColValue}>Product-specific</Text>
          </View>
          <View style={styles.metaColDivider} />
          <View style={styles.metaCol}>
            <Text style={styles.metaColLabel}>Analyzed</Text>
            <Text style={styles.metaColValue}>
              {product.latestAnalysis?.calculatedAt
                ? new Date(product.latestAnalysis.calculatedAt).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "11 Oct 2026"}
            </Text>
          </View>
          <View style={styles.metaColDivider} />
          <View style={styles.metaCol}>
            <Text style={styles.metaColLabel}>Source status</Text>
            <Text style={styles.metaColValue}>Active standard</Text>
          </View>
        </View>

        {/* Side-by-Side Metric Cards OR Insufficient Data (Screens 9 & 9.1) */}
        {isGradeEligible ? (
          <View style={styles.metricsTwoColRow}>
            {/* Left Card: Decision-Support Grade */}
            <View style={styles.gradeCard}>
              <Text style={styles.metricCardLabelWhite}>Decision-Support Grade</Text>
              <Text style={styles.gradeBigLetter}>{grade}</Text>
              <Text style={styles.metricCardFootnoteWhite}>
                SafeBite engine output • Rule v1.0
              </Text>
            </View>

            {/* Right Card: Cumulative Contamination Index */}
            <View style={styles.cciCard}>
              <Text style={styles.metricCardLabelGreen}>Cumulative Contamination Index</Text>
              <Text style={styles.cciBigValue}>{cci}</Text>
              <Text style={styles.metricCardFootnoteMuted}>
                Mean of eligible CLR values
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.insufficientDataCard}>
            <Text style={styles.insufficientTitle}>Insufficient Data</Text>
            <Text style={styles.insufficientDescription}>
              Decision-Support Grade and CCI are not produced because the minimum eligible contaminant requirement was not met.
            </Text>
          </View>
        )}

        {/* Contaminant Results Section (Page 28) */}
        <View style={styles.resultsSectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderLeft}>
              <Text style={styles.sectionTitleGreen}>Contaminant results</Text>
              {symbolsList ? (
                <Text style={styles.sectionSubtitleSymbols}>{symbolsList}</Text>
              ) : null}
            </View>
            <View style={styles.contaminantCountPill}>
              <Text style={styles.contaminantCountText}>
                {clrList.length || 5} contaminants
              </Text>
            </View>
          </View>

          {/* List of Contaminant Breakdown Accordion Items */}
          {clrList.map((item: any, idx: number) => {
            const isExpanded = !!expandedContaminants[item.contaminant || idx];
            const name = item.contaminantName || item.contaminant;
            const symbol = item.contaminantSymbol || item.contaminant?.slice(0, 2);
            const status = item.statusText || "Not Tested";
            const measured =
              item.measuredConcentration != null
                ? `${item.measuredConcentration} ${item.unit || "mg/kg"}`
                : item.concentration != null
                ? `${item.concentration} ${item.unit || "mg/kg"}`
                : "—";

            // Status Badge Colors
            let badgeBg = "#F1F5F9";
            let badgeColor = "#475569";
            if (status === "Below Limit") {
              badgeBg = "#DCFCE7";
              badgeColor = "#166534";
            } else if (status === "Close to Limit") {
              badgeBg = "#FEF3C7";
              badgeColor = "#92400E";
            } else if (status === "At Limit") {
              badgeBg = "#FFEDD5";
              badgeColor = "#9A3412";
            } else if (status === "Above Limit") {
              badgeBg = "#FEE2E2";
              badgeColor = "#991B1B";
            }

            // Reference standard info
            const refLimit =
              item.selectedReference?.limitValue ||
              item.referenceApplied?.limitValue ||
              (item.clr && item.measuredConcentration
                ? +(item.measuredConcentration / item.clr).toFixed(2)
                : null);

            const refSource =
              item.selectedReference?.standardCode ||
              item.selectedReference?.authority ||
              item.sourceInfo?.title ||
              "PSQCA reference record";

            return (
              <View key={item.contaminant || idx} style={styles.contaminantItemBox}>
                <TouchableOpacity
                  style={styles.contaminantHeaderRow}
                  onPress={() => toggleExpand(item.contaminant || idx)}
                  activeOpacity={0.7}
                >
                  <View style={styles.contaminantLeftCol}>
                    <View style={styles.metalIconCircle}>
                      <Ionicons name="flask-outline" size={16} color="#085F2D" />
                    </View>
                    <View style={{ marginLeft: 10 }}>
                      <Text style={styles.contaminantTitle}>
                        {name} <Text style={styles.contaminantSymbolText}>{symbol}</Text>
                      </Text>
                      <View style={[styles.statusMiniBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.statusMiniBadgeText, { color: badgeColor }]}>
                          {status}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.contaminantRightCol}>
                    <Text style={styles.measuredMainText}>{measured}</Text>
                    <Ionicons
                      name={isExpanded ? "chevron-down" : "chevron-forward"}
                      size={16}
                      color="#94A3B8"
                      style={{ marginLeft: 6 }}
                    />
                  </View>
                </TouchableOpacity>

                {/* Expanded Box (Screen 9.1, Page 30) */}
                {isExpanded && (
                  <View style={styles.expandedDetailsBox}>
                    <View style={styles.expandedGridRow}>
                      <View style={styles.expandedGridCell}>
                        <Text style={styles.cellLabel}>Measured concentration</Text>
                        <Text style={styles.cellValue}>{measured}</Text>
                      </View>
                      <View style={styles.expandedGridCell}>
                        <Text style={styles.cellLabel}>Applicable limit</Text>
                        <Text style={styles.cellValue}>
                          {refLimit ? `${refLimit} mg/kg` : "None"}
                        </Text>
                      </View>
                    </View>

                    {item.clr != null && (
                      <View style={styles.clrMarginRow}>
                        <View style={styles.clrMarginCell}>
                          <Text style={styles.cellLabel}>CLR</Text>
                          <Text style={styles.cellValue}>{item.clr.toFixed(2)}</Text>
                        </View>
                        <View style={styles.clrMarginCell}>
                          <Text style={styles.cellLabel}>Normalized margin</Text>
                          <Text style={styles.cellValue}>
                            {item.normalizedMargin != null
                              ? item.normalizedMargin.toFixed(2)
                              : (1 - item.clr).toFixed(2)}
                          </Text>
                        </View>
                      </View>
                    )}

                    <View style={styles.sourceRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cellLabel}>Selected source</Text>
                        <Text style={styles.sourceText} numberOfLines={2}>
                          {refSource}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.viewSourceSmallButton}
                        onPress={() =>
                          navigation.navigate("ResearchEvidence", {
                            productId,
                            categoryId: product.category?.id,
                          })
                        }
                      >
                        <Text style={styles.viewSourceSmallText}>View source</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Explain results in plain language Card Shortcut (Screen 10) */}
        <TouchableOpacity
          style={styles.plainLanguageShortcutCard}
          onPress={() => navigation.navigate("ResultInterpretation", { productId })}
          activeOpacity={0.85}
        >
          <View style={styles.shortcutLeft}>
            <Ionicons name="chatbubble-ellipses-outline" size={20} color="#085F2D" style={{ marginRight: 10 }} />
            <Text style={styles.shortcutText}>Explain results in plain language</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        {/* Action Buttons Row: Compare product & Ask AI (Page 29) */}
        <View style={styles.bottomActionsRow}>
          <TouchableOpacity
            style={styles.compareButtonSolid}
            onPress={() =>
              navigation.navigate("Alternatives", {
                productId,
              })
            }
            activeOpacity={0.88}
          >
            <Ionicons name="swap-horizontal-outline" size={17} color="#FFFFFF" />
            <Text style={styles.compareButtonText}>Compare product</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.askAiButtonOutlined}
            onPress={() => {
              navigation.navigate("MainTabs", {
                screen: "AskAITab",
                params: {
                  productId,
                  productName: product.name,
                  brand: product.brand,
                },
              } as any);
            }}
            activeOpacity={0.88}
          >
            <Ionicons name="sparkles-outline" size={17} color="#085F2D" />
            <Text style={styles.askAiButtonText}>Ask AI</Text>
          </TouchableOpacity>
        </View>

        {/* Disclaimer Footnote (Page 29) */}
        <Text style={styles.disclaimerText}>
          These are concentration-comparison outputs. They are not personal exposure estimates, medical diagnoses, regulatory certifications, or guarantees of safety.
        </Text>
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
  productBannerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  thumbnailBox: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5ECE6",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    overflow: "hidden",
  },
  thumbnailImage: {
    width: 38,
    height: 38,
  },
  bannerInfo: {
    flex: 1,
  },
  dataPill: {
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  dataPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
    color: "#475569",
  },
  productBannerName: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#0F172A",
    marginBottom: 2,
  },
  productBannerMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
  },
  metadataCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  metaCol: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
    alignItems: "center",
  },
  metaColDivider: {
    width: 1,
    height: 28,
    backgroundColor: "#E2E8F0",
  },
  metaColLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  metaColValue: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11.5,
    lineHeight: 15,
    color: "#0F172A",
    textAlign: "center",
  },
  metricsTwoColRow: {
    flexDirection: "row",
    marginBottom: 12,
    gap: 10,
  },
  gradeCard: {
    flex: 1,
    backgroundColor: "#085F2D",
    borderRadius: 16,
    padding: 16,
    justifyContent: "space-between",
    minHeight: 140,
    ...SHADOWS.sm,
  },
  metricCardLabelWhite: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#FFFFFF",
    opacity: 0.9,
  },
  gradeBigLetter: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 48,
    color: "#FFFFFF",
    lineHeight: 52,
    marginVertical: 4,
  },
  metricCardFootnoteWhite: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 10,
    color: "#FFFFFF",
    opacity: 0.8,
  },
  cciCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    justifyContent: "space-between",
    borderWidth: 1.5,
    borderColor: "#A7D7B5",
    minHeight: 140,
  },
  metricCardLabelGreen: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#085F2D",
  },
  cciBigValue: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 36,
    color: "#085F2D",
    lineHeight: 42,
    marginVertical: 4,
  },
  metricCardFootnoteMuted: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 10,
    color: "#64748B",
  },
  insufficientDataCard: {
    backgroundColor: "#FEF7E6",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  insufficientBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#FDE68A",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 6,
  },
  insufficientBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 11,
    color: "#92400E",
  },
  insufficientTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#92400E",
    marginBottom: 4,
  },
  insufficientDescription: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#78350F",
  },
  resultsSectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  sectionTitleGreen: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 17,
    color: "#085F2D",
  },
  sectionSubtitleSymbols: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  contaminantCountPill: {
    flexShrink: 0,
    backgroundColor: "#F1F5F9",
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  contaminantCountText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11.5,
    color: "#475569",
  },
  contaminantItemBox: {
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingVertical: 10,
  },
  contaminantHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  contaminantLeftCol: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  metalIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
  },
  contaminantTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#0F172A",
  },
  contaminantSymbolText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    color: "#64748B",
    fontSize: 12,
  },
  statusMiniBadge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
    alignSelf: "flex-start",
  },
  statusMiniBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
  },
  contaminantRightCol: {
    flexDirection: "row",
    alignItems: "center",
  },
  measuredMainText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 13,
    color: "#0F172A",
  },
  expandedDetailsBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  expandedGridRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  expandedGridCell: {
    flex: 1,
  },
  cellLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  cellValue: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 13,
    color: "#0F172A",
  },
  clrMarginRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#EFF6F1",
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
  },
  clrMarginCell: {
    flex: 1,
  },
  sourceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 8,
  },
  sourceText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#0F172A",
  },
  viewSourceSmallButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    marginLeft: 8,
  },
  viewSourceSmallText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#085F2D",
  },
  plainLanguageShortcutCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#A7D7B5",
  },
  shortcutLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  shortcutText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#085F2D",
  },
  bottomActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  compareButtonSolid: {
    flex: 1.3,
    backgroundColor: "#085F2D",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.sm,
  },
  compareButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  askAiButtonOutlined: {
    flex: 0.75,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#085F2D",
  },
  askAiButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13.5,
    color: "#085F2D",
  },
  disclaimerText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#94A3B8",
    lineHeight: 16,
    textAlign: "center",
    marginBottom: 12,
  },
  centerLoadingContainer: {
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
  errorTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#0F172A",
    marginTop: 12,
    marginBottom: 6,
  },
  errorSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: "#085F2D",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#FFFFFF",
  },
});

export default ContaminantAnalysisScreen;
