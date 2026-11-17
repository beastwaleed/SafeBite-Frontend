import React, { useState, useEffect, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Image,
  Alert,
  Platform,
  StatusBar,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { AppTabParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS } from "../../constants/theme";
import { SafeBiteCard } from "../../components/common/SafeBiteCard";
import { SafeBiteButton } from "../../components/common/SafeBiteButton";
import { userService } from "../../api/user.service";
import { parseApiError } from "../../api/error-handler";

type ActiveTab = "favorites" | "watchlist";

interface SavedProductsScreenProps {
  navigation: BottomTabNavigationProp<AppTabParamList, "SavedTab">;
}

export const SavedProductsScreen: React.FC<SavedProductsScreenProps> = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("favorites");
  const [favorites, setFavorites] = useState<any[]>([]);
  const [watchlist, setWatchlist] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [favs, watch] = await Promise.all([
        userService.getFavorites().catch(() => []),
        userService.getWatchlist().catch(() => []),
      ]);
      setFavorites(favs || []);
      setWatchlist(watch || []);
    } catch (err) {
      const parsed = parseApiError(err);
      setError(parsed.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload when tab gains focus
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleRemoveItem = async (productId: string, e: any) => {
    e.stopPropagation?.();
    if (activeTab === "favorites") {
      setFavorites((prev) => prev.filter((f) => (f.productId || f.product?.id || f.id) !== productId));
      try {
        await userService.removeFavorite(productId);
      } catch {
        Alert.alert("Notice", "Unable to remove favorite right now.");
        loadData();
      }
    } else {
      setWatchlist((prev) => prev.filter((w) => (w.productId || w.product?.id || w.id) !== productId));
      try {
        await userService.removeFromWatchlist(productId);
      } catch {
        Alert.alert("Notice", "Unable to remove product from watchlist right now.");
        loadData();
      }
    }
  };

  const currentList = activeTab === "favorites" ? favorites : watchlist;

  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? (StatusBar.currentHeight || 28) : 0,
    16
  );

  return (
    <View style={styles.screenContainer}>
      <ExpoStatusBar style="dark" />
      <View style={[styles.header, { paddingTop: topInset + 12 }]}>
        <Text style={styles.title}>Saved Products</Text>
        <Text style={styles.subtitle}>
          Track your favorite foods and monitor contamination evidence
        </Text>
      </View>

      {/* Segmented Tab Controls */}
      <View style={styles.tabBarContainer}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setActiveTab("favorites")}
          style={[styles.tabButton, activeTab === "favorites" && styles.tabButtonActive]}
        >
          <Ionicons
            name={activeTab === "favorites" ? "bookmark" : "bookmark-outline"}
            size={18}
            color={activeTab === "favorites" ? COLORS.primary : COLORS.textSecondary}
            style={styles.tabIcon}
          />
          <Text
            style={[styles.tabLabel, activeTab === "favorites" && styles.tabLabelActive]}
          >
            Favorites ({favorites.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setActiveTab("watchlist")}
          style={[styles.tabButton, activeTab === "watchlist" && styles.tabButtonActive]}
        >
          <Ionicons
            name={activeTab === "watchlist" ? "eye" : "eye-outline"}
            size={18}
            color={activeTab === "watchlist" ? COLORS.primary : COLORS.textSecondary}
            style={styles.tabIcon}
          />
          <Text
            style={[styles.tabLabel, activeTab === "watchlist" && styles.tabLabelActive]}
          >
            Watchlist ({watchlist.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        {loading ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Syncing saved items...</Text>
          </View>
        ) : currentList.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View
              style={[
                styles.emptyIconCircle,
                activeTab === "watchlist" && styles.emptyIconCircleWatchlist,
              ]}
            >
              <Ionicons
                name={activeTab === "favorites" ? "bookmark-outline" : "eye-outline"}
                size={48}
                color={activeTab === "favorites" ? COLORS.primary : COLORS.warning}
              />
            </View>

            <Text style={styles.emptyTitle}>
              {activeTab === "favorites" ? "No Favorites Saved Yet" : "Watchlist Is Empty"}
            </Text>

            <Text style={styles.emptyBody}>
              {activeTab === "favorites"
                ? "When browsing or scanning foods, bookmark products to access their heavy metal analysis quickly."
                : "Add products with elevated heavy metal measurements to monitor new research and threshold updates."}
            </Text>

            <SafeBiteCard style={styles.infoCard}>
              <View style={styles.infoRow}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={18}
                  color={COLORS.primary}
                  style={styles.infoIcon}
                />
                <Text style={styles.infoText}>
                  {activeTab === "favorites"
                    ? "Favorites are synchronized securely with your SafeBite account."
                    : "SafeBite will flag new scientific studies for items on your watchlist."}
                </Text>
              </View>
            </SafeBiteCard>

            <SafeBiteButton
              title="Scan a Product"
              variant="primary"
              onPress={() => navigation.navigate("ScanTab")}
              leftIcon={<Ionicons name="barcode-outline" size={20} color={COLORS.textInverse} />}
              style={styles.scanButton}
            />
          </View>
        ) : (
          <View style={styles.listContainer}>
            {currentList.map((item, idx) => {
              const prod = item.product || item;
              const pId = item.productId || prod.id;
              const name = prod.name || "Packaged Food";
              const brand = prod.brand || "Unbranded";
              const categoryName = prod.category?.name || "General Food";
              const grade = item.currentGrade || prod.latestAnalysis?.grade;
              const hasGradeChanged = item.hasGradeChanged;
              const previousGrade = item.previousGrade;

              return (
                <TouchableOpacity
                  key={item.id || item.favoriteId || item.watchlistId || idx}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (pId) {
                      (navigation as any).navigate("ProductDetail", { productId: pId });
                    }
                  }}
                  style={styles.cardWrapper}
                >
                  <SafeBiteCard style={styles.richProductCard}>
                    {/* Left: Thumbnail */}
                    <View style={styles.thumbnailContainer}>
                      {prod.imageUrl ? (
                        <Image
                          source={{ uri: prod.imageUrl }}
                          style={styles.thumbnailImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <Ionicons
                          name="cube-outline"
                          size={28}
                          color="#085F2D"
                        />
                      )}
                    </View>

                    {/* Middle: Info */}
                    <View style={styles.cardContent}>
                      <Text style={styles.productName} numberOfLines={1}>
                        {name}
                      </Text>
                      <Text style={styles.productMeta} numberOfLines={1}>
                        {brand} • {categoryName}
                      </Text>

                      {hasGradeChanged && (
                        <View style={styles.gradeAlertChip}>
                          <Ionicons name="alert-circle" size={12} color="#DC2626" style={{ marginRight: 4 }} />
                          <Text style={styles.gradeAlertText} numberOfLines={1}>
                            Grade changed: {previousGrade || "None"} → {grade}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Right: Grade badge & Remove button */}
                    <View style={styles.cardRightCol}>
                      {grade && (
                        <View
                          style={[
                            styles.gradeBadge,
                            grade === "A" && { backgroundColor: "#059669" },
                            grade === "B" && { backgroundColor: "#176B4D" },
                            grade === "C" && { backgroundColor: "#D97706" },
                            grade === "D" && { backgroundColor: "#DC2626" },
                          ]}
                        >
                          <Text style={styles.gradeBadgeText}>Grade {grade}</Text>
                        </View>
                      )}

                      <TouchableOpacity
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={(e) => handleRemoveItem(pId, e)}
                        style={styles.removeButton}
                      >
                        <Ionicons
                          name={activeTab === "favorites" ? "bookmark" : "eye"}
                          size={18}
                          color={activeTab === "favorites" ? COLORS.primary : "#D97706"}
                        />
                      </TouchableOpacity>
                    </View>
                  </SafeBiteCard>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Regulatory Disclaimer */}
        <View style={styles.disclaimerContainer}>
          <Text style={styles.disclaimerText}>
            Saved products are checked against published research datasets. SafeBite does not
            guarantee food safety or provide medical diagnoses.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.title,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  tabBarContainer: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    marginHorizontal: SPACING.md,
    marginTop: SPACING.sm,
    borderRadius: RADIUS.card,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  tabButtonActive: {
    backgroundColor: COLORS.surfaceLightGreen,
  },
  tabIcon: {
    marginRight: 6,
  },
  tabLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
  },
  tabLabelActive: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    color: COLORS.primaryDark,
  },
  container: {
    flexGrow: 1,
    justifyContent: "space-between",
    padding: SPACING.md,
  },
  centerLoading: {
    paddingVertical: SPACING.xxl,
    alignItems: "center",
  },
  loadingText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: SPACING.xl,
  },
  emptyIconCircle: {
    width: 90,
    height: 90,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceLightGreen,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.md,
  },
  emptyIconCircleWatchlist: {
    backgroundColor: COLORS.warningBackground,
  },
  emptyTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.lg,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  emptyBody: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
    color: COLORS.textSecondary,
    textAlign: "center",
    maxWidth: 310,
    marginBottom: SPACING.lg,
  },
  infoCard: {
    width: "100%",
    backgroundColor: COLORS.card,
    marginBottom: SPACING.lg,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  infoIcon: {
    marginRight: SPACING.sm,
  },
  infoText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    color: COLORS.textSecondary,
  },
  scanButton: {
    width: "100%",
  },
  listContainer: {
    width: "100%",
  },
  cardWrapper: {
    marginBottom: SPACING.sm,
  },
  richProductCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
  },
  thumbnailContainer: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#EFF6F1",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginRight: 12,
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
  },
  cardContent: {
    flex: 1,
    marginRight: 8,
  },
  productName: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  productMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  gradeAlertChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
    alignSelf: "flex-start",
  },
  gradeAlertText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
    color: "#DC2626",
  },
  cardRightCol: {
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
  },
  gradeBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  gradeBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 10,
    color: "#FFFFFF",
  },
  removeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F0F5F1",
    alignItems: "center",
    justifyContent: "center",
  },
  productCard: {
    marginBottom: SPACING.sm,
  },
  productBrand: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  disclaimerContainer: {
    padding: SPACING.sm,
    backgroundColor: COLORS.surfaceGreenSubtle,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.surfaceLightGreen,
    marginTop: SPACING.lg,
  },
  disclaimerText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs - 1,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
});

export default SavedProductsScreen;

