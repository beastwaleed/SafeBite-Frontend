import React, { useState, useEffect, useMemo } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Modal,
  FlatList,
  TextInput,
  Pressable,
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
import {
  ProductDetail,
  ProductListItem,
  SafetyReportData,
} from "../../types/api.types";
import {
  detectProductSubType,
  isRelatedComparisonProduct,
} from "../../utils/productTypeMatcher";

type CompareNavProp = NativeStackNavigationProp<AppStackParamList, "ProductComparison">;
type CompareRouteProp = RouteProp<AppStackParamList, "ProductComparison">;

export const ProductComparisonScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<CompareNavProp>();
  const route = useRoute<CompareRouteProp>();
  const { productAId, productBId } = route.params || {};

  const [productA, setProductA] = useState<ProductDetail | null>(null);
  const [productB, setProductB] = useState<ProductDetail | null>(null);
  const [safetyA, setSafetyA] = useState<SafetyReportData | null>(null);
  const [safetyB, setSafetyB] = useState<SafetyReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isError, setIsError] = useState<boolean>(false);

  // Category-locked Product Picker Modal state
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerSlot, setPickerSlot] = useState<"A" | "B">("B");
  const [pickerCategoryName, setPickerCategoryName] = useState<string>("");
  const [pickerProducts, setPickerProducts] = useState<ProductListItem[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");

  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? 28 : 0,
    16
  );

  useEffect(() => {
    loadComparisonData();
  }, [productAId, productBId]);

  const loadComparisonData = async () => {
    if (!productAId && !productBId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setIsError(false);

    try {
      if (productAId) {
        const pA = await productsService.getProductById(productAId);
        setProductA(pA);
        try {
          const sA = await productsService.getSafetyReport(productAId);
          setSafetyA(sA);
        } catch {
          setSafetyA(null);
        }
      }

      if (productBId) {
        const pB = await productsService.getProductById(productBId);
        setProductB(pB);
        try {
          const sB = await productsService.getSafetyReport(productBId);
          setSafetyB(sB);
        } catch {
          setSafetyB(null);
        }
      }
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveProduct = (slot: "A" | "B") => {
    if (slot === "A") {
      setProductA(null);
      setSafetyA(null);
    } else {
      setProductB(null);
      setSafetyB(null);
    }
  };

  const openProductPicker = async (slot: "A" | "B") => {
    const anchorProduct = slot === "A" ? productB || productA : productA || productB;
    const otherProduct = slot === "A" ? productB : productA;
    const categoryId = anchorProduct?.category?.id;
    const subType = detectProductSubType(anchorProduct?.name);
    const categoryName = subType?.label || anchorProduct?.category?.name || "";

    setPickerSlot(slot);
    setPickerCategoryName(categoryName);
    setPickerSearch("");
    setPickerVisible(true);
    setPickerLoading(true);

    try {
      const res = await productsService.getProducts({
        ...(categoryId ? { categoryId } : {}),
        limit: 80,
        page: 1,
      });
      const list = (res.data || []).filter(
        (p) =>
          p.id !== otherProduct?.id &&
          (!anchorProduct ||
            isRelatedComparisonProduct(anchorProduct.name, p.name))
      );
      setPickerProducts(list);
    } catch {
      setPickerProducts([]);
    } finally {
      setPickerLoading(false);
    }
  };

  const handleSelectPickerProduct = async (selected: ProductListItem) => {
    setPickerVisible(false);
    setIsLoading(true);
    try {
      const detail = await productsService.getProductById(selected.id);
      let safety: SafetyReportData | null = null;
      try {
        safety = await productsService.getSafetyReport(selected.id);
      } catch {
        safety = null;
      }

      if (pickerSlot === "A") {
        setProductA(detail);
        setSafetyA(safety);
      } else {
        setProductB(detail);
        setSafetyB(safety);
      }
    } catch {
      // Keep existing state on transient error
    } finally {
      setIsLoading(false);
    }
  };

  const filteredPickerProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return pickerProducts;
    return pickerProducts.filter((p) => {
      const text = `${p.name} ${p.brand || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [pickerProducts, pickerSearch]);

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
          <Text style={styles.headerTitle}>Compare products</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#085F2D" />
          <Text style={styles.loadingText}>Comparing laboratory contaminant datasets...</Text>
        </View>
      </View>
    );
  }

  // Screen 13.2 (Page 47): Service Error State
  if (isError && !productA && !productB) {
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
          <Text style={styles.headerTitle}>Compare products</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.centerContainer}>
          <View style={[styles.iconCircle, { backgroundColor: "#FEE2E2" }]}>
            <Ionicons name="alert-circle-outline" size={32} color="#DC2626" />
          </View>
          <Text style={styles.errorTitle}>Comparison couldn't be loaded</Text>
          <Text style={styles.errorSubtitle}>
            The comparison service did not respond. Please try again in a moment.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadComparisonData}>
            <Text style={styles.retryBtnText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const hasTwoProducts = !!(productA && productB);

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

        <Text style={styles.headerTitle}>Compare products</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.contentScroll}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Instruction Callout Box (Page 45) */}
        <View style={styles.instructionBox}>
          <Text style={styles.instructionText}>
            Compare existing analysis results only where contaminants, units, measurement bases, evidence eligibility, and rule versions allow a direct comparison.
          </Text>
        </View>

        {!hasTwoProducts ? (
          // Screen 13.1 (Page 46): Empty Selection State
          <View style={styles.emptyCard}>
            <View style={styles.iconCircle}>
              <Ionicons name="swap-horizontal-outline" size={32} color="#085F2D" />
            </View>
            <Text style={styles.emptyTitle}>Select products to compare</Text>
            <Text style={styles.emptySubtitle}>
              Add at least two products with existing Analysis Results to begin comparison.
            </Text>
            <TouchableOpacity
              style={styles.addProductBtn}
              onPress={() => openProductPicker(productA ? "B" : "A")}
              activeOpacity={0.88}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.addProductBtnText}>Add product</Text>
            </TouchableOpacity>
          </View>
        ) : (
          // Screen 13 (Page 45): Two Side-by-Side Products & Comparison Table
          <View>
            {/* Side-by-Side Cards Row */}
            <View style={styles.sideBySideRow}>
              {/* Product A Card */}
              <View style={styles.productCompareCard}>
                <TouchableOpacity
                  style={styles.closeCardBtn}
                  onPress={() => handleRemoveProduct("A")}
                >
                  <Ionicons name="close" size={16} color="#64748B" />
                </TouchableOpacity>

                <View style={styles.miniThumbnailBox}>
                  <BrandLogoImage
                    imageUrl={productA.imageUrl}
                    style={styles.miniThumbnailImage}
                    iconSize={24}
                    iconColor="#085F2D"
                  />
                </View>

                <View style={styles.slotPill}>
                  <Text style={styles.slotPillText}>Product A</Text>
                </View>

                <Text style={styles.compareName} numberOfLines={2}>
                  {productA.name}
                </Text>
                <Text style={styles.compareBrand} numberOfLines={1}>
                  {productA.brand}
                </Text>

                <View style={styles.compareMetaBox}>
                  <Text style={styles.compareMetaLabel}>Evidence</Text>
                  <Text style={styles.compareMetaValue}>Product-specific</Text>
                </View>

                <View style={styles.cardActionsRow}>
                  <TouchableOpacity
                    style={styles.cardActionBtn}
                    onPress={() => openProductPicker("A")}
                  >
                    <Text style={styles.cardActionBtnText}>Replace</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.cardActionBtn, styles.cardActionBtnSolid]}
                    onPress={() =>
                      navigation.navigate("ContaminantAnalysis", {
                        productId: productA.id,
                      })
                    }
                  >
                    <Text style={styles.cardActionBtnSolidText}>Analysis</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Product B Card */}
              <View style={styles.productCompareCard}>
                <TouchableOpacity
                  style={styles.closeCardBtn}
                  onPress={() => handleRemoveProduct("B")}
                >
                  <Ionicons name="close" size={16} color="#64748B" />
                </TouchableOpacity>

                <View style={styles.miniThumbnailBox}>
                  <BrandLogoImage
                    imageUrl={productB.imageUrl}
                    style={styles.miniThumbnailImage}
                    iconSize={24}
                    iconColor="#085F2D"
                  />
                </View>

                <View style={styles.slotPill}>
                  <Text style={styles.slotPillText}>Product B</Text>
                </View>

                <Text style={styles.compareName} numberOfLines={2}>
                  {productB.name}
                </Text>
                <Text style={styles.compareBrand} numberOfLines={1}>
                  {productB.brand}
                </Text>

                <View style={styles.compareMetaBox}>
                  <Text style={styles.compareMetaLabel}>Evidence</Text>
                  <Text style={styles.compareMetaValue}>Product-specific</Text>
                </View>

                <View style={styles.cardActionsRow}>
                  <TouchableOpacity
                    style={styles.cardActionBtn}
                    onPress={() => openProductPicker("B")}
                  >
                    <Text style={styles.cardActionBtnText}>Replace</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.cardActionBtn, styles.cardActionBtnSolid]}
                    onPress={() =>
                      navigation.navigate("ContaminantAnalysis", {
                        productId: productB.id,
                      })
                    }
                  >
                    <Text style={styles.cardActionBtnSolidText}>Analysis</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Contaminant Comparison Table (Page 45) */}
            <View style={styles.tableCard}>
              <View style={styles.tableHeaderRow}>
                <Text style={styles.tableTitle}>Contaminant comparison</Text>
                <View style={styles.demoBadge}>
                  <Text style={styles.demoBadgeText}>Rule v1.0</Text>
                </View>
              </View>

              {/* Contaminant Rows */}
              {renderContaminantComparisonRow("Lead (Pb)", "LEAD")}
              {renderContaminantComparisonRow("Cadmium (Cd)", "CADMIUM")}
              {renderContaminantComparisonRow("Chromium (Cr)", "CHROMIUM")}
              {renderContaminantComparisonRow("Cobalt (Co)", "COBALT")}
              {renderContaminantComparisonRow("Copper (Cu)", "COPPER")}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Category-Locked Product Picker Modal */}
      <Modal
        visible={pickerVisible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.pickerBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPickerVisible(false)}
          />
          <View
            style={[
              styles.pickerSheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <View style={styles.pickerHandle} />
            <View style={styles.pickerHeader}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.pickerTitle}>
                  Select Product {pickerSlot}
                </Text>
                <Text style={styles.pickerSubtitle} numberOfLines={1}>
                  {pickerCategoryName
                    ? `Category: ${pickerCategoryName}`
                    : "Choose any product to start comparison"}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.pickerCloseBtn}
                onPress={() => setPickerVisible(false)}
              >
                <Ionicons name="close" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <View style={styles.pickerSearchBox}>
              <Ionicons name="search-outline" size={16} color="#64748B" />
              <TextInput
                style={styles.pickerSearchInput}
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder={
                  pickerCategoryName
                    ? `Search in ${pickerCategoryName}...`
                    : "Search products..."
                }
                placeholderTextColor="#94A3B8"
              />
              {pickerSearch.length > 0 && (
                <TouchableOpacity onPress={() => setPickerSearch("")}>
                  <Ionicons name="close-circle" size={16} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            {pickerLoading ? (
              <View style={styles.pickerCenter}>
                <ActivityIndicator size="small" color="#085F2D" />
                <Text style={styles.pickerEmptyText}>
                  Loading related products...
                </Text>
              </View>
            ) : filteredPickerProducts.length === 0 ? (
              <View style={styles.pickerCenter}>
                <Ionicons name="cube-outline" size={32} color="#94A3B8" />
                <Text style={styles.pickerEmptyText}>
                  No other products found in this category.
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredPickerProducts}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.pickerList}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.pickerItemCard}
                    onPress={() => handleSelectPickerProduct(item)}
                    activeOpacity={0.78}
                  >
                    <View style={styles.pickerItemThumb}>
                      <BrandLogoImage
                        imageUrl={item.imageUrl}
                        style={styles.pickerItemLogo}
                        iconSize={22}
                        iconColor="#085F2D"
                      />
                    </View>
                    <View style={styles.pickerItemInfo}>
                      <Text style={styles.pickerItemName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.pickerItemBrand} numberOfLines={1}>
                        {item.brand || "Unbranded"}
                      </Text>
                    </View>
                    {item.latestAnalysis?.grade && (
                      <View style={styles.pickerGradePill}>
                        <Text style={styles.pickerGradeText}>
                          Grade {item.latestAnalysis.grade}
                        </Text>
                      </View>
                    )}
                    <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );

  function renderContaminantComparisonRow(label: string, contaminantKey: string) {
    const itemA = (
      safetyA?.score?.clrBreakdown ||
      productA?.latestAnalysis?.clrBreakdown ||
      []
    ).find((c: any) => c.contaminant === contaminantKey);

    const itemB = (
      safetyB?.score?.clrBreakdown ||
      productB?.latestAnalysis?.clrBreakdown ||
      []
    ).find((c: any) => c.contaminant === contaminantKey);

    const measuredA =
      itemA?.measuredConcentration != null
        ? `${itemA.measuredConcentration} mg/kg`
        : "—";

    const measuredB =
      itemB?.measuredConcentration != null
        ? `${itemB.measuredConcentration} mg/kg`
        : "—";

    const statusA = itemA?.statusText || "Not Tested";
    const statusB = itemB?.statusText || "Not Tested";

    return (
      <View key={contaminantKey} style={styles.rowBox}>
        <Text style={styles.rowContaminantName}>{label}</Text>
        <View style={styles.rowColumns}>
          {/* Column A */}
          <View style={styles.productCol}>
            <Text style={styles.productColVal}>{measuredA}</Text>
            <View
              style={[
                styles.statusChip,
                statusA === "Below Limit" && { backgroundColor: "#DCFCE7" },
                statusA === "Above Limit" && { backgroundColor: "#FEE2E2" },
                statusA === "Close to Limit" && { backgroundColor: "#FEF3C7" },
              ]}
            >
              <Text
                style={[
                  styles.statusChipText,
                  statusA === "Below Limit" && { color: "#166534" },
                  statusA === "Above Limit" && { color: "#991B1B" },
                  statusA === "Close to Limit" && { color: "#92400E" },
                ]}
              >
                {statusA}
              </Text>
            </View>
          </View>

          <View style={styles.colDivider} />

          {/* Column B */}
          <View style={styles.productCol}>
            <Text style={styles.productColVal}>{measuredB}</Text>
            <View
              style={[
                styles.statusChip,
                statusB === "Below Limit" && { backgroundColor: "#DCFCE7" },
                statusB === "Above Limit" && { backgroundColor: "#FEE2E2" },
                statusB === "Close to Limit" && { backgroundColor: "#FEF3C7" },
              ]}
            >
              <Text
                style={[
                  styles.statusChipText,
                  statusB === "Below Limit" && { color: "#166534" },
                  statusB === "Above Limit" && { color: "#991B1B" },
                  statusB === "Close to Limit" && { color: "#92400E" },
                ]}
              >
                {statusB}
              </Text>
            </View>
          </View>
        </View>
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
  headerTitle: {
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
  instructionBox: {
    backgroundColor: "#EFF6F1",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#D2E5D6",
  },
  instructionText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#085F2D",
    lineHeight: 16,
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginTop: 10,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#085F2D",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 16,
  },
  addProductBtn: {
    backgroundColor: "#085F2D",
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  addProductBtnText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  sideBySideRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  productCompareCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    position: "relative",
  },
  closeCardBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  miniThumbnailBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    overflow: "hidden",
  },
  miniThumbnailImage: {
    width: 36,
    height: 36,
  },
  slotPill: {
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  slotPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
    color: "#475569",
  },
  compareName: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 14,
    color: "#085F2D",
    marginBottom: 2,
  },
  compareBrand: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginBottom: 8,
  },
  compareMetaBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 6,
    marginBottom: 8,
  },
  compareMetaLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 10,
    color: "#64748B",
  },
  compareMetaValue: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    color: "#0F172A",
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: 6,
  },
  cardActionBtn: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  cardActionBtnText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#475569",
  },
  cardActionBtnSolid: {
    backgroundColor: "#085F2D",
  },
  cardActionBtnSolidText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
    color: "#FFFFFF",
  },
  tableCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 16,
  },
  tableHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  tableTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#085F2D",
  },
  demoBadge: {
    backgroundColor: "#EFF6F1",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  demoBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    fontSize: 11,
    color: "#085F2D",
  },
  rowBox: {
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingVertical: 10,
  },
  rowContaminantName: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#0F172A",
    marginBottom: 6,
  },
  rowColumns: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 8,
  },
  productCol: {
    flex: 1,
    alignItems: "center",
  },
  productColVal: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 12,
    color: "#0F172A",
    marginBottom: 4,
  },
  colDivider: {
    width: 1,
    height: 24,
    backgroundColor: "#E2E8F0",
  },
  statusChip: {
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusChipText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 9,
    color: "#475569",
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
  errorTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#0F172A",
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
  retryBtn: {
    backgroundColor: "#085F2D",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryBtnText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#FFFFFF",
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "80%",
    paddingTop: 10,
    paddingHorizontal: 16,
  },
  pickerHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 12,
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  pickerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 17,
    color: "#0F172A",
  },
  pickerSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#085F2D",
    marginTop: 2,
  },
  pickerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  pickerSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 10 : 7,
    marginTop: 12,
  },
  pickerSearchInput: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: "#0F172A",
    paddingVertical: 0,
  },
  pickerCenter: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    gap: 10,
  },
  pickerEmptyText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
  },
  pickerList: {
    paddingVertical: 12,
    gap: 8,
  },
  pickerItemCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pickerItemThumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5ECE6",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  pickerItemLogo: {
    width: 32,
    height: 32,
  },
  pickerItemInfo: {
    flex: 1,
    minWidth: 0,
  },
  pickerItemName: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#0F172A",
  },
  pickerItemBrand: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
  },
  pickerGradePill: {
    backgroundColor: "#E5F2E9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  pickerGradeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 10,
    color: "#085F2D",
  },
});

export default ProductComparisonScreen;
