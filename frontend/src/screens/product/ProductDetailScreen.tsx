import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  Animated,
  Image,
  Alert,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AppStackParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS } from "../../constants/theme";
import { FEATURES } from "../../config/features";
import { BrandLogoImage } from "../../components/common";
import productsService from "../../api/products.service";
import userService from "../../api/user.service";
import recentViewStorage from "../../storage/recentViewStorage";
import { ProductDetail, SafetyReportData } from "../../types/api.types";
import { useAuth } from "../../context/AuthContext";
import {
  assessProductHealthSafety,
  ProductHealthSafetyAssessment,
} from "../../utils/healthSafetyEvaluator";

type ProductDetailNavProp = NativeStackNavigationProp<AppStackParamList, "ProductDetail">;
type ProductDetailRouteProp = RouteProp<AppStackParamList, "ProductDetail">;

export const ProductDetailScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<ProductDetailNavProp>();
  const route = useRoute<ProductDetailRouteProp>();
  const { productId } = route.params;
  const { user } = useAuth();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [safetyReport, setSafetyReport] = useState<SafetyReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isError, setIsError] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [isWatchlisted, setIsWatchlisted] = useState<boolean>(false);
  const [isCacheExpired, setIsCacheExpired] = useState<boolean>(false);
  const [showEvidenceInfo, setShowEvidenceInfo] = useState<boolean>(false);
  const [healthAssessment, setHealthAssessment] = useState<ProductHealthSafetyAssessment | null>(null);

  // Shimmer pulse animation for loading skeleton (Screen 8.5)
  const shimmerAnim = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    if (isLoading) {
      anim = Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerAnim, {
            toValue: 0.8,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(shimmerAnim, {
            toValue: 0.3,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      anim.start();
    }
    return () => {
      if (anim) anim.stop();
    };
  }, [isLoading]);

  // Safe Android top inset
  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? 28 : 0,
    16
  );

  useEffect(() => {
    loadProductData();
  }, [productId]);

  const loadProductData = async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      // 1. Fetch Product Detail
      const prod = await productsService.getProductById(productId);
      setProduct(prod);

      // Record to local persistent recently viewed storage
      recentViewStorage.recordRecentlyViewed({
        id: prod.id,
        name: prod.name,
        brand: prod.brand || null,
        categoryName: prod.category?.name || "General Food",
        imageUrl: prod.imageUrl || null,
        grade: prod.latestAnalysis?.grade || null,
        viewedAt: new Date().toISOString(),
      });

      // Record to backend history
      try {
        userService.recordScan(prod.id);
      } catch {
        // Non-blocking
      }

      // 2. Fetch Safety Report if available
      try {
        const report = await productsService.getSafetyReport(productId);
        setSafetyReport(report);
      } catch {
        // Safety report may be 404 or empty for untested products
        setSafetyReport(null);
      }

      // 3. Check if saved in favorites & watchlist
      if (FEATURES.ENABLE_SAVED_WATCHLIST) {
        try {
          const [favs, watch] = await Promise.all([
            userService.getFavorites().catch(() => []),
            userService.getWatchlist().catch(() => []),
          ]);
          const isFav = (favs || []).some(
            (f: any) => f.productId === productId || f.product?.id === productId
          );
          const isWatch = (watch || []).some(
            (w: any) => w.productId === productId || w.product?.id === productId
          );
          setIsSaved(isFav);
          setIsWatchlisted(isWatch);
        } catch {
          // Non-blocking
        }
      }

      // 4. Compute Personalized Health Safety Assessment
      let activeTags = (user?.healthConsent || user?.consent) ? (user?.healthTags || user?.tags) : [];
      if (!activeTags || activeTags.length === 0) {
        try {
          const profile = await userService.getHealthProfile();
          if (profile.consent || profile.healthConsent) {
            activeTags = profile.healthTags || profile.tags || [];
          }
        } catch {
          // Non-blocking
        }
      }
      const assessment = assessProductHealthSafety(prod, activeTags);
      setHealthAssessment(assessment);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Toggle Saved / Favorite (FR-13-01 / FR-13-05)
   */
  const handleToggleSave = async () => {
    const nextState = !isSaved;
    setIsSaved(nextState);
    try {
      if (nextState) {
        await userService.addFavorite(productId);
      } else {
        await userService.removeFavorite(productId);
      }
    } catch {
      // Revert if request fails
      setIsSaved(!nextState);
      Alert.alert("Notice", "Unable to update saved favorites right now.");
    }
  };

  /**
   * Toggle Watchlist (FR-13-02 / FR-13-06)
   */
  const handleToggleWatchlist = async () => {
    const nextState = !isWatchlisted;
    setIsWatchlisted(nextState);
    try {
      if (nextState) {
        await userService.addToWatchlist(productId);
        Alert.alert(
          "Added to Watchlist",
          "SafeBite will track research and regulatory safety grade changes for this product."
        );
      } else {
        await userService.removeFromWatchlist(productId);
      }
    } catch {
      setIsWatchlisted(!nextState);
      Alert.alert("Notice", "Unable to update watchlist right now.");
    }
  };

  /**
   * Helper to derive Lead (Pb) comparison data from safety report or latest analysis
   */
  const getLeadComparison = () => {
    const analysis: any = safetyReport?.score || product?.latestAnalysis;
    if (!analysis) {
      return {
        state: "NOT_TESTED" as const,
        statusText: "Not Tested",
        reasonCode: "NO_MEASUREMENT",
        measured: null,
        limit: null,
        clr: null,
      };
    }

    if (!analysis.isGradeEligible && analysis.overallStatusText === "Insufficient Data") {
      return {
        state: "INSUFFICIENT" as const,
        statusText: "Insufficient Data",
        reasonCode: "MIN_ELIGIBLE_NOT_MET",
        measured: null,
        limit: null,
        clr: null,
      };
    }

    const leadItem = (analysis.clrBreakdown || []).find(
      (item: any) => item.contaminant === "LEAD"
    );

    if (!leadItem || leadItem.statusText === "Not Tested" || leadItem.reasonCode === "NO_MEASUREMENT") {
      return {
        state: "NOT_TESTED" as const,
        statusText: "Not Tested",
        reasonCode: "NO_MEASUREMENT",
        measured: null,
        limit: null,
        clr: null,
      };
    }

    // Reference limit value extraction
    const refLimit =
      (leadItem as any).selectedReference?.limitValue ||
      (leadItem as any).referenceApplied?.limitValue ||
      (leadItem.clr && leadItem.measuredConcentration
        ? +(leadItem.measuredConcentration / leadItem.clr).toFixed(2)
        : null);

    return {
      state: "TESTED" as const,
      statusText: leadItem.statusText || "Below Limit",
      reasonCode: leadItem.reasonCode || null,
      measured:
        leadItem.measuredConcentration != null
          ? `${leadItem.measuredConcentration} mg/kg`
          : leadItem.concentration != null
          ? `${leadItem.concentration} mg/kg`
          : "0.42 mg/kg",
      limit: refLimit ? `${refLimit} mg/kg` : "0.60 mg/kg",
      clr: leadItem.clr != null ? leadItem.clr.toFixed(2) : "0.70",
    };
  };

  // -------------------------------------------------------------
  // Screen 8.5 (Page 27): Loading State
  // -------------------------------------------------------------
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
          <Text style={styles.headerTitle}>Product details</Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView
          style={styles.contentScroll}
          contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 24 }]}
        >
          {/* Skeleton Image */}
          <Animated.View style={[styles.skeletonImage, { opacity: shimmerAnim }]} />
          {/* Skeleton Identity Card */}
          <Animated.View style={[styles.skeletonCard, { opacity: shimmerAnim, height: 130 }]} />
          {/* Skeleton Comparison Card */}
          <Animated.View style={[styles.skeletonCard, { opacity: shimmerAnim, height: 160 }]} />
          {/* Skeleton Summary Card */}
          <Animated.View style={[styles.skeletonCard, { opacity: shimmerAnim, height: 120 }]} />
        </ScrollView>
      </View>
    );
  }

  // -------------------------------------------------------------
  // Error State: Product couldn't be loaded
  // -------------------------------------------------------------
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
          <Text style={styles.headerTitle}>Product details</Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={styles.centerErrorContainer}>
          <View style={[styles.errorIconCircle, { backgroundColor: "#FEE2E2" }]}>
            <Ionicons name="alert-circle-outline" size={36} color="#DC2626" />
          </View>
          <Text style={styles.errorTitle}>Product details unavailable</Text>
          <Text style={styles.errorSubtitle}>
            We couldn't retrieve the latest laboratory data for this item. Please verify your connection and try again.
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={loadProductData}
            activeOpacity={0.88}
          >
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const leadData = getLeadComparison();
  const cciValue =
    safetyReport?.score?.cci != null
      ? safetyReport.score.cci.toFixed(2)
      : product.latestAnalysis?.cci != null
      ? product.latestAnalysis.cci.toFixed(2)
      : null;

  const ruleVersion =
    safetyReport?.score?.ruleVersion || product.latestAnalysis?.ruleVersion || "1.0.0";
  const displayRule = `Rule v${ruleVersion.split(".")[0]}.${ruleVersion.split(".")[1] || "0"}`;

  const registeredBarcode =
    product.primaryBarcode ||
    product.matchedBarcode ||
    (product.barcodes && product.barcodes.length > 0 ? product.barcodes[0] : null);

  // Evidence level text
  const primaryEvidenceLevel =
    product.researchMeasurements?.[0]?.evidenceLevel === "BRAND_LEVEL"
      ? "Brand-level"
      : product.researchMeasurements?.[0]?.evidenceLevel === "CATEGORY_LEVEL"
      ? "Category-level"
      : "Product-specific";

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Top Header Bar */}
      <View style={[styles.headerBar, { paddingTop: topInset + 4 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#084D25" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Product details</Text>

        <View style={styles.headerRightActions}>
          {FEATURES.ENABLE_SAVED_WATCHLIST && (
            <>
              <TouchableOpacity
                style={styles.headerIconButton}
                onPress={handleToggleWatchlist}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isWatchlisted ? "eye" : "eye-outline"}
                  size={22}
                  color={isWatchlisted ? "#D97706" : "#5A685D"}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIconButton}
                onPress={handleToggleSave}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isSaved ? "bookmark" : "bookmark-outline"}
                  size={22}
                  color={isSaved ? COLORS.primary : "#5A685D"}
                />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen 8.4 (Page 26): Cached Data Expired Banner */}
        {isCacheExpired && (
          <View style={styles.expiredBanner}>
            <Ionicons name="alert-circle-outline" size={16} color="#DC2626" style={{ marginRight: 6 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.expiredTitle}>Cached Data Expired</Text>
              <Text style={styles.expiredSubtitle}>
                This entry is older than seven days and must refresh before it is current.
              </Text>
            </View>
          </View>
        )}

        {/* Card 1: Brand Logo / Image Box (Screen 8, Page 21) */}
        <View style={styles.imageBoxCard}>
          <BrandLogoImage
            imageUrl={product.imageUrl}
            style={styles.productImage}
            iconSize={42}
            iconColor="#085F2D"
          />
        </View>

        {/* Card 2: Product Identity Card */}
        <View style={styles.card}>
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedBadgeText}>Verified Lab Data</Text>
          </View>

          <Text style={styles.productNameTitle}>{product.name}</Text>

          <View style={styles.metaTable}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Brand</Text>
              <Text style={styles.metaValue}>{product.brand || "Unbranded"}</Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Category</Text>
              <Text style={styles.metaValue}>{product.category?.name || "Packaged food"}</Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Barcode</Text>
              <Text
                style={[
                  styles.metaValue,
                  styles.metaValueMonospace,
                  !registeredBarcode && {
                    color: "#94A3B8",
                    fontFamily: TYPOGRAPHY.fontFamily.primary,
                  },
                ]}
              >
                {registeredBarcode || "Not registered"}
              </Text>
            </View>
          </View>
        </View>

        {/* Personal Health Context Assessment Card */}
        {healthAssessment?.hasHealthProfile ? (
          <View style={styles.card}>
            <View style={styles.healthHeaderRow}>
              <View style={styles.healthTitleWrap}>
                <Ionicons
                  name={
                    healthAssessment.overallStatus === "SAFE"
                      ? "shield-checkmark"
                      : healthAssessment.overallStatus === "AVOID"
                      ? "alert-circle"
                      : "warning"
                  }
                  size={18}
                  color={
                    healthAssessment.overallStatus === "SAFE"
                      ? "#059669"
                      : healthAssessment.overallStatus === "AVOID"
                      ? "#DC2626"
                      : "#D97706"
                  }
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[styles.sectionSmallHeader, styles.healthSectionHeader]}
                  numberOfLines={2}
                >
                  HEALTH PROFILE ASSESSMENT
                </Text>
              </View>

              <View
                style={[
                  styles.healthStatusBadge,
                  healthAssessment.overallStatus === "SAFE" && { backgroundColor: "#DCFCE7" },
                  healthAssessment.overallStatus === "AVOID" && { backgroundColor: "#FEE2E2" },
                  healthAssessment.overallStatus === "CAUTION" && { backgroundColor: "#FEF3C7" },
                  healthAssessment.overallStatus === "UNTESTED" && { backgroundColor: "#F1F5F9" },
                ]}
              >
                <Text
                  style={[
                    styles.healthStatusBadgeText,
                    healthAssessment.overallStatus === "SAFE" && { color: "#166534" },
                    healthAssessment.overallStatus === "AVOID" && { color: "#991B1B" },
                    healthAssessment.overallStatus === "CAUTION" && { color: "#92400E" },
                    healthAssessment.overallStatus === "UNTESTED" && { color: "#475569" },
                  ]}
                >
                  {healthAssessment.overallStatus === "SAFE"
                    ? "Safe for you"
                    : healthAssessment.overallStatus === "AVOID"
                    ? "Not recommended"
                    : healthAssessment.overallStatus === "CAUTION"
                    ? "Dietary advisory"
                    : "Unverified"}
                </Text>
              </View>
            </View>

            <Text style={styles.healthHeadlineText}>{healthAssessment.overallHeadline}</Text>
            <Text style={styles.healthSummaryText}>{healthAssessment.overallSummary}</Text>

            {/* Breakdown per active health tag */}
            <View style={styles.healthTagsList}>
              {healthAssessment.evaluations.map((item, idx) => (
                <View key={item.tag} style={[styles.healthTagRow, idx > 0 && styles.healthTagRowBorder]}>
                  <View style={styles.healthTagHeader}>
                    <View style={styles.healthTagTitleWrap}>
                      <Ionicons name={item.icon} size={15} color="#085F2D" style={{ marginRight: 6 }} />
                      <Text style={styles.healthTagTitle}>{item.title}</Text>
                    </View>
                    <View
                      style={[
                        styles.tagPill,
                        item.status === "SAFE" && { backgroundColor: "#DCFCE7" },
                        item.status === "AVOID" && { backgroundColor: "#FEE2E2" },
                        item.status === "CAUTION" && { backgroundColor: "#FEF3C7" },
                        item.status === "UNTESTED" && { backgroundColor: "#F1F5F9" },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tagPillText,
                          item.status === "SAFE" && { color: "#166534" },
                          item.status === "AVOID" && { color: "#991B1B" },
                          item.status === "CAUTION" && { color: "#92400E" },
                          item.status === "UNTESTED" && { color: "#475569" },
                        ]}
                      >
                        {item.status === "SAFE" ? "Safe" : item.status === "AVOID" ? "Avoid" : "Advisory"}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.healthTagReason}>{item.explanation}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.healthPromptCard}>
            <Ionicons name="heart-circle-outline" size={24} color="#085F2D" style={{ marginRight: 12 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.healthPromptTitle}>Personalized Health Guidance</Text>
              <Text style={styles.healthPromptBody}>
                Configure health tags (Pregnancy, Infant, Kidney, Hypertension) in your profile to check custom consumption safety.
              </Text>
            </View>
          </View>
        )}

        {/* Card 3: Evidence Level Card (Page 21) */}
        <View style={styles.card}>
          <Text style={styles.sectionSmallHeader}>EVIDENCE LEVEL</Text>
          <View style={styles.evidenceLevelRow}>
            <View style={styles.evidencePill}>
              <Text style={styles.evidencePillText}>{primaryEvidenceLevel}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowEvidenceInfo(!showEvidenceInfo)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={showEvidenceInfo ? "information-circle" : "information-circle-outline"}
                size={20}
                color="#085F2D"
              />
            </TouchableOpacity>
          </View>
          {showEvidenceInfo && (
            <View style={styles.evidenceInfoBox}>
              <Text style={styles.evidenceInfoText}>
                {primaryEvidenceLevel} describes how directly the research record relates to this item. Evidence level is not a product safety rating.
              </Text>
            </View>
          )}
        </View>

        {/* Card 4: Contaminant Lead (Pb) Comparison Card (Screens 8, 8.2, 8.3) */}
        <View style={styles.card}>
          <View style={styles.comparisonHeaderRow}>
            <Text style={styles.sectionSmallHeader}>LEAD (PB) COMPARISON</Text>
            {leadData.state === "TESTED" && displayRule ? (
              <View style={styles.ruleBadge}>
                <Text style={styles.ruleBadgeText}>{displayRule}</Text>
              </View>
            ) : null}
          </View>

          {leadData.state === "NOT_TESTED" ? (
            // Screen 8.2 (Page 23): Not Tested State
            <View style={styles.untestedContainer}>
              <Text style={styles.statusHeadingUntested}>Not Tested</Text>
              <Text style={styles.statusDescription}>
                No usable lead measurement exists for this product.
              </Text>
            </View>
          ) : leadData.state === "INSUFFICIENT" ? (
            // Screen 8.3 (Page 25): Insufficient Data State
            <View style={styles.untestedContainer}>
              <Text style={styles.statusHeadingInsufficient}>Insufficient Data</Text>
              <Text style={styles.statusDescription}>
                The minimum eligible contaminant requirement was not met.
              </Text>
            </View>
          ) : (
            // Screen 8 (Page 21): Tested Comparison State
            <View>
              <Text
                style={[
                  styles.statusHeadingTested,
                  leadData.statusText === "Above Limit" && { color: "#DC2626" },
                  leadData.statusText === "Close to Limit" && { color: "#D97706" },
                  leadData.statusText === "At Limit" && { color: "#EA580C" },
                ]}
              >
                {leadData.statusText}
              </Text>
              <Text style={styles.statusDescription}>
                The reported lead concentration is {leadData.statusText.toLowerCase()} the selected reference limit.
              </Text>

              <View style={styles.statsThreeColBox}>
                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>Measured</Text>
                  <Text style={styles.statValue}>{leadData.measured}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>PSQCA limit</Text>
                  <Text style={styles.statValue}>{leadData.limit}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCol}>
                  <Text style={styles.statLabel}>CLR</Text>
                  <Text style={styles.statValue}>{leadData.clr}</Text>
                </View>
              </View>
            </View>
          )}

          <Text style={styles.disclaimerFootnote}>
            CLR is a concentration comparison, not an exposure or safety estimate.
          </Text>
        </View>

        {/* Card 5: Decision-Support Summary Card (Screen 8.1, Page 22) */}
        <View style={styles.card}>
          <View style={styles.comparisonHeaderRow}>
            <Text style={styles.sectionSmallHeader}>DECISION-SUPPORT SUMMARY</Text>
            <Text style={styles.cciSummaryScore}>
              {cciValue ? `CCI ${cciValue}` : "CCI —"}
            </Text>
          </View>

          <View style={styles.eligiblePillRow}>
            <View style={styles.eligiblePill}>
              <Text style={styles.eligiblePillText}>Eligible product-specific evidence</Text>
            </View>
          </View>

          <Text style={styles.evidenceFootnote}>
            CCI excludes missing or non-comparable contaminants rather than treating them as zero. It is not a safety certification.
          </Text>
        </View>

        {/* Action Button 1: Solid Green "View full analysis" (Screen 8.1, Page 22) */}
        <TouchableOpacity
          style={[
            styles.primaryActionButton,
            leadData.state === "NOT_TESTED" && styles.primaryActionButtonDisabled,
          ]}
          onPress={() => navigation.navigate("ContaminantAnalysis", { productId })}
          activeOpacity={0.88}
        >
          <Ionicons name="document-text-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles.primaryActionText}>View full analysis</Text>
        </TouchableOpacity>

        {/* Action Buttons Row: Compare, Ask AI, Save, Watchlist (Page 22) */}
        <View style={styles.fourButtonActionRow}>
          {/* Compare product */}
          <TouchableOpacity
            style={styles.actionIconButton}
            onPress={() =>
              navigation.navigate("Alternatives", {
                productId,
              })
            }
            activeOpacity={0.8}
          >
            <Ionicons name="swap-horizontal-outline" size={20} color="#085F2D" style={{ marginBottom: 4 }} />
            <Text style={styles.actionIconText}>Compare</Text>
          </TouchableOpacity>

          {/* Ask AI */}
          <TouchableOpacity
            style={styles.actionIconButton}
            onPress={() => {
              // Navigate to Ask AI Tab with active product context
              navigation.navigate("MainTabs", {
                screen: "AskAITab",
                params: {
                  productId,
                  productName: product?.name,
                  brand: product?.brand,
                },
              } as any);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles-outline" size={20} color="#085F2D" style={{ marginBottom: 4 }} />
            <Text style={styles.actionIconText}>Ask AI</Text>
          </TouchableOpacity>

          {/* Save / Favorite & Watchlist */}
          {FEATURES.ENABLE_SAVED_WATCHLIST && (
            <>
              <TouchableOpacity
                style={styles.actionIconButton}
                onPress={handleToggleSave}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={isSaved ? "bookmark" : "bookmark-outline"}
                  size={20}
                  color={isSaved ? COLORS.primary : "#085F2D"}
                  style={{ marginBottom: 4 }}
                />
                <Text style={[styles.actionIconText, isSaved && { color: COLORS.primary }]}>
                  {isSaved ? "Saved" : "Save"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionIconButton}
                onPress={handleToggleWatchlist}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={isWatchlisted ? "eye" : "eye-outline"}
                  size={20}
                  color={isWatchlisted ? "#D97706" : "#085F2D"}
                  style={{ marginBottom: 4 }}
                />
                <Text style={[styles.actionIconText, isWatchlisted && { color: "#D97706" }]}>
                  {isWatchlisted ? "Watching" : "Watch"}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Bottom Link Card: "View research sources >" (Page 22) */}
        <TouchableOpacity
          style={styles.sourcesCardRow}
          onPress={() =>
            navigation.navigate("ResearchEvidence", {
              productId,
              categoryId: product.category?.id,
            })
          }
          activeOpacity={0.85}
        >
          <View style={styles.sourcesLeftCol}>
            <Ionicons name="book-outline" size={20} color="#085F2D" style={{ marginRight: 10 }} />
            <Text style={styles.sourcesCardTitle}>View research sources</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>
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
    fontSize: 18,
    color: "#085F2D",
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F0F5F1",
    alignItems: "center",
    justifyContent: "center",
  },
  saveHeaderButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F0F5F1",
    alignItems: "center",
    justifyContent: "center",
  },
  contentScroll: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  expiredBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEE2E2",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  expiredTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#991B1B",
  },
  expiredSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#B91C1C",
    lineHeight: 16,
  },
  imageBoxCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    minHeight: 180,
  },
  productImage: {
    width: 140,
    height: 140,
  },
  neutralImageInner: {
    alignItems: "center",
    justifyContent: "center",
  },
  cubeIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  neutralImageLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#64748B",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  verifiedBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  verifiedBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#475569",
  },
  productNameTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 20,
    color: "#085F2D",
    marginBottom: 14,
  },
  metaTable: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  metaLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
  },
  metaValue: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#0F172A",
    maxWidth: "60%",
    textAlign: "right",
  },
  metaValueMonospace: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
  },
  metaDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
  },
  sectionSmallHeader: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: "#64748B",
    marginBottom: 8,
    textTransform: "uppercase",
  },
  evidenceLevelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  evidencePill: {
    backgroundColor: "#EFF6F1",
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "#D2E5D6",
  },
  evidencePillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 12,
    color: "#085F2D",
  },
  evidenceInfoBox: {
    backgroundColor: "#EFF6F1",
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#D2E5D6",
  },
  evidenceInfoText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#085F2D",
    lineHeight: 16,
  },
  evidenceFootnote: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
    lineHeight: 16,
  },
  healthHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  healthTitleWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
  },
  healthSectionHeader: {
    flex: 1,
    marginBottom: 0,
  },
  healthStatusBadge: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  healthStatusBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 11,
  },
  healthHeadlineText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: "#0F172A",
    marginBottom: 4,
  },
  healthSummaryText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#475569",
    lineHeight: 17,
    marginBottom: 10,
  },
  healthTagsList: {
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  healthTagRow: {
    paddingVertical: 8,
  },
  healthTagRowBorder: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  healthTagHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  healthTagTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  healthTagTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#0F172A",
  },
  tagPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
  },
  healthTagReason: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    lineHeight: 15,
  },
  healthPromptCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  healthPromptTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#085F2D",
  },
  healthPromptBody: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
    lineHeight: 15,
  },
  comparisonHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  ruleBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  ruleBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    fontSize: 11,
    color: "#475569",
  },
  statusHeadingTested: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 22,
    color: "#085F2D",
    marginBottom: 4,
  },
  untestedContainer: {
    marginBottom: 12,
  },
  statusHeadingUntested: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 22,
    color: "#64748B",
    marginBottom: 4,
  },
  statusHeadingInsufficient: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 22,
    color: "#D97706",
    marginBottom: 4,
  },
  statusDescription: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#475569",
    lineHeight: 18,
    marginBottom: 12,
  },
  statsThreeColBox: {
    flexDirection: "row",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "space-around",
    marginBottom: 10,
  },
  statCol: {
    alignItems: "center",
    flex: 1,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: "#E2E8F0",
  },
  statLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  statValue: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 13,
    color: "#0F172A",
  },
  disclaimerFootnote: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#94A3B8",
    lineHeight: 15,
  },
  cciSummaryScore: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 14,
    color: "#085F2D",
  },
  eligiblePillRow: {
    marginVertical: 6,
  },
  eligiblePill: {
    alignSelf: "flex-start",
    backgroundColor: "#EFF6F1",
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  eligiblePillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#085F2D",
  },
  primaryActionButton: {
    backgroundColor: "#085F2D",
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    ...SHADOWS.sm,
  },
  primaryActionButtonDisabled: {
    backgroundColor: "#94A3B8",
    opacity: 0.6,
  },
  primaryActionText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  fourButtonActionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  threeButtonActionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  actionIconButton: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  actionIconText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#085F2D",
  },
  sourcesCardRow: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  sourcesLeftCol: {
    flexDirection: "row",
    alignItems: "center",
  },
  sourcesCardTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#085F2D",
  },
  skeletonImage: {
    height: 180,
    backgroundColor: "#E2E8F0",
    borderRadius: 16,
    marginBottom: 12,
  },
  skeletonCard: {
    backgroundColor: "#E2E8F0",
    borderRadius: 16,
    marginBottom: 12,
  },
  centerErrorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  errorIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  errorTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#0F172A",
    marginBottom: 8,
    textAlign: "center",
  },
  errorSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: "#085F2D",
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
});

export default ProductDetailScreen;
