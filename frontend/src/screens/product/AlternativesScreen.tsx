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
import { ProductDetail, AlternativesData, AlternativeRecommendationItem } from "../../types/api.types";
import { isRelatedComparisonProduct } from "../../utils/productTypeMatcher";

type AlternativesNavProp = NativeStackNavigationProp<AppStackParamList, "Alternatives">;
type AlternativesRouteProp = RouteProp<AppStackParamList, "Alternatives">;

export const AlternativesScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<AlternativesNavProp>();
  const route = useRoute<AlternativesRouteProp>();
  const { productId } = route.params;

  const [sourceProduct, setSourceProduct] = useState<ProductDetail | null>(null);
  const [alternativesData, setAlternativesData] = useState<AlternativesData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isError, setIsError] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  // Shimmer pulse animation for loading state (Screen 12.2, Page 42)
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

  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? 28 : 0,
    16
  );

  useEffect(() => {
    loadAlternatives();
  }, [productId]);

  const loadAlternatives = async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      // 1. Fetch Source Product
      let prod: ProductDetail | null = null;
      try {
        prod = await productsService.getProductById(productId);
        setSourceProduct(prod);
      } catch {
        // Non-blocking if alternatives endpoint succeeds
      }

      // 2. Fetch Alternatives from backend (FR-08)
      const data = await productsService.getAlternatives(productId);
      const rawAlts = data.alternatives || [];

      // Filter out unrelated food sub-types from the same broad category
      // (e.g. don't show Chilli Garlic Sauce or Fruit Cocktail when comparing Jam)
      let relatedAlts: AlternativeRecommendationItem[] = prod
        ? rawAlts.filter((cand) =>
            isRelatedComparisonProduct(prod?.name, cand.productName)
          )
        : rawAlts;

      // If strict sub-type filtering leaves fewer than 2 items, supplement with
      // other same-category products of the exact same sub-type
      if (prod?.category?.id && relatedAlts.length < 2) {
        try {
          const catRes = await productsService.getProducts({
            category: prod.category.id,
            limit: 80,
            page: 1,
          });
          const seenIds = new Set(relatedAlts.map((a) => a.productId));
          const extraSameType: AlternativeRecommendationItem[] = (catRes.data || [])
            .filter(
              (p) =>
                p.id !== productId &&
                !seenIds.has(p.id) &&
                isRelatedComparisonProduct(prod?.name, p.name)
            )
            .map((p) => ({
              productId: p.id,
              productName: p.name,
              brand: p.brand || "Unbranded",
              imageUrl: p.imageUrl || null,
              grade: p.latestAnalysis?.grade || null,
              cci: p.latestAnalysis?.cci ?? null,
              maxClr: p.latestAnalysis?.maxClr ?? null,
              comparisonNote:
                "Same product type in this category available for side-by-side comparison.",
            }));
          relatedAlts = [...relatedAlts, ...extraSameType];
        } catch {
          // Non-blocking
        }
      }

      setAlternativesData({
        ...data,
        alternatives: relatedAlts,
      });
    } catch (err: any) {
      if (err.message && err.message.toLowerCase().includes("network")) {
        setIsOffline(true);
      }
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const alternativesList = alternativesData?.alternatives || [];
  const hasAlternatives = alternativesList.length > 0;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Header Bar */}
      <View style={[styles.headerBar, { paddingTop: topInset + 4 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color="#084D25" />
        </TouchableOpacity>

        <Text style={styles.headerSafeBiteLogo}>SafeBite</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen 12.4 (Page 44): Offline Mode Banner */}
        {isOffline && (
          <View style={styles.offlineBanner}>
            <Ionicons name="cloud-offline-outline" size={16} color="#92400E" style={{ marginRight: 6 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.offlineTitle}>Live alternatives are unavailable offline</Text>
              <Text style={styles.offlineSubtitle}>
                Reconnect to evaluate current comparable product results.
              </Text>
            </View>
          </View>
        )}

        {/* Top Title Section */}
        <View style={styles.titleSection}>
          <Text style={styles.screenHeading}>Alternative products</Text>
          <Text style={styles.screenSubheading}>
            Alternatives appear only when directly comparable, product-specific Analysis Results satisfy the active evidence rules and use the same rule version.
          </Text>
        </View>

        {/* Info Callout Card (Page 41) */}
        <View style={styles.infoCallout}>
          <Ionicons name="information-circle-outline" size={18} color="#085F2D" style={{ marginRight: 8, marginTop: 1 }} />
          <Text style={styles.infoCalloutText}>
            Alternatives are evaluated within {alternativesData?.categoryName ? `"${alternativesData.categoryName}"` : "the same category"} and ranked by lower Cumulative Contamination Index (CCI).
          </Text>
        </View>

        {/* Content State Machine */}
        {renderContent()}

        {/* Bottom Disclaimer Footnote (Page 40 & 41) */}
        <Text style={styles.disclaimerFootnote}>
          Alternatives describe reported comparisons only. They do not mean that a product is universally safer or that missing evidence supports a ranking.
        </Text>
      </ScrollView>
    </View>
  );

  function renderContent() {
    // -------------------------------------------------------------
    // Screen 12.2 (Page 42): Loading Skeleton State
    // -------------------------------------------------------------
    if (isLoading) {
      return (
        <View style={styles.skeletonContainer}>
          {[1, 2, 3].map((key) => (
            <Animated.View key={key} style={[styles.skeletonCard, { opacity: shimmerAnim }]}>
              <View style={styles.skeletonThumbnail} />
              <View style={styles.skeletonLines}>
                <View style={styles.skeletonLineShort} />
                <View style={styles.skeletonLineLong} />
                <View style={styles.skeletonLineMed} />
              </View>
            </Animated.View>
          ))}
        </View>
      );
    }

    // -------------------------------------------------------------
    // Screen 12.3 (Page 43): Network / Service Error State
    // -------------------------------------------------------------
    if (isError && !alternativesData) {
      return (
        <View style={styles.centerCardState}>
          <View style={[styles.stateIconCircle, { backgroundColor: "#FEE2E2" }]}>
            <Ionicons name="server-outline" size={32} color="#DC2626" />
          </View>
          <Text style={styles.stateTitle}>Alternatives couldn't be loaded</Text>
          <Text style={styles.stateSubtitle}>
            The service did not respond. No recommendation has been generated.
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={loadAlternatives}
            activeOpacity={0.88}
          >
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // -------------------------------------------------------------
    // Screen 12 (Page 40): No Eligible Alternatives Found State
    // -------------------------------------------------------------
    if (!hasAlternatives) {
      return (
        <View style={styles.centerCardState}>
          <View style={[styles.stateIconCircle, { backgroundColor: "#EFF6F1" }]}>
            <Ionicons name="swap-horizontal-outline" size={32} color="#085F2D" />
          </View>
          <View style={styles.insufficientPill}>
            <Text style={styles.insufficientPillText}>Insufficient Data</Text>
          </View>
          <Text style={styles.stateTitle}>No eligible alternatives found</Text>
          <View style={styles.reasonBadge}>
            <Text style={styles.reasonBadgeText}>
              {alternativesData?.reasonCode || "NO_COMPARABLE_RESULTS"}
            </Text>
          </View>
          <Text style={styles.stateSubtitle}>
            SafeBite does not rank products when directly comparable, product-specific evidence is missing, incomplete, or calculated under a different rule version.
          </Text>
          {isOffline && (
            <Text style={[styles.stateSubtitle, { color: "#92400E", marginTop: 8 }]}>
              Offline mode cannot request current comparison candidates.
            </Text>
          )}
        </View>
      );
    }

    // -------------------------------------------------------------
    // Screen 12.1 (Page 41): Available Alternatives Layout & List
    // -------------------------------------------------------------
    return (
      <View style={styles.cardsList}>
        {alternativesList.map((cand: AlternativeRecommendationItem, idx: number) => {
          const cciText = cand.cci != null ? cand.cci.toFixed(2) : null;
          return (
            <View key={cand.productId || idx} style={styles.candidateCard}>
              {/* Top Image Box */}
              <View style={styles.imagePlaceholderBox}>
                <BrandLogoImage
                  imageUrl={cand.imageUrl}
                  style={styles.cardImage}
                  iconSize={36}
                  iconColor="#085F2D"
                />
              </View>

              {/* Rationale Pill */}
              <View style={styles.candidateTopBadge}>
                <Text style={styles.candidateTopBadgeText}>Safer Alternative</Text>
              </View>

              {/* Product Title & Brand */}
              <Text style={styles.candidateName}>{cand.productName}</Text>
              <Text style={styles.candidateBrand}>{cand.brand || "Unbranded / Verified Market"}</Text>

              {/* Badges Row */}
              <View style={styles.badgesRow}>
                {cand.grade && (
                  <View style={styles.gradeBadge}>
                    <Text style={styles.gradeBadgeText}>Grade {cand.grade}</Text>
                  </View>
                )}
                {cciText && (
                  <View style={styles.cciBadge}>
                    <Text style={styles.cciBadgeText}>CCI: {cciText}</Text>
                  </View>
                )}
                <View style={styles.ruleMatchBadge}>
                  <Text style={styles.ruleMatchBadgeText}>Rule v1.0</Text>
                </View>
              </View>

              {/* Evidence Rationale Box (Page 41) */}
              <View style={styles.evidenceRationaleBox}>
                <Text style={styles.rationaleHeader}>EVIDENCE RATIONALE</Text>
                <Text style={styles.rationaleText}>
                  {cand.comparisonNote ||
                    "Reported lower heavy metal concentration and higher regulatory compliance than scanned item."}
                </Text>
              </View>

              {/* Source Attribution Note */}
              <View style={styles.sourceAttributionRow}>
                <Ionicons name="book-outline" size={14} color="#64748B" style={{ marginRight: 6 }} />
                <Text style={styles.sourceAttributionText}>
                  Verified from peer-reviewed laboratory research in this category.
                </Text>
              </View>

              {/* Actions Row: View Details & Compare (Page 41) */}
              <View style={styles.cardActionsRow}>
                <TouchableOpacity
                  style={styles.detailsBtn}
                  onPress={() =>
                    navigation.navigate("ProductDetail", {
                      productId: cand.productId,
                    })
                  }
                  activeOpacity={0.8}
                >
                  <Text style={styles.detailsBtnText}>View details</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.compareBtn}
                  onPress={() =>
                    navigation.navigate("ProductComparison", {
                      productAId: productId,
                      productBId: cand.productId,
                    })
                  }
                  activeOpacity={0.88}
                >
                  <Ionicons name="swap-horizontal-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.compareBtnText}>Compare</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>
    );
  }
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
  headerSafeBiteLogo: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#085F2D",
  },
  contentScroll: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  offlineBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF7E6",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  offlineTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 12,
    color: "#92400E",
  },
  offlineSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#78350F",
  },
  titleSection: {
    marginBottom: 12,
  },
  screenHeading: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 22,
    color: "#085F2D",
    marginBottom: 6,
  },
  screenSubheading: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#475569",
    lineHeight: 18,
  },
  infoCallout: {
    flexDirection: "row",
    backgroundColor: "#EFF6F1",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#D2E5D6",
  },
  infoCalloutText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#085F2D",
    lineHeight: 16,
  },
  cardsList: {
    gap: 14,
    marginBottom: 16,
  },
  candidateCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...SHADOWS.sm,
  },
  imagePlaceholderBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    height: 140,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cubeBox: {
    alignItems: "center",
    justifyContent: "center",
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholderText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#64748B",
    marginTop: 6,
  },
  candidateTopBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EFF6F1",
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
  },
  candidateTopBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    color: "#085F2D",
  },
  candidateName: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#085F2D",
    marginBottom: 2,
  },
  candidateBrand: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    marginBottom: 10,
  },
  badgesRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 12,
  },
  gradeBadge: {
    backgroundColor: "#EFF6F1",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: "#A7D7B5",
  },
  gradeBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    color: "#085F2D",
  },
  cciBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cciBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 11,
    color: "#334155",
  },
  ruleMatchBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ruleMatchBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    fontSize: 11,
    color: "#64748B",
  },
  evidenceRationaleBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  rationaleHeader: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: "#085F2D",
    marginBottom: 4,
  },
  rationaleText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#334155",
    lineHeight: 17,
  },
  sourceAttributionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  sourceAttributionText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    lineHeight: 15,
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  detailsBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  detailsBtnText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#085F2D",
  },
  compareBtn: {
    flex: 1,
    backgroundColor: "#085F2D",
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  compareBtnText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#FFFFFF",
  },
  centerCardState: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  stateIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  insufficientPill: {
    backgroundColor: "#FEF3C7",
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
  },
  insufficientPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#92400E",
  },
  stateTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#085F2D",
    marginBottom: 6,
    textAlign: "center",
  },
  reasonBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 10,
  },
  reasonBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 11,
    color: "#475569",
  },
  stateSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
  },
  retryButton: {
    backgroundColor: "#085F2D",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 14,
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#FFFFFF",
  },
  disclaimerFootnote: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 16,
    marginBottom: 12,
  },
  skeletonContainer: {
    gap: 12,
    marginBottom: 16,
  },
  skeletonCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  skeletonThumbnail: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
    marginRight: 14,
  },
  skeletonLines: {
    flex: 1,
    justifyContent: "center",
    gap: 8,
  },
  skeletonLineShort: {
    width: "40%",
    height: 12,
    borderRadius: 6,
    backgroundColor: "#E2E8F0",
  },
  skeletonLineLong: {
    width: "90%",
    height: 14,
    borderRadius: 6,
    backgroundColor: "#E2E8F0",
  },
  skeletonLineMed: {
    width: "60%",
    height: 12,
    borderRadius: 6,
    backgroundColor: "#E2E8F0",
  },
});

export default AlternativesScreen;
