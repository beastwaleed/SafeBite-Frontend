import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Platform,
  ActivityIndicator,
  Animated,
  Modal,
  ScrollView,
  Image,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, useFocusEffect, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AppStackParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY, SHADOWS } from "../../constants/theme";
import { BrandLogoImage } from "../../components/common";
import productsService from "../../api/products.service";
import userService from "../../api/user.service";
import recentViewStorage, { RecentlyViewedProduct } from "../../storage/recentViewStorage";
import { useAuth } from "../../context/AuthContext";
import { assessProductHealthSafety } from "../../utils/healthSafetyEvaluator";
import {
  SearchSuggestionsDropdown,
  SearchSuggestionItem,
} from "../../components/search/SearchSuggestionsDropdown";
import {
  ProductListItem,
  CategorySummaryItem,
  ProductsQuery,
} from "../../types/api.types";

type SearchScreenNavProp = NativeStackNavigationProp<AppStackParamList, "Search">;
type SearchScreenRouteProp = RouteProp<AppStackParamList, "Search">;

// Pastel palette for product card thumbnails matching Page 6 & 20
const CATEGORY_THUMBNAIL_COLORS = [
  "#F2E5BC", // Warm Yellow (Breakfast / Bakery / Snacks)
  "#F3D5CA", // Soft Coral (Canned / Soups / Sauces)
  "#DCEBDD", // Sage Green (Spices / Organic / Tea)
  "#DCE7F3", // Soft Powder Blue (Dairy / Water / Drinks)
  "#F5E0D3", // Soft Peach (Confectionery)
  "#E8E4F0", // Soft Lavender (Oils / Fats)
];

const getThumbnailColor = (str: string = "") => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % CATEGORY_THUMBNAIL_COLORS.length;
  return CATEGORY_THUMBNAIL_COLORS[idx];
};

const DISMISSED_SEARCHES_KEY = "safebite_dismissed_recent_searches";

async function getDismissedSearches(): Promise<Set<string>> {
  try {
    let raw: string | null = null;
    if (Platform.OS === "web" && typeof window !== "undefined" && window.localStorage) {
      raw = window.localStorage.getItem(DISMISSED_SEARCHES_KEY);
    } else {
      raw = await SecureStore.getItemAsync(DISMISSED_SEARCHES_KEY);
    }
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.map((s) => String(s).toLowerCase()))
      : new Set();
  } catch {
    return new Set();
  }
}

async function saveDismissedSearches(terms: Set<string>): Promise<void> {
  try {
    const serialized = JSON.stringify(Array.from(terms).slice(-50));
    if (Platform.OS === "web" && typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(DISMISSED_SEARCHES_KEY, serialized);
      return;
    }
    await SecureStore.setItemAsync(DISMISSED_SEARCHES_KEY, serialized);
  } catch {
    // Non-blocking
  }
}

export const SearchProductsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<SearchScreenNavProp>();
  const route = useRoute<SearchScreenRouteProp>();
  const { user } = useAuth();

  // Search input state
  const [searchQuery, setSearchQuery] = useState(route.params?.initialQuery || "");
  const [activeCategory, setActiveCategory] = useState<string | null>(
    route.params?.categoryId || null
  );
  const [activeGrade, setActiveGrade] = useState<string | null>(null);
  const [activeSort, setActiveSort] = useState<"DEFAULT" | "AZ" | "GRADE">("DEFAULT");

  // Data states
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [categories, setCategories] = useState<CategorySummaryItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentProducts, setRecentProducts] = useState<RecentlyViewedProduct[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Status flags
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isError, setIsError] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  // Filter & Sort modals
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);

  // Suggestions state
  const [suggestions, setSuggestions] = useState<SearchSuggestionItem[]>([]);
  const [isSuggestionsLoading, setIsSuggestionsLoading] = useState<boolean>(false);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [searchWrapperHeight, setSearchWrapperHeight] = useState<number>(0);
  const suggestionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce timer ref
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Shimmer pulse animation for loading skeleton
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

  /**
   * Fetch categories and recent search history & products
   */
  const loadInitialData = useCallback(async () => {
    try {
      const cats = await productsService.getCategories();
      setCategories(cats);
    } catch {
      // Non-blocking
    }

    try {
      const history = await userService.getHistory();
      const dismissed = await getDismissedSearches();
      const rawSearches = history.searches || history.searchHistory || [];
      const queryList = rawSearches
        .map((item: any) => (typeof item === "string" ? item : item.query))
        .filter(Boolean);
      const uniqueSearches = Array.from(
        new Set(queryList.map((s: string) => s.trim()))
      )
        .filter((s) => !dismissed.has(s.toLowerCase()))
        .slice(0, 8);
      setRecentSearches(uniqueSearches);

      // Load recently viewed & searched products from local storage & backend
      const localViewed = await recentViewStorage.getRecentlyViewed();
      const rawScans = history.scans || history.scanHistory || [];
      const backendProducts: RecentlyViewedProduct[] = rawScans
        .map((item: any) => {
          const p = item.product;
          if (!p) return null;
          return {
            id: p.id,
            name: p.name,
            brand: p.brand || null,
            categoryName: p.category?.name || "Packaged Food",
            imageUrl: p.imageUrl || null,
            grade: p.latestAnalysis?.grade || null,
            viewedAt: item.scannedAt || new Date().toISOString(),
          };
        })
        .filter(Boolean) as RecentlyViewedProduct[];

      const combined: RecentlyViewedProduct[] = [...localViewed];
      backendProducts.forEach((bp) => {
        if (!combined.some((p) => p.id === bp.id)) {
          combined.push(bp);
        }
      });
      setRecentProducts(combined.slice(0, 8));
    } catch {
      // Fallback
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadInitialData();
    }, [loadInitialData])
  );

  /**
   * Perform live search with active query, category, and grade filters
   */
  const performSearch = useCallback(
    async (queryText: string, categoryId: string | null, grade: string | null) => {
      const trimmed = queryText.trim();
      const isFiltering = !!(trimmed || categoryId || grade);

      if (!isFiltering) {
        setProducts([]);
        setTotalCount(0);
        setHasSearched(false);
        setIsLoading(false);
        setIsError(false);
        return;
      }

      setIsLoading(true);
      setIsError(false);
      setHasSearched(true);

      const params: ProductsQuery = {
        limit: 30,
        page: 1,
      };

      if (trimmed) params.search = trimmed;
      if (categoryId) params.category = categoryId;
      if (grade) params.grade = grade;

      try {
        const result = await productsService.getProducts(params);
        let list = result.data || [];

        // Client-side sort if requested
        if (activeSort === "AZ") {
          list = [...list].sort((a, b) => a.name.localeCompare(b.name));
        } else if (activeSort === "GRADE") {
          list = [...list].sort((a, b) => {
            const gA = a.latestAnalysis?.grade || "Z";
            const gB = b.latestAnalysis?.grade || "Z";
            return gA.localeCompare(gB);
          });
        }

        setProducts(list);
        setTotalCount(result.meta?.total || list.length);

        // Record search term in history if typed
        if (trimmed && trimmed.length >= 2) {
          getDismissedSearches().then((dismissed) => {
            if (dismissed.delete(trimmed.toLowerCase())) {
              saveDismissedSearches(dismissed);
            }
          });
          userService.recordSearch(trimmed);
          setRecentSearches((prev) => {
            const filtered = prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase());
            return [trimmed, ...filtered].slice(0, 8);
          });
        }
      } catch (err: any) {
        setIsError(true);
        setProducts([]);
      } finally {
        setIsLoading(false);
      }
    },
    [activeSort]
  );

  /**
   * Automatically perform search when navigated with initialQuery or categoryId (e.g. from Home or deep-links)
   */
  useEffect(() => {
    const initQuery = route.params?.initialQuery?.trim() || "";
    const initCategory = route.params?.categoryId || null;

    if (initQuery || initCategory) {
      setSearchQuery(initQuery);
      if (initCategory) {
        setActiveCategory(initCategory);
      }
      performSearch(initQuery, initCategory, activeGrade);
    }
  }, [route.params?.initialQuery, route.params?.categoryId, performSearch]);

  /**
   * Handle text input change with suggestion generation and 350ms debounce
   */
  const handleQueryChange = (text: string) => {
    setSearchQuery(text);
    const trimmed = text.trim();

    if (!trimmed) {
      setSuggestions([]);
      setIsSuggestionsLoading(false);
      if (suggestionDebounceRef.current) clearTimeout(suggestionDebounceRef.current);
    } else {
      // 1. Instant local matching for recent searches & categories
      const q = trimmed.toLowerCase();
      const localMatches: SearchSuggestionItem[] = [];

      recentSearches
        .filter((s) => s.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((s) => {
          localMatches.push({
            id: `hist-${s}`,
            type: "history",
            title: s,
            subtitle: "Recent search query",
          });
        });

      categories
        .filter((c) => c.name.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((c) => {
          localMatches.push({
            id: `cat-${c.id}`,
            type: "category",
            title: c.name,
            subtitle: "Food Category",
            categoryId: c.id,
          });
        });

      setSuggestions(localMatches);

      // 2. Debounced API search to fetch matching catalog products
      if (suggestionDebounceRef.current) clearTimeout(suggestionDebounceRef.current);
      suggestionDebounceRef.current = setTimeout(async () => {
        setIsSuggestionsLoading(true);
        try {
          const res = await productsService.getProducts({ search: trimmed, limit: 4 });
          const prodItems: SearchSuggestionItem[] = (res.data || []).map((p) => ({
            id: `prod-${p.id}`,
            type: "product",
            title: p.name,
            subtitle: `${p.brand || "Unbranded"} • ${p.category?.name || "Packaged Food"}`,
            productId: p.id,
          }));

          setSuggestions((prev) => {
            const nonProds = prev.filter((item) => item.type !== "product");
            return [...nonProds, ...prodItems];
          });
        } catch {
          // Keep local matches
        } finally {
          setIsSuggestionsLoading(false);
        }
      }, 250);
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      performSearch(text, activeCategory, activeGrade);
    }, 350);
  };

  /**
   * Handle selecting a suggestion
   */
  const handleSelectSuggestion = (item: SearchSuggestionItem) => {
    setIsInputFocused(false);
    setSuggestions([]);

    if (item.type === "product" && item.productId) {
      recentViewStorage.recordRecentlyViewed({
        id: item.productId,
        name: item.title,
        brand: item.subtitle?.split("•")[0]?.trim() || null,
        categoryName: item.subtitle?.split("•")[1]?.trim() || "Packaged Food",
        imageUrl: null,
        grade: null,
        viewedAt: new Date().toISOString(),
      });
      try {
        userService.recordScan(item.productId);
      } catch {
        // Non-blocking
      }
      navigation.navigate("ProductDetail", { productId: item.productId });
    } else if (item.type === "category" && item.categoryId) {
      setSearchQuery("");
      setActiveCategory(item.categoryId);
      performSearch("", item.categoryId, activeGrade);
    } else {
      setSearchQuery(item.title);
      performSearch(item.title, activeCategory, activeGrade);
    }
  };

  /**
   * Insert query into search bar without executing immediately
   */
  const handleInsertQuery = (text: string) => {
    setSearchQuery(text);
    handleQueryChange(text);
  };

  /**
   * Remove a single recent search chip (persisted across navigation)
   */
  const handleRemoveRecentSearch = async (term: string) => {
    setRecentSearches((prev) => prev.filter((item) => item !== term));
    const dismissed = await getDismissedSearches();
    dismissed.add(term.toLowerCase());
    await saveDismissedSearches(dismissed);
  };

  /**
   * Clear all recent searches and products
   */
  const handleClearAllHistory = async () => {
    const dismissed = await getDismissedSearches();
    recentSearches.forEach((term) => dismissed.add(term.toLowerCase()));
    setRecentSearches([]);
    setRecentProducts([]);
    await saveDismissedSearches(dismissed);
    await recentViewStorage.clearRecentlyViewed();
    try {
      await userService.clearHistory();
    } catch {
      // Non-blocking
    }
  };

  /**
   * Open a recently viewed / searched product
   */
  const handleOpenRecentProduct = (item: RecentlyViewedProduct) => {
    navigation.navigate("ProductDetail", { productId: item.id });
  };

  /**
   * Apply category filter
   */
  const handleSelectCategory = (catId: string | null) => {
    setActiveCategory(catId);
    setFilterModalVisible(false);
    performSearch(searchQuery, catId, activeGrade);
  };

  /**
   * Apply sort option
   */
  const handleSelectSort = (sort: "DEFAULT" | "AZ" | "GRADE") => {
    setActiveSort(sort);
    setSortModalVisible(false);
    if (sort === "AZ") {
      setProducts((prev) => [...prev].sort((a, b) => a.name.localeCompare(b.name)));
    } else if (sort === "GRADE") {
      setProducts((prev) =>
        [...prev].sort((a, b) => {
          const gA = a.latestAnalysis?.grade || "Z";
          const gB = b.latestAnalysis?.grade || "Z";
          return gA.localeCompare(gB);
        })
      );
    } else {
      performSearch(searchQuery, activeCategory, activeGrade);
    }
  };

  /**
   * Get active category name
   */
  const getActiveCategoryName = () => {
    if (!activeCategory) return null;
    const found = categories.find((c) => c.id === activeCategory);
    return found ? found.name : "Category";
  };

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

        <Text style={styles.headerTitle}>Search products</Text>

        <View style={{ width: 44 }} />
      </View>

      {/* Screen 7.5 (Page 19): Offline Mode Banner */}
      {isOffline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color="#92400E" style={{ marginRight: 6 }} />
          <Text style={styles.offlineText}>
            Offline mode: Only products cached on this device can appear.
          </Text>
        </View>
      )}

      {/* Search Input Bar */}
      <View
        style={styles.searchBarWrapper}
        onLayout={(e) => {
          const layout = e.nativeEvent.layout;
          setSearchWrapperHeight(layout.y + layout.height);
        }}
      >
        <View style={styles.searchBarContainer}>
          <Ionicons name="search-outline" size={20} color="#5A685D" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by product name or barcode"
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={handleQueryChange}
            onFocus={() => setIsInputFocused(true)}
            returnKeyType="search"
            onSubmitEditing={() => {
              setIsInputFocused(false);
              setSuggestions([]);
              performSearch(searchQuery, activeCategory, activeGrade);
            }}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                handleQueryChange("");
                setSuggestions([]);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter & Sort Controls Row */}
      <View style={styles.filterSortRow}>
        {/* Category Filter Button */}
        <TouchableOpacity
          style={[styles.filterButton, !!activeCategory && styles.filterButtonActive]}
          onPress={() => setFilterModalVisible(true)}
          activeOpacity={0.8}
        >
          <Ionicons
            name="filter-outline"
            size={16}
            color={activeCategory ? COLORS.primary : "#202923"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[styles.filterButtonText, !!activeCategory && styles.filterButtonTextActive]}
            numberOfLines={1}
          >
            {getActiveCategoryName() || "Filter"}
          </Text>
          {activeCategory && (
            <TouchableOpacity
              onPress={() => handleSelectCategory(null)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={{ marginLeft: 6 }}
            >
              <Ionicons name="close" size={14} color={COLORS.primary} />
            </TouchableOpacity>
          )}
        </TouchableOpacity>

        {/* Sort Button */}
        <TouchableOpacity
          style={[styles.sortButton, activeSort !== "DEFAULT" && styles.filterButtonActive]}
          onPress={() => setSortModalVisible(true)}
          activeOpacity={0.8}
        >
          <Ionicons
            name="swap-vertical-outline"
            size={16}
            color={activeSort !== "DEFAULT" ? COLORS.primary : "#202923"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[styles.filterButtonText, activeSort !== "DEFAULT" && styles.filterButtonTextActive]}
          >
            {activeSort === "AZ" ? "Name A-Z" : activeSort === "GRADE" ? "Safety Grade" : "Sort"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Horizontal Category Quick Filter Bar */}
      <View style={styles.quickCategoryContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickCategoryScroll}
        >
          <TouchableOpacity
            style={[
              styles.quickCategoryChip,
              !activeCategory && styles.quickCategoryChipActive,
            ]}
            onPress={() => handleSelectCategory(null)}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.quickCategoryText,
                !activeCategory && styles.quickCategoryTextActive,
              ]}
            >
              All
            </Text>
          </TouchableOpacity>

          {categories.map((cat) => {
            const isSelected = activeCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.quickCategoryChip,
                  isSelected && styles.quickCategoryChipActive,
                ]}
                onPress={() => handleSelectCategory(isSelected ? null : cat.id)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.quickCategoryText,
                    isSelected && styles.quickCategoryTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Content Area Rendering State Machine */}
      {renderContent()}

      {/* Filter Modal */}
      {renderFilterModal()}

      {/* Sort Modal */}
      {renderSortModal()}

      {/* Live Search Suggestions Overlay */}
      {isInputFocused && searchQuery.trim().length > 0 && suggestions.length > 0 && (
        <View
          style={[
            styles.suggestionsOverlay,
            { top: searchWrapperHeight || (topInset + 48 + 68) },
          ]}
        >
          <TouchableOpacity
            style={styles.suggestionsBackdrop}
            activeOpacity={1}
            onPress={() => setIsInputFocused(false)}
          />
          <SearchSuggestionsDropdown
            visible={true}
            suggestions={suggestions}
            isLoading={isSuggestionsLoading}
            onSelectSuggestion={handleSelectSuggestion}
            onInsertQuery={handleInsertQuery}
            onClose={() => setIsInputFocused(false)}
            style={styles.suggestionsCardInOverlay}
          />
        </View>
      )}
    </View>
  );

  /**
   * Main Content Area State Machine
   */
  function renderContent() {
    // -------------------------------------------------------------
    // Screen 7.1 (Page 15): Loading Search Results (Skeleton Cards)
    // -------------------------------------------------------------
    if (isLoading) {
      return (
        <ScrollView
          style={styles.resultsScroll}
          contentContainerStyle={styles.resultsContent}
          keyboardShouldPersistTaps="always"
        >
          <Text style={styles.sectionHeaderLabel}>Searching SafeBite database...</Text>
          {[1, 2, 3, 4].map((key) => (
            <Animated.View key={key} style={[styles.skeletonCard, { opacity: shimmerAnim }]}>
              <View style={styles.skeletonThumbnail} />
              <View style={styles.skeletonInfo}>
                <View style={styles.skeletonLineShort} />
                <View style={styles.skeletonLineLong} />
                <View style={styles.skeletonPill} />
              </View>
            </Animated.View>
          ))}
        </ScrollView>
      );
    }

    // -------------------------------------------------------------
    // Screen 7.4 (Page 18): Server Error State
    // -------------------------------------------------------------
    if (isError) {
      return (
        <View style={styles.centerMessageContainer}>
          <View style={[styles.messageIconBadge, { backgroundColor: "#FEE2E2" }]}>
            <Ionicons name="cloud-offline-outline" size={36} color="#DC2626" />
          </View>
          <Text style={styles.messageTitle}>Products couldn't be loaded</Text>
          <Text style={styles.messageDescription}>
            The server didn't respond. Please check your connection and try again in a moment.
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => performSearch(searchQuery, activeCategory, activeGrade)}
            activeOpacity={0.88}
          >
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // -------------------------------------------------------------
    // Screen 7.3 (Page 17): No Matches Found State
    // -------------------------------------------------------------
    if (hasSearched && products.length === 0) {
      return (
        <View style={styles.centerMessageContainer}>
          <View style={[styles.messageIconBadge, { backgroundColor: "#FEF7E6" }]}>
            <Ionicons name="search-outline" size={36} color="#D97706" />
          </View>
          <Text style={styles.messageTitle}>No matches found</Text>
          <Text style={styles.messageDescription}>
            Check the spelling or try a broader product term, or clear category filters.
          </Text>
          {(searchQuery || activeCategory) && (
            <TouchableOpacity
              style={styles.clearSearchButton}
              onPress={() => {
                setSearchQuery("");
                setActiveCategory(null);
                setActiveGrade(null);
                setProducts([]);
                setHasSearched(false);
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.clearSearchButtonText}>Clear filters</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }

    // -------------------------------------------------------------
    // Screen 7.6 (Page 20): Product Results List
    // -------------------------------------------------------------
    if (products.length > 0) {
      return (
        <FlatList
          data={products}
          keyExtractor={(item, index) => `${item.id}-${index}`}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={[styles.resultsContent, { paddingBottom: insets.bottom + 20 }]}
          ListHeaderComponent={
            <View style={styles.resultsHeaderRow}>
              <Text style={styles.resultsCountText}>
                {totalCount} {totalCount === 1 ? "product" : "products"} found
              </Text>
            </View>
          }
          renderItem={({ item }) => renderProductCard(item)}
        />
      );
    }

    // -------------------------------------------------------------
    // Screen 7 (Page 14): Initial View / Recent Searches State
    // -------------------------------------------------------------
    return (
      <ScrollView
        style={styles.resultsScroll}
        keyboardShouldPersistTaps="always"
        contentContainerStyle={[styles.resultsContent, { paddingBottom: insets.bottom + 20 }]}
      >
        {/* 1. Recent Search Queries Section */}
        {recentSearches.length > 0 && (
          <View style={styles.recentSection}>
            <View style={styles.recentSearchesHeader}>
              <Text style={styles.recentSearchesTitle}>Recent searches</Text>
              <TouchableOpacity onPress={handleClearAllHistory} activeOpacity={0.7}>
                <Text style={styles.clearAllText}>Clear all</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.recentChipsContainer}>
              {recentSearches.map((term) => (
                <View key={term} style={styles.recentChipRow}>
                  <TouchableOpacity
                    style={styles.recentChipTextContainer}
                    onPress={() => {
                      setSearchQuery(term);
                      performSearch(term, activeCategory, activeGrade);
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="time-outline" size={16} color="#5A685D" style={{ marginRight: 8 }} />
                    <Text style={styles.recentChipText}>{term}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleRemoveRecentSearch(term)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={16} color="#94A3B8" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* 2. Recently Searched & Viewed Products Section */}
        {recentProducts.length > 0 && (
          <View style={[styles.recentSection, recentSearches.length > 0 && { marginTop: 24 }]}>
            <View style={styles.recentSearchesHeader}>
              <Text style={styles.recentSearchesTitle}>Recently searched & viewed products</Text>
              {recentSearches.length === 0 && (
                <TouchableOpacity onPress={handleClearAllHistory} activeOpacity={0.7}>
                  <Text style={styles.clearAllText}>Clear all</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.recentProductsList}>
              {recentProducts.map((p, idx) => {
                const thumbBg = getThumbnailColor(p.categoryName || p.name);
                return (
                  <TouchableOpacity
                    key={`${p.id}-${idx}`}
                    style={styles.recentProductCard}
                    onPress={() => handleOpenRecentProduct(p)}
                    activeOpacity={0.85}
                  >
                    <View
                      style={[
                        styles.recentProductThumb,
                        {
                          backgroundColor: "#FFFFFF",
                          borderWidth: 1,
                          borderColor: "#E5ECE6",
                        },
                      ]}
                    >
                      <BrandLogoImage
                        imageUrl={p.imageUrl}
                        style={styles.recentProductImage}
                        iconSize={22}
                        iconColor="#5A685D"
                      />
                    </View>
                    <View style={styles.recentProductInfo}>
                      <Text style={styles.recentProductBrand} numberOfLines={1}>
                        {p.brand ? `${p.brand} • ` : ""}{p.categoryName || "Packaged Food"}
                      </Text>
                      <Text style={styles.recentProductName} numberOfLines={1}>
                        {p.name}
                      </Text>
                      {p.grade && (
                        <View style={styles.recentProductGradeBadge}>
                          <Text style={styles.recentProductGradeText}>Grade {p.grade}</Text>
                        </View>
                      )}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* 3. Empty State if neither recent queries nor recent products */}
        {recentSearches.length === 0 && recentProducts.length === 0 && (
          <View style={styles.noRecentContainer}>
            <View style={styles.noRecentIconCircle}>
              <Ionicons name="time-outline" size={32} color="#5A685D" />
            </View>
            <Text style={styles.noRecentTitle}>No recent searches yet</Text>
            <Text style={styles.noRecentSubtitle}>
              Your recent searches and viewed products will appear here.
            </Text>
          </View>
        )}
      </ScrollView>
    );
  }

  /**
   * Render Single Product Card matching Page 20 Layout
   */
  function renderProductCard(item: ProductListItem) {
    const analysis = item.latestAnalysis;
    const statusText = analysis?.statusText || "Pending Review";
    const grade = analysis?.grade;

    // Status pill coloring strictly matching SRS
    let statusBg = "#F1F5F9";
    let statusTextColor = "#475569";

    if (statusText === "Below Limit") {
      statusBg = "#DCFCE7";
      statusTextColor = "#166534";
    } else if (statusText === "Close to Limit") {
      statusBg = "#FEF3C7";
      statusTextColor = "#92400E";
    } else if (statusText === "At Limit") {
      statusBg = "#FFEDD5";
      statusTextColor = "#9A3412";
    } else if (statusText === "Above Limit") {
      statusBg = "#FEE2E2";
      statusTextColor = "#991B1B";
    }

    const thumbnailBg = getThumbnailColor(item.category?.name || item.name);
    const healthCheck =
      user?.healthConsent && user?.healthTags && user.healthTags.length > 0
        ? assessProductHealthSafety(item, user.healthTags)
        : null;

    return (
      <TouchableOpacity
        key={item.id}
        style={styles.productCard}
        onPress={() => {
          recentViewStorage.recordRecentlyViewed({
            id: item.id,
            name: item.name,
            brand: item.brand || null,
            categoryName: item.category?.name || "Packaged Food",
            imageUrl: item.imageUrl || null,
            grade: item.latestAnalysis?.grade || null,
            viewedAt: new Date().toISOString(),
          });
          try {
            userService.recordScan(item.id);
          } catch {
            // Non-blocking
          }
          navigation.navigate("ProductDetail", { productId: item.id });
        }}
        activeOpacity={0.88}
      >
        {/* Left Thumbnail Box */}
        <View
          style={[
            styles.productThumbnail,
            {
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "#E5ECE6",
            },
          ]}
        >
          <BrandLogoImage
            imageUrl={item.imageUrl}
            style={styles.productThumbnailImage}
            iconSize={28}
            iconColor="#5A685D"
          />
        </View>

        {/* Center Information Block */}
        <View style={styles.productInfo}>
          <Text style={styles.productMeta} numberOfLines={1}>
            {item.brand} • {item.category?.name || "Packaged Food"}
          </Text>
          <Text style={styles.productTitle} numberOfLines={1}>
            {item.name}
          </Text>

          {/* Badges Row: Status + Health Safety */}
          <View style={styles.cardBadgesRow}>
            <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
              <Text style={[styles.statusPillText, { color: statusTextColor }]}>
                {grade ? `Grade ${grade} • ` : ""}
                {statusText}
              </Text>
            </View>

            {healthCheck && (
              <View
                style={[
                  styles.healthPill,
                  healthCheck.overallStatus === "SAFE" && { backgroundColor: "#DCFCE7" },
                  healthCheck.overallStatus === "AVOID" && { backgroundColor: "#FEE2E2" },
                  healthCheck.overallStatus === "CAUTION" && { backgroundColor: "#FEF3C7" },
                  healthCheck.overallStatus === "UNTESTED" && { backgroundColor: "#F1F5F9" },
                ]}
              >
                <Ionicons
                  name={
                    healthCheck.overallStatus === "SAFE"
                      ? "shield-checkmark"
                      : healthCheck.overallStatus === "AVOID"
                      ? "alert-circle"
                      : "warning"
                  }
                  size={10}
                  color={
                    healthCheck.overallStatus === "SAFE"
                      ? "#166534"
                      : healthCheck.overallStatus === "AVOID"
                      ? "#991B1B"
                      : "#92400E"
                  }
                  style={{ marginRight: 3 }}
                />
                <Text
                  style={[
                    styles.healthPillText,
                    healthCheck.overallStatus === "SAFE" && { color: "#166534" },
                    healthCheck.overallStatus === "AVOID" && { color: "#991B1B" },
                    healthCheck.overallStatus === "CAUTION" && { color: "#92400E" },
                    healthCheck.overallStatus === "UNTESTED" && { color: "#475569" },
                  ]}
                >
                  {healthCheck.overallStatus === "SAFE"
                    ? "Safe for you"
                    : healthCheck.overallStatus === "AVOID"
                    ? "Avoid"
                    : "Advisory"}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Right Chevron */}
        <Ionicons name="chevron-forward" size={18} color="#CBD5E1" style={styles.chevronIcon} />
      </TouchableOpacity>
    );
  }

  /**
   * Category Filter Modal
   */
  function renderFilterModal() {
    return (
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Filter by Category</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <Ionicons name="close" size={22} color="#5A685D" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }}>
              {/* All Option */}
              <TouchableOpacity
                style={[
                  styles.modalItemRow,
                  !activeCategory && styles.modalItemRowActive,
                ]}
                onPress={() => handleSelectCategory(null)}
              >
                <Text
                  style={[
                    styles.modalItemText,
                    !activeCategory && styles.modalItemTextActive,
                  ]}
                >
                  All Categories
                </Text>
                {!activeCategory && (
                  <Ionicons name="checkmark" size={18} color={COLORS.primary} />
                )}
              </TouchableOpacity>

              {/* All 21 Seeded Categories */}
              {categories.map((cat) => {
                const isSelected = activeCategory === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.modalItemRow,
                      isSelected && styles.modalItemRowActive,
                    ]}
                    onPress={() => handleSelectCategory(cat.id)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.modalItemText,
                          isSelected && styles.modalItemTextActive,
                        ]}
                      >
                        {cat.name}
                      </Text>
                      <Text style={styles.modalItemCount}>
                        {cat.productCount} products
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark" size={18} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  /**
   * Sort Modal
   */
  function renderSortModal() {
    return (
      <Modal
        visible={sortModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Sort Products</Text>
              <TouchableOpacity onPress={() => setSortModalVisible(false)}>
                <Ionicons name="close" size={22} color="#5A685D" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.modalItemRow,
                activeSort === "DEFAULT" && styles.modalItemRowActive,
              ]}
              onPress={() => handleSelectSort("DEFAULT")}
            >
              <Text
                style={[
                  styles.modalItemText,
                  activeSort === "DEFAULT" && styles.modalItemTextActive,
                ]}
              >
                Default (Database order)
              </Text>
              {activeSort === "DEFAULT" && (
                <Ionicons name="checkmark" size={18} color={COLORS.primary} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modalItemRow,
                activeSort === "AZ" && styles.modalItemRowActive,
              ]}
              onPress={() => handleSelectSort("AZ")}
            >
              <Text
                style={[
                  styles.modalItemText,
                  activeSort === "AZ" && styles.modalItemTextActive,
                ]}
              >
                Name (A to Z)
              </Text>
              {activeSort === "AZ" && (
                <Ionicons name="checkmark" size={18} color={COLORS.primary} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modalItemRow,
                activeSort === "GRADE" && styles.modalItemRowActive,
              ]}
              onPress={() => handleSelectSort("GRADE")}
            >
              <Text
                style={[
                  styles.modalItemText,
                  activeSort === "GRADE" && styles.modalItemTextActive,
                ]}
              >
                Safety Grade (Grade A first)
              </Text>
              {activeSort === "GRADE" && (
                <Ionicons name="checkmark" size={18} color={COLORS.primary} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F9F6",
  },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E8EFE9",
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F7F9F6",
    borderWidth: 1,
    borderColor: "#E1E7E1",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#084D25",
  },
  offlineBanner: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  offlineText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#92400E",
    flex: 1,
  },
  searchBarWrapper: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: "#FFFFFF",
    position: "relative",
    zIndex: 9999,
  },
  searchBarContainer: {
    height: 48,
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: "#202923",
    paddingVertical: 0,
  },
  filterSortRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: "#FFFFFF",
    gap: 10,
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  filterButtonActive: {
    backgroundColor: "#EDF4EE",
    borderColor: COLORS.primary,
  },
  filterButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#202923",
  },
  filterButtonTextActive: {
    color: COLORS.primary,
  },
  sortButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  quickCategoryContainer: {
    backgroundColor: "#FFFFFF",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EFE9",
  },
  quickCategoryScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  quickCategoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  quickCategoryChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  quickCategoryText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#475569",
  },
  quickCategoryTextActive: {
    color: "#FFFFFF",
  },
  resultsScroll: {
    flex: 1,
  },
  resultsContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  sectionHeaderLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#5A685D",
    marginBottom: 12,
  },
  resultsHeaderRow: {
    marginBottom: 12,
  },
  resultsCountText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#5A685D",
  },
  productCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8EFE9",
  },
  productThumbnail: {
    width: 60,
    height: 60,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    overflow: "hidden",
  },
  productThumbnailImage: {
    width: "100%",
    height: "100%",
  },
  productInfo: {
    flex: 1,
  },
  productMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  productTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: "#202923",
    marginBottom: 6,
  },
  cardBadgesRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  healthPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  healthPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
  },
  statusPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 11,
  },
  chevronIcon: {
    marginLeft: 8,
  },
  skeletonCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8EFE9",
  },
  skeletonThumbnail: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
    marginRight: 12,
  },
  skeletonInfo: {
    flex: 1,
    gap: 6,
  },
  skeletonLineShort: {
    width: "40%",
    height: 10,
    backgroundColor: "#E2E8F0",
    borderRadius: 4,
  },
  skeletonLineLong: {
    width: "80%",
    height: 14,
    backgroundColor: "#E2E8F0",
    borderRadius: 4,
  },
  skeletonPill: {
    width: "50%",
    height: 18,
    backgroundColor: "#E2E8F0",
    borderRadius: 6,
  },
  centerMessageContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingTop: 60,
  },
  messageIconBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  messageTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#202923",
    textAlign: "center",
    marginBottom: 6,
  },
  messageDescription: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: "#5A685D",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 28,
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  clearSearchButton: {
    backgroundColor: "#EDF4EE",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 22,
  },
  clearSearchButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: COLORS.primary,
  },
  recentSearchesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  recentSearchesTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 15,
    color: "#202923",
  },
  clearAllText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#64748B",
  },
  recentChipsContainer: {
    gap: 8,
  },
  recentChipRow: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E8EFE9",
  },
  recentChipTextContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  recentChipText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#334155",
  },
  noRecentContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 50,
  },
  noRecentIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EDF4EE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  noRecentTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 16,
    color: "#202923",
    marginBottom: 4,
  },
  noRecentSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    maxWidth: 240,
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: 520,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  modalHeaderTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 17,
    color: "#0F172A",
  },
  modalItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  modalItemRowActive: {
    backgroundColor: "#EDF4EE",
  },
  modalItemText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#1E293B",
  },
  modalItemTextActive: {
    color: COLORS.primary,
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
  },
  modalItemCount: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  suggestionsOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 99999,
    elevation: 99999,
  },
  suggestionsBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.25)",
  },
  suggestionsCardInOverlay: {
    position: "relative",
    top: 6,
    left: 16,
    right: 16,
    maxHeight: 320,
    zIndex: 100000,
    elevation: 100000,
  },
  recentSection: {
    width: "100%",
  },
  recentProductsList: {
    gap: 10,
    marginTop: 8,
  },
  recentProductCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...SHADOWS.card,
  },
  recentProductThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  recentProductImage: {
    width: 36,
    height: 36,
  },
  recentProductInfo: {
    flex: 1,
    marginRight: 8,
  },
  recentProductBrand: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#64748B",
  },
  recentProductName: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#0F172A",
    marginTop: 2,
  },
  recentProductGradeBadge: {
    backgroundColor: "#EFF6F1",
    alignSelf: "flex-start",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 4,
  },
  recentProductGradeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 10,
    color: COLORS.primary,
  },
});

export default SearchProductsScreen;
