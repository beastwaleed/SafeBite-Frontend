import apiClient from "./client";
import { ENDPOINTS } from "./endpoints";
import {
  ApiResponse,
  PaginatedResponse,
  ReferenceStandardItem,
  StandardsQuery,
  StandardsSummaryData,
  CategoryStandardsData,
  ContaminantType,
} from "../types/api.types";

export const standardsService = {
  /**
   * Query regulatory limits with authority, contaminant, and category filters.
   * Backend Endpoint: GET /api/standards
   */
  async getStandards(
    params?: StandardsQuery
  ): Promise<PaginatedResponse<ReferenceStandardItem>> {
    const response = await apiClient.get<PaginatedResponse<ReferenceStandardItem>>(
      ENDPOINTS.STANDARDS.LIST,
      { params }
    );
    return response.data;
  },

  /**
   * Summary metrics of regulatory standards repository.
   * Total records, authority breakdown (PSQCA, Codex, EU), and contaminant counts.
   * Backend Endpoint: GET /api/standards/summary
   */
  async getStandardsSummary(): Promise<StandardsSummaryData> {
    const response = await apiClient.get<ApiResponse<StandardsSummaryData>>(
      ENDPOINTS.STANDARDS.SUMMARY
    );
    if (!response.data.data) {
      throw new Error("Unable to retrieve regulatory standards summary.");
    }
    return response.data.data;
  },

  /**
   * Resolve applicable regulatory limits for a category with hierarchy (PSQCA -> Codex -> EU).
   * Backend Endpoint: GET /api/standards/categories/{categoryId}
   */
  async getCategoryStandards(
    categoryId: string,
    params?: { matrix?: string; contaminant?: ContaminantType }
  ): Promise<CategoryStandardsData> {
    const response = await apiClient.get<ApiResponse<CategoryStandardsData>>(
      ENDPOINTS.STANDARDS.BY_CATEGORY(categoryId),
      { params }
    );
    if (!response.data.data) {
      throw new Error("Standards resolution unavailable for this category.");
    }
    return response.data.data;
  },

  /**
   * Retrieve single regulatory standard record by UUID.
   * Backend Endpoint: GET /api/standards/{id}
   */
  async getStandardById(id: string): Promise<ReferenceStandardItem> {
    const response = await apiClient.get<ApiResponse<ReferenceStandardItem>>(
      ENDPOINTS.STANDARDS.DETAIL(id)
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "Standard record not found.");
    }
    return response.data.data;
  },
};

export default standardsService;
