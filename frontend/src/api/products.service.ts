import apiClient from "./client";
import { ENDPOINTS } from "./endpoints";
import {
  ApiResponse,
  PaginatedResponse,
  ProductListItem,
  ProductDetail,
  ProductsQuery,
  CategorySummaryItem,
  SafetyReportData,
  AlternativesData,
} from "../types/api.types";

export const productsService = {
  /**
   * Search and list packaged food products with filters and pagination.
   * Backend Endpoint: GET /api/products
   */
  async getProducts(params?: ProductsQuery): Promise<PaginatedResponse<ProductListItem>> {
    const response = await apiClient.get<PaginatedResponse<ProductListItem>>(
      ENDPOINTS.PRODUCTS.LIST,
      { params }
    );
    return response.data;
  },

  /**
   * Retrieve single product detail by UUID or short identifier (e.g., CS3, S1, N5).
   * Backend Endpoint: GET /api/products/{id}
   */
  async getProductById(id: string): Promise<ProductDetail> {
    const response = await apiClient.get<ApiResponse<ProductDetail>>(
      ENDPOINTS.PRODUCTS.DETAIL(id)
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "Product not found.");
    }
    return response.data.data;
  },

  /**
   * Lookup product by scanned barcode (EAN-13, UPC-A, GTIN).
   * Powers Screen 6 (Barcode Scanner).
   * Backend Endpoint: GET /api/products/barcode/{barcode}
   */
  async getProductByBarcode(barcode: string): Promise<ProductDetail> {
    const response = await apiClient.get<ApiResponse<ProductDetail>>(
      ENDPOINTS.PRODUCTS.BY_BARCODE(barcode)
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "No product found for this barcode.");
    }
    return response.data.data;
  },

  /**
   * List all 21 food categories with product and standard counts.
   * Backend Endpoint: GET /api/categories
   */
  async getCategories(): Promise<CategorySummaryItem[]> {
    const response = await apiClient.get<ApiResponse<CategorySummaryItem[]>>(
      ENDPOINTS.CATEGORIES.LIST
    );
    if (!response.data.data) {
      throw new Error("Unable to retrieve food categories.");
    }
    return response.data.data;
  },

  /**
   * Get single category details by UUID.
   * Backend Endpoint: GET /api/categories/{id}
   */
  async getCategoryById(id: string): Promise<CategorySummaryItem> {
    const response = await apiClient.get<ApiResponse<CategorySummaryItem>>(
      ENDPOINTS.CATEGORIES.DETAIL(id)
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "Category not found.");
    }
    return response.data.data;
  },

  /**
   * List products within a specific category.
   * Backend Endpoint: GET /api/categories/{id}/products
   */
  async getCategoryProducts(
    categoryId: string,
    params?: { search?: string; page?: number; limit?: number }
  ): Promise<PaginatedResponse<ProductListItem>> {
    const response = await apiClient.get<PaginatedResponse<ProductListItem>>(
      ENDPOINTS.CATEGORIES.PRODUCTS(categoryId),
      { params }
    );
    return response.data;
  },

  /**
   * Run safety evaluation engine for a product.
   * Returns CLR breakdowns across Lead, Cadmium, Arsenic, Mercury, Chromium and plain-language summary.
   * Powers Screen 9 & 10 (Product Overview & Heavy Metals Detail).
   * Backend Endpoint: GET /api/safety/{productId}
   */
  async getSafetyReport(productId: string): Promise<SafetyReportData> {
    const response = await apiClient.get<ApiResponse<SafetyReportData>>(
      ENDPOINTS.SAFETY.EVALUATE(productId)
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "Safety report unavailable for this product.");
    }
    return response.data.data;
  },

  /**
   * Fetch safer product recommendations within the same category.
   * Powers Screen 12 (Safer Alternatives).
   * Backend Endpoint: GET /api/alternatives/{productId}
   */
  async getAlternatives(productId: string): Promise<AlternativesData> {
    const response = await apiClient.get<ApiResponse<AlternativesData>>(
      ENDPOINTS.ALTERNATIVES.RECOMMEND(productId)
    );
    if (!response.data.data) {
      throw new Error(response.data.message || "No alternative recommendations found.");
    }
    return response.data.data;
  },
};

export default productsService;
