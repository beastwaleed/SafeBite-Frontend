import React, { useState, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  StatusBar,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CompositeNavigationProp, useFocusEffect } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AppTabParamList, AppStackParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS } from "../../constants/theme";
import { FEATURES } from "../../config/features";
import { BrandLogoImage } from "../../components/common";
import recentViewStorage, { RecentlyViewedProduct } from "../../storage/recentViewStorage";
import userService from "../../api/user.service";
import productsService from "../../api/products.service";
import { useAuth } from "../../context/AuthContext";
import {
  SearchSuggestionsDropdown,
  SearchSuggestionItem,
} from "../../components/search/SearchSuggestionsDropdown";

interface HomeDashboardScreenProps {
  navigation: CompositeNavigationProp<
    BottomTabNavigationProp<AppTabParamList, "HomeTab">,
    NativeStackNavigationProp<AppStackParamList>
  >;
}

export const HomeDashboardScreen: React.FC<HomeDashboardScreenProps> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const activeHealthTags =
    user?.healthConsent || user?.consent
      ? user?.healthTags || user?.tags || []
      : [];
  const [searchQuery, setSearchQuery] = useState("");
  const [isOffline] = useState(false); // Can be toggled or connected to NetInfo
  const [recentProducts, setRecentProducts] = useState<RecentlyViewedProduct[]>([]);

  // Suggestions state
  const [suggestions, setSuggestions] = useState<SearchSuggestionItem[]>([]);
  const [isSuggestionsLoading, setIsSuggestionsLoading] = useState<boolean>(false);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const suggestionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleQueryChange = (text: string) => {
    setSearchQuery(text);
    const trimmed = text.trim();

    if (!trimmed) {
      setSuggestions([]);
      setIsSuggestionsLoading(false);
      if (suggestionDebounceRef.current) clearTimeout(suggestionDebounceRef.current);
    } else {
      if (suggestionDebounceRef.current) clearTimeout(suggestionDebounceRef.current);
      suggestionDebounceRef.current = setTimeout(async () => {
        setIsSuggestionsLoading(true);
        try {
          const res = await productsService.getProducts({ search: trimmed, limit: 4 });
          const items: SearchSuggestionItem[] = (res.data || []).map((p) => ({
            id: `prod-${p.id}`,
            type: "product",
            title: p.name,
            subtitle: `${p.brand || "Unbranded"} • ${p.category?.name || "Packaged Food"}`,
            productId: p.id,
          }));
          setSuggestions(items);
        } catch {
          setSuggestions([]);
        } finally {
          setIsSuggestionsLoading(false);
        }
      }, 250);
    }
  };

  const handleSelectSuggestion = (item: SearchSuggestionItem) => {
    setIsInputFocused(false);
    setSuggestions([]);
    if (item.type === "product" && item.productId) {
      navigation.navigate("ProductDetail", { productId: item.productId });
    } else if (item.type === "category" && item.categoryId) {
      navigation.navigate("Search", { categoryId: item.categoryId });
    } else {
      navigation.navigate("Search", { initialQuery: item.title });
    }
  };

  const loadRecentlyViewed = useCallback(async () => {
    try {
      const local = await recentViewStorage.getRecentlyViewed();
      if (local && local.length > 0) {
        setRecentProducts(local);
        return;
      }

      // Fallback: check history from backend
      try {
        const history = await userService.getHistory();
        if (history.scanHistory && history.scanHistory.length > 0) {
          const mapped: RecentlyViewedProduct[] = history.scanHistory
            .map((item: any) => {
              const p = item.product;
              if (!p) return null;
              return {
                id: p.id,
                name: p.name,
                brand: p.brand || null,
                categoryName: p.category?.name || "General Food",
                imageUrl: p.imageUrl || null,
                grade: p.latestAnalysis?.grade || null,
                viewedAt: item.scannedAt || new Date().toISOString(),
              };
            })
            .filter(Boolean) as RecentlyViewedProduct[];

          if (mapped.length > 0) {
            const seenIds = new Set<string>();
            const uniqueMapped = mapped.filter((m) => {
              if (seenIds.has(m.id)) return false;
              seenIds.add(m.id);
              return true;
            });
            setRecentProducts(uniqueMapped.slice(0, 8));
            return;
          }
        }
      } catch {
        // Non-blocking
      }

      setRecentProducts([]);
    } catch {
      setRecentProducts([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRecentlyViewed();
    }, [loadRecentlyViewed])
  );

  // Robust top inset calculation to prevent clipping on Android status bars and iOS notches
  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? (StatusBar.currentHeight || 28) : 0,
    16
  );

  // Time-based greeting with "Good morning" baseline
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  return (
    <View style={[styles.screenContainer, { paddingTop: topInset }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
      >
        {/* Top Header Row */}
        <View style={styles.headerRow}>
          <View style={styles.greetingCol}>
            <Text style={styles.greetingLabel}>{getGreeting()}</Text>
            <Text style={styles.headerTitle}>
              What would you like to{"\n"}explore?
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate("ProfileTab")}
            style={styles.profileButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="person-outline" size={22} color={COLORS.primary} />
          </TouchableOpacity>
        </View>

        {/* Offline Banner (Screen 5.1 / Page 7) */}
        {isOffline && (
          <View style={styles.offlineBanner}>
            <Ionicons
              name="cloud-offline-outline"
              size={22}
              color="#8D6018"
              style={styles.offlineIcon}
            />
            <View style={styles.offlineTextCol}>
              <Text style={styles.offlineTitle}>You're offline</Text>
              <Text style={styles.offlineSubtitle}>
                Some saved content may still be available.
              </Text>
            </View>
          </View>
        )}

        {/* Search Products Input Bar with Suggestions */}
        {FEATURES.ENABLE_PRODUCT_SEARCH && (
          <View style={styles.homeSearchWrapper}>
            <View style={styles.searchBar}>
              <Ionicons
                name="search-outline"
                size={20}
                color={COLORS.primaryDark}
                style={styles.searchIcon}
              />
              <TextInput
                value={searchQuery}
                onChangeText={handleQueryChange}
                onFocus={() => setIsInputFocused(true)}
                placeholder="Search products"
                placeholderTextColor="#7A8C7F"
                style={styles.searchInput}
                returnKeyType="search"
                onSubmitEditing={() => {
                  setIsInputFocused(false);
                  setSuggestions([]);
                  navigation.navigate("Search", { initialQuery: searchQuery });
                }}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery("");
                    setSuggestions([]);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            {/* Live Search Suggestions Dropdown on Home */}
            <SearchSuggestionsDropdown
              visible={isInputFocused && searchQuery.trim().length > 0 && suggestions.length > 0}
              suggestions={suggestions}
              isLoading={isSuggestionsLoading}
              onSelectSuggestion={handleSelectSuggestion}
              onInsertQuery={(t) => {
                setSearchQuery(t);
                handleQueryChange(t);
              }}
              onClose={() => setIsInputFocused(false)}
              style={styles.homeSuggestionsCard}
            />
          </View>
        )}

        {/* Primary Action Button 1: Solid Dark Green Scan */}
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.primaryScanButton}
          onPress={() => navigation.navigate("ScanTab")}
        >
          <Ionicons
            name="scan-outline"
            size={20}
            color="#FFFFFF"
            style={styles.buttonIcon}
          />
          <Text style={styles.primaryButtonText}>Scan a product</Text>
        </TouchableOpacity>

        {/* Primary Action Button 2: White with Green Border Search */}
        {FEATURES.ENABLE_PRODUCT_SEARCH && (
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.secondarySearchButton}
            onPress={() => navigation.navigate("Search", { initialQuery: searchQuery })}
          >
            <Ionicons
              name="search-outline"
              size={18}
              color={COLORS.primary}
              style={styles.buttonIcon}
            />
            <Text style={styles.secondaryButtonText}>Search products</Text>
          </TouchableOpacity>
        )}

        {/* Recently Viewed Section */}
        <View style={styles.recentlyViewedSection}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>Recently viewed</Text>
            </View>
            {FEATURES.ENABLE_PRODUCT_SEARCH && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => navigation.navigate("Search", { initialQuery: "" })}
              >
                <Text style={styles.viewAllLink}>Browse all</Text>
              </TouchableOpacity>
            )}
          </View>

          {recentProducts.length === 0 ? (
            <View style={styles.emptyRecentCard}>
              <View style={styles.emptyRecentIconWrap}>
                <Ionicons name="time-outline" size={24} color="#085F2D" />
              </View>
              <View style={styles.emptyRecentTextWrap}>
                <Text style={styles.emptyRecentTitle}>No products viewed yet</Text>
                <Text style={styles.emptyRecentSubtitle}>
                  Products you scan or explore will appear here for fast access.
                </Text>
              </View>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carouselContainer}
            >
              {recentProducts.map((item, idx) => (
                <TouchableOpacity
                  key={`${item.id}-${idx}`}
                  activeOpacity={0.88}
                  style={styles.productCard}
                  onPress={() => navigation.navigate("ProductDetail", { productId: item.id })}
                >
                  {/* Upper Image / Icon Container */}
                  <View style={styles.productImageContainer}>
                    <BrandLogoImage
                      imageUrl={item.imageUrl}
                      style={styles.productThumb}
                      iconSize={32}
                      iconColor="#085F2D"
                    />
                    {item.grade && (
                      <View
                        style={[
                          styles.gradeBadgeChip,
                          item.grade === "A" && { backgroundColor: "#059669" },
                          item.grade === "B" && { backgroundColor: "#176B4D" },
                          item.grade === "C" && { backgroundColor: "#D97706" },
                          item.grade === "D" && { backgroundColor: "#DC2626" },
                        ]}
                      >
                        <Text style={styles.gradeBadgeText}>Grade {item.grade}</Text>
                      </View>
                    )}
                  </View>

                  {/* Text section */}
                  <Text style={styles.productName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.productCategory} numberOfLines={1}>
                    {item.brand || item.categoryName}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Bottom Action Card 1: Ask SafeBite (Solid Forest Green) */}
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.askSafeBiteCard}
          onPress={() => navigation.navigate("AskAITab")}
        >
          <View style={styles.askIconCircle}>
            <Ionicons name="sparkles" size={20} color={COLORS.primary} />
          </View>
          <View style={styles.askTextCol}>
            <Text style={styles.askTitle}>Ask SafeBite</Text>
            <Text style={styles.askSubtitle}>
              Ask about data sources and comparisons.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>

        {/* Bottom Action Card 2: Saved Items (when enabled) OR Health Profile Card */}
        {FEATURES.ENABLE_SAVED_WATCHLIST ? (
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.savedItemsCard}
            onPress={() => navigation.navigate("SavedTab")}
          >
            <View style={styles.savedIconCircle}>
              <Ionicons
                name="bookmark-outline"
                size={20}
                color={COLORS.primary}
              />
            </View>
            <View style={styles.savedTextCol}>
              <Text style={styles.savedTitle}>Saved items</Text>
              <Text style={styles.savedSubtitle}>
                Return to products you saved.
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={COLORS.primary}
            />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.savedItemsCard}
            onPress={() => navigation.navigate("ProfileTab")}
          >
            <View style={styles.savedIconCircle}>
              <Ionicons
                name={
                  activeHealthTags.length > 0
                    ? "shield-checkmark-outline"
                    : "heart-outline"
                }
                size={20}
                color={COLORS.primary}
              />
            </View>
            <View style={styles.savedTextCol}>
              <View style={styles.healthCardTitleRow}>
                <Text style={styles.savedTitle}>
                  {activeHealthTags.length > 0
                    ? "Health Profile Active"
                    : "Personalize Health Alerts"}
                </Text>
                {activeHealthTags.length > 0 && (
                  <View style={styles.healthTagCountPill}>
                    <Text style={styles.healthTagCountText}>
                      {activeHealthTags.length}{" "}
                      {activeHealthTags.length === 1 ? "tag" : "tags"}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.savedSubtitle}>
                {activeHealthTags.length > 0
                  ? "Personalized safety alerts are enabled on scanned products."
                  : "Add health sensitivities (e.g. Pregnancy, Kidney) for tailored warnings."}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={COLORS.primary}
            />
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xl,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  greetingCol: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  greetingLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#2D5A3C",
    marginBottom: 4,
  },
  headerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 21,
    lineHeight: 28,
    color: "#084D25",
  },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5EAE5",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 4,
    ...SHADOWS.sm,
  },
  offlineBanner: {
    backgroundColor: "#FEF7E6",
    borderColor: "#F5DEB3",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.md,
  },
  offlineIcon: {
    marginRight: 10,
  },
  offlineTextCol: {
    flex: 1,
  },
  offlineTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 13,
    color: "#7A4F00",
  },
  offlineSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#8D6018",
    marginTop: 2,
  },
  homeSearchWrapper: {
    position: "relative",
    zIndex: 9999,
    marginBottom: SPACING.md,
  },
  homeSuggestionsCard: {
    position: "relative",
    top: 0,
    left: 0,
    right: 0,
    marginTop: 8,
    maxHeight: 280,
    zIndex: 9999,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: "#C5D6C7",
    marginBottom: 0,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: COLORS.textPrimary,
    height: "100%",
    ...(Platform.OS === "web" ? { outlineStyle: "none" as any } : {}),
  },
  primaryScanButton: {
    height: 50,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  primaryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  secondarySearchButton: {
    height: 50,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  secondaryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: COLORS.primary,
  },
  buttonIcon: {
    marginRight: 8,
  },
  recentlyViewedSection: {
    marginBottom: 20,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#084D25",
  },
  viewAllLink: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 13,
    color: COLORS.primary,
  },
  carouselContainer: {
    paddingVertical: 4,
    paddingRight: 16,
  },
  productCard: {
    width: 136,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 10,
    marginRight: 12,
    borderWidth: 1,
    borderColor: "#E8EFE9",
    ...SHADOWS.sm,
  },
  productImageContainer: {
    height: 105,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5ECE6",
    justifyContent: "center",
    alignItems: "center",
    padding: 10,
    marginBottom: 8,
    overflow: "hidden",
    position: "relative",
  },
  productThumb: {
    width: "88%",
    height: "88%",
    borderRadius: 8,
  },
  gradeBadgeChip: {
    position: "absolute",
    top: 5,
    right: 5,
    zIndex: 2,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  gradeBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 9,
    color: "#FFFFFF",
  },
  emptyRecentCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8EFE9",
    marginTop: 4,
  },
  emptyRecentIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  emptyRecentTextWrap: {
    flex: 1,
  },
  emptyRecentTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#085F2D",
  },
  emptyRecentSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#5A685D",
    marginTop: 2,
    lineHeight: 15,
  },
  productName: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  productCategory: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  askSafeBiteCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  askIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  askTextCol: {
    flex: 1,
  },
  askTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  askSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#D8ECDD",
    marginTop: 2,
  },
  savedItemsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E1E8E2",
    marginBottom: 20,
    ...SHADOWS.sm,
  },
  savedIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#D9EADD",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  savedTextCol: {
    flex: 1,
  },
  savedTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  savedSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  healthCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  healthTagCountPill: {
    backgroundColor: COLORS.surfaceLightGreen,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  healthTagCountText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 10.5,
    color: COLORS.primary,
  },
});

export default HomeDashboardScreen;
