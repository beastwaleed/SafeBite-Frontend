import apiClient from "./client";
import { ENDPOINTS } from "./endpoints";
import {
  ApiResponse,
  HealthProfileResponse,
  HealthTag,
  UserHistoryResponse,
} from "../types/api.types";

export const userService = {
  /**
   * Fetch current user's health profile (consent & tags).
   * Backend Endpoint: GET /api/user/health-profile
   */
  async getHealthProfile(): Promise<HealthProfileResponse> {
    const response = await apiClient.get<ApiResponse<any>>(
      ENDPOINTS.USER.HEALTH_PROFILE
    );
    if (!response.data.data) {
      throw new Error("Unable to retrieve health profile.");
    }
    const raw = response.data.data;
    const consent = Boolean(raw.healthConsent ?? raw.consent ?? false);
    const tags = (raw.healthTags ?? raw.tags ?? []) as HealthTag[];
    return {
      consent,
      consentDate: raw.consentDate ?? null,
      tags,
      healthConsent: consent,
      healthTags: tags,
    };
  },

  /**
   * Set explicit health-context consent (true/false).
   * Backend Endpoint: PUT /api/user/health-profile/consent
   */
  async setHealthConsent(consent: boolean): Promise<HealthProfileResponse> {
    const response = await apiClient.put<ApiResponse<any>>(
      ENDPOINTS.USER.HEALTH_CONSENT,
      { consent }
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "Failed to update health consent.");
    }
    const raw = response.data.data;
    const c = Boolean(raw.healthConsent ?? raw.consent ?? consent);
    const t = (raw.healthTags ?? raw.tags ?? []) as HealthTag[];
    return {
      consent: c,
      consentDate: raw.consentDate ?? null,
      tags: t,
      healthConsent: c,
      healthTags: t,
    };
  },

  /**
   * Update active health-context tags.
   * Backend Endpoint: PUT /api/user/health-profile/tags
   */
  async updateHealthTags(tags: HealthTag[]): Promise<HealthProfileResponse> {
    const response = await apiClient.put<ApiResponse<any>>(
      ENDPOINTS.USER.HEALTH_TAGS,
      { tags }
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "Failed to update health tags.");
    }
    const raw = response.data.data;
    const c = Boolean(raw.healthConsent ?? raw.consent ?? true);
    const t = (raw.healthTags ?? raw.tags ?? tags) as HealthTag[];
    return {
      consent: c,
      consentDate: raw.consentDate ?? null,
      tags: t,
      healthConsent: c,
      healthTags: t,
    };
  },

  /**
   * Clear health profile (revokes consent and removes all tags).
   * Backend Endpoint: DELETE /api/user/health-profile
   */
  async clearHealthProfile(): Promise<HealthProfileResponse> {
    const response = await apiClient.delete<
      ApiResponse<HealthProfileResponse>
    >(ENDPOINTS.USER.HEALTH_PROFILE);
    if (!response.data.data) {
      return { consent: false, consentDate: null, tags: [] };
    }
    return response.data.data;
  },

  /**
   * Fetch user's saved favorites.
   * Backend Endpoint: GET /api/user/favorites
   */
  async getFavorites(): Promise<any[]> {
    const response = await apiClient.get<ApiResponse<any[]>>(
      ENDPOINTS.USER.FAVORITES
    );
    return response.data.data || [];
  },

  /**
   * Add a product to favorites.
   * Backend Endpoint: POST /api/user/favorites/:productId
   */
  async addFavorite(productId: string): Promise<void> {
    await apiClient.post(ENDPOINTS.USER.FAVORITE_ITEM(productId));
  },

  /**
   * Remove a product from favorites.
   * Backend Endpoint: DELETE /api/user/favorites/:productId
   */
  async removeFavorite(productId: string): Promise<void> {
    await apiClient.delete(ENDPOINTS.USER.FAVORITE_ITEM(productId));
  },

  /**
   * Fetch user's contaminant watchlist.
   * Backend Endpoint: GET /api/user/watchlist
   */
  async getWatchlist(): Promise<any[]> {
    const response = await apiClient.get<ApiResponse<any[]>>(
      ENDPOINTS.USER.WATCHLIST
    );
    return response.data.data || [];
  },

  /**
   * Add a product to watchlist with safety grade snapshot.
   * Backend Endpoint: POST /api/user/watchlist/:productId
   */
  async addToWatchlist(productId: string): Promise<void> {
    await apiClient.post(ENDPOINTS.USER.WATCHLIST_ITEM(productId));
  },

  /**
   * Remove a product from watchlist.
   * Backend Endpoint: DELETE /api/user/watchlist/:productId
   */
  async removeFromWatchlist(productId: string): Promise<void> {
    await apiClient.delete(ENDPOINTS.USER.WATCHLIST_ITEM(productId));
  },

  /**
   * Fetch user scan and search history.
   * Backend Endpoint: GET /api/user/history
   */
  async getHistory(): Promise<UserHistoryResponse> {
    const response = await apiClient.get<ApiResponse<any>>(
      ENDPOINTS.USER.HISTORY
    );
    const data = response.data.data || {};
    const scans = data.scans || data.scanHistory || [];
    const searches = data.searches || data.searchHistory || [];
    return {
      scans,
      searches,
      scanHistory: scans,
      searchHistory: searches,
    };
  },

  /**
   * Record product barcode scan / view in user history.
   * Backend Endpoint: POST /api/user/history/scan
   */
  async recordScan(productId: string): Promise<void> {
    try {
      await apiClient.post(ENDPOINTS.USER.HISTORY_SCAN, { productId });
    } catch {
      // Non-blocking history logging
    }
  },

  /**
   * Record user search query in history.
   * Backend Endpoint: POST /api/user/history/search
   */
  async recordSearch(query: string): Promise<void> {
    try {
      await apiClient.post(ENDPOINTS.USER.HISTORY_SEARCH, { query });
    } catch {
      // Non-blocking history logging
    }
  },

  /**
   * Clear user scan and search history.
   * Backend Endpoint: DELETE /api/user/history
   */
  async clearHistory(): Promise<void> {
    await apiClient.delete(ENDPOINTS.USER.HISTORY);
  },
};

export default userService;

