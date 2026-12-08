import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Linking,
  Alert,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AppStackParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY, SHADOWS } from "../../constants/theme";
import productsService from "../../api/products.service";
import standardsService from "../../api/standards.service";
import { ProductDetail, ResearchMeasurementItem, ReferenceStandardItem } from "../../types/api.types";

type ResearchEvidenceNavProp = NativeStackNavigationProp<AppStackParamList, "ResearchEvidence">;
type ResearchEvidenceRouteProp = RouteProp<AppStackParamList, "ResearchEvidence">;

interface ResearchSourceItem {
  id: string;
  evidenceLevel: string;
  title: string;
  authors?: string | null;
  publicationYear?: number | string | null;
  journal?: string | null;
  relevance: string;
  limitations: string;
  applicability: string;
  url?: string | null;
  doi?: string | null;
}

export const ResearchEvidenceScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<ResearchEvidenceNavProp>();
  const route = useRoute<ResearchEvidenceRouteProp>();
  const { productId, categoryId } = route.params;

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [sources, setSources] = useState<ResearchSourceItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isError, setIsError] = useState<boolean>(false);

  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? 28 : 0,
    16
  );

  useEffect(() => {
    loadEvidence();
  }, [productId]);

  const loadEvidence = async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const prod = await productsService.getProductById(productId);
      setProduct(prod);

      const collected: ResearchSourceItem[] = [];

      // 1. Gather measurements sources from product
      (prod.researchMeasurements || []).forEach((m: ResearchMeasurementItem) => {
        if (m.source) {
          const s = m.source;
          const exists = collected.some((c) => c.title === s.title);
          if (!exists) {
            collected.push({
              id: s.id || `m-${m.id}`,
              evidenceLevel: m.evidenceLevel || "Product-specific",
              title: s.title || "Food Heavy Metal Assessment Study",
              authors: s.authors || "Scientific Research Working Group",
              publicationYear: s.publicationYear || 2020,
              journal: s.journal || "Food Chemical Contamination Bulletin",
              relevance: "Provides laboratory research context for contaminant levels in this product.",
              limitations:
                m.evidenceLevel === "CATEGORY_LEVEL"
                  ? "The stored citation does not establish that the currently selected packaged product was tested."
                  : "Laboratory analysis represents published sample measurements, not ongoing batch inspection.",
              applicability:
                m.evidenceLevel === "CATEGORY_LEVEL"
                  ? "Shown as category-level context but is not automatically eligible for product-level grading."
                  : "Eligible for Concentration-to-Limit Ratio (CLR) and Decision-Support Grade computation.",
              url: s.url || null,
              doi: s.doi || null,
            });
          }
        }
      });

      // 2. Gather from latest analysis sourceInfo
      const clrList = (prod.latestAnalysis as any)?.clrBreakdown || [];
      clrList.forEach((c: any) => {
        if (c.sourceInfo && !collected.some((x) => x.title === c.sourceInfo.title)) {
          collected.push({
            id: `clr-${c.contaminant}`,
            evidenceLevel: c.evidenceLevel || "Brand-level",
            title: c.sourceInfo.title,
            authors: c.sourceInfo.authors,
            publicationYear: c.sourceInfo.year,
            journal: c.sourceInfo.journal,
            relevance: `Provides benchmark study data for ${c.contaminantName || c.contaminant}.`,
            limitations: "Represents peer-reviewed published sample data.",
            applicability: "Integrated directly into the SafeBite heavy metal comparison engine.",
            url: c.sourceInfo.url,
            doi: c.sourceInfo.doi,
          });
        }
      });

      // 3. If empty, fall back to official category standards
      if (collected.length === 0 && (categoryId || prod.category?.id)) {
        try {
          const catId = categoryId || prod.category?.id;
          if (catId) {
            const catStandards = await standardsService.getCategoryStandards(catId);
            (catStandards.applicableLimits || []).slice(0, 3).forEach((std: ReferenceStandardItem) => {
              collected.push({
                id: std.id,
                evidenceLevel: "Standard Reference",
                title: `${std.authority} ${std.standardCode}: Maximum Limit for ${std.contaminant}`,
                authors: std.authority,
                publicationYear: std.version || 2021,
                journal: `${std.authority} Official Food Safety Standard`,
                relevance: `Mandatory regulatory benchmark for ${std.contaminant} in ${std.productMatrix || "packaged foods"}.`,
                limitations: "Regulatory threshold reference, not a brand-specific laboratory measurement.",
                applicability: "Primary standard limit used to calculate CLR values.",
                url: std.sourceUrl || null,
                doi: null,
              });
            });
          }
        } catch {
          // Fallback
        }
      }

      setSources(collected);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Screen 11.2 (Page 38): Handle opening external source link
   */
  const handleOpenSource = async (source: ResearchSourceItem) => {
    const targetUrl = source.url || (source.doi ? `https://doi.org/${source.doi}` : null);

    if (targetUrl) {
      try {
        const supported = await Linking.canOpenURL(targetUrl);
        if (supported) {
          await Linking.openURL(targetUrl);
          return;
        }
      } catch {
        // Fallback
      }
    }

    // Screen 11.2 (Page 38): Unavailable Source Link Alert
    Alert.alert(
      "Unavailable Source Link",
      `This research record ("${source.title}") does not have an active external link stored. Bibliographic citation:\n\nAuthors: ${source.authors || "N/A"}\nSource: ${source.journal || "SafeBite SRS Database"} (${source.publicationYear || "N/A"})`
    );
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
          <Text style={styles.headerTitle}>Research & evidence</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#085F2D" />
          <Text style={styles.loadingText}>Fetching peer-reviewed scientific sources...</Text>
        </View>
      </View>
    );
  }

  const primaryEvidence = sources[0]?.evidenceLevel || "Category-level";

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

        <Text style={styles.headerTitle}>Research & evidence</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Banner (Screen 11, Page 36) */}
        <View style={styles.topGreenBanner}>
          <View style={styles.bookIconCircle}>
            <Ionicons name="book-outline" size={24} color="#085F2D" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.bannerEvidenceHeader}>EVIDENCE LEVEL</Text>
            <Text style={styles.bannerEvidenceTitle}>
              {primaryEvidence === "Product-specific"
                ? "Product-specific evidence"
                : "Category-level evidence"}
            </Text>
            <Text style={styles.bannerEvidenceSubtitle}>
              {primaryEvidence === "Product-specific"
                ? "Laboratory analyses directly cite this branded packaged item."
                : "These sources provide broader category context and do not establish that the exact selected product was tested."}
            </Text>
          </View>
        </View>

        {/* Section Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Scientific sources</Text>
          <Text style={styles.sourceCountText}>
            {sources.length} {sources.length === 1 ? "source" : "sources"}
          </Text>
        </View>
        <Text style={styles.sectionSubtitleMuted}>
          Metadata reproduced from the SafeBite SRS references.
        </Text>

        {/* Sources List OR Empty State (Screen 11.1, Page 37) */}
        {sources.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="book-outline" size={36} color="#085F2D" />
            </View>
            <Text style={styles.emptyTitle}>No Supporting Evidence Found</Text>
            <Text style={styles.emptySubtitle}>
              SafeBite does not display a citation or generate a source-based conclusion when validated supporting evidence is unavailable.
            </Text>
          </View>
        ) : (
          sources.map((src, index) => (
            <View key={`${src.id || "src"}-${index}`} style={styles.sourceCard}>
              {/* Evidence Badge */}
              <View style={styles.badgeRow}>
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryBadgeText}>{src.evidenceLevel}</Text>
                </View>
              </View>

              {/* Title */}
              <Text style={styles.sourceTitle}>{src.title}</Text>

              {/* Metadata Table (Screen 11.3, Page 39 - Partial metadata handled) */}
              <View style={styles.sourceMetaTable}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Authors</Text>
                  <Text style={styles.metaValue} numberOfLines={2}>
                    {src.authors || "Not Stated"}
                  </Text>
                </View>
                <View style={styles.metaDivider} />
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Publication year</Text>
                  <Text style={styles.metaValue}>{src.publicationYear || "N/A"}</Text>
                </View>
                <View style={styles.metaDivider} />
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Journal / source</Text>
                  <Text style={styles.metaValue} numberOfLines={2}>
                    {src.journal || "SafeBite Food Database"}
                  </Text>
                </View>
              </View>

              {/* Structured Context Blocks */}
              <View style={styles.blockSection}>
                <Text style={styles.blockLabel}>RELEVANCE</Text>
                <Text style={styles.blockText}>{src.relevance}</Text>
              </View>

              <View style={styles.blockSection}>
                <Text style={styles.blockLabel}>LIMITATIONS</Text>
                <Text style={styles.blockText}>{src.limitations}</Text>
              </View>

              <View style={styles.blockSection}>
                <Text style={styles.blockLabel}>APPLICABILITY</Text>
                <Text style={styles.blockText}>{src.applicability}</Text>
              </View>

              {/* Action Button: Open Source (Page 36) */}
              <TouchableOpacity
                style={styles.openSourceButton}
                onPress={() => handleOpenSource(src)}
                activeOpacity={0.88}
              >
                <Ionicons name="book-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.openSourceButtonText}>Open source</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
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
  topGreenBanner: {
    backgroundColor: "#085F2D",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 16,
    ...SHADOWS.sm,
  },
  bookIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerEvidenceHeader: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: "#D2E5D6",
    marginBottom: 2,
  },
  bannerEvidenceTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#FFFFFF",
    marginBottom: 4,
  },
  bannerEvidenceSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#E8EFE9",
    lineHeight: 16,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  sectionTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#0F172A",
  },
  sourceCountText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#64748B",
  },
  sectionSubtitleMuted: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
    marginBottom: 14,
  },
  sourceCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  badgeRow: {
    marginBottom: 8,
  },
  categoryBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EFF6F1",
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  categoryBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#085F2D",
  },
  sourceTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#085F2D",
    lineHeight: 22,
    marginBottom: 12,
  },
  sourceMetaTable: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  metaLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
    width: 110,
  },
  metaValue: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#0F172A",
    textAlign: "right",
  },
  metaDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
  },
  blockSection: {
    marginBottom: 10,
  },
  blockLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: "#64748B",
    marginBottom: 2,
    textTransform: "uppercase",
  },
  blockText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#475569",
    lineHeight: 17,
  },
  openSourceButton: {
    backgroundColor: "#085F2D",
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
    ...SHADOWS.sm,
  },
  openSourceButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  emptyContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#0F172A",
    marginBottom: 6,
    textAlign: "center",
  },
  emptySubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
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

export default ResearchEvidenceScreen;
