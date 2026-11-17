import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export interface RecentlyViewedProduct {
  id: string;
  name: string;
  brand: string | null;
  categoryName: string;
  imageUrl?: string | null;
  grade?: string | null;
  viewedAt: string;
}

const STORAGE_KEY = "safebite_recently_viewed_products";
const MAX_RECENT_ITEMS = 10;
const isWeb = Platform.OS === "web";

export const recentViewStorage = {
  /**
   * Record a viewed product, moving it to the top of recent views.
   */
  async recordRecentlyViewed(product: RecentlyViewedProduct): Promise<void> {
    try {
      const existing = await this.getRecentlyViewed();
      const filtered = existing.filter((item) => item.id !== product.id);
      const updated = [product, ...filtered].slice(0, MAX_RECENT_ITEMS);

      const serialized = JSON.stringify(updated);
      if (isWeb && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
        return;
      }
      await SecureStore.setItemAsync(STORAGE_KEY, serialized);
    } catch (error) {
      console.warn("recentViewStorage recordRecentlyViewed error:", error);
    }
  },

  /**
   * Retrieve the list of recently viewed products (latest first).
   */
  async getRecentlyViewed(): Promise<RecentlyViewedProduct[]> {
    try {
      let data: string | null = null;
      if (isWeb && typeof window !== "undefined" && window.localStorage) {
        data = window.localStorage.getItem(STORAGE_KEY);
      } else {
        data = await SecureStore.getItemAsync(STORAGE_KEY);
      }
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("recentViewStorage getRecentlyViewed error:", error);
      return [];
    }
  },

  /**
   * Clear all recently viewed products.
   */
  async clearRecentlyViewed(): Promise<void> {
    try {
      if (isWeb && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(STORAGE_KEY);
        return;
      }
      await SecureStore.deleteItemAsync(STORAGE_KEY);
    } catch (error) {
      console.warn("recentViewStorage clearRecentlyViewed error:", error);
    }
  },
};

export default recentViewStorage;
