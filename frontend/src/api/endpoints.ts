/**
 * SafeBite Centralized API Endpoints
 * All paths must match the exact backend routing table.
 */

export const ENDPOINTS = {
  // System Health & Readiness
  HEALTH: "/health",
  READY: "/ready",

  // Authentication & Verification
  AUTH: {
    VALIDATE_EMAIL: "/api/auth/validate-email",
    SIGN_UP: "/api/auth/signup",
    VERIFY_EMAIL: "/api/auth/verify-email",
    RESEND_VERIFICATION_OTP: "/api/auth/resend-verification-otp",
    SIGN_IN: "/api/auth/login",
    PROFILE: "/api/auth/profile",
    LOGOUT: "/api/auth/logout",
    FORGOT_PASSWORD: "/api/auth/forgot-password",
    VERIFY_RESET_OTP: "/api/auth/verify-reset-otp",
    RESET_PASSWORD: "/api/auth/reset-password",
  },

  // User Data (Phase 2 endpoints implemented on backend)
  USER: {
    HISTORY: "/api/user/history",
    HISTORY_SCAN: "/api/user/history/scan",
    HISTORY_SEARCH: "/api/user/history/search",
    FAVORITES: "/api/user/favorites",
    FAVORITE_ITEM: (productId: string) => `/api/user/favorites/${productId}`,
    WATCHLIST: "/api/user/watchlist",
    WATCHLIST_ITEM: (productId: string) => `/api/user/watchlist/${productId}`,
    HEALTH_PROFILE: "/api/user/health-profile",
    HEALTH_CONSENT: "/api/user/health-profile/consent",
    HEALTH_TAGS: "/api/user/health-profile/tags",
  },

  // Storage (Phase 2)
  STORAGE: {
    UPLOAD: "/api/storage/upload",
    SIGNED_UPLOAD: "/api/storage/signed-upload",
    SIGNED_URL: "/api/storage/signed-url",
    FILES: "/api/storage/files",
  },

  // Products Discovery & Lookup (Stage 4 & 5)
  PRODUCTS: {
    LIST: "/api/products",
    DETAIL: (id: string) => `/api/products/${id}`,
    BY_BARCODE: (barcode: string) => `/api/products/barcode/${barcode}`,
  },

  // Food Categories (Stage 4)
  CATEGORIES: {
    LIST: "/api/categories",
    DETAIL: (id: string) => `/api/categories/${id}`,
    PRODUCTS: (id: string) => `/api/categories/${id}/products`,
  },

  // Safety & Contaminants Evaluation (Stage 5)
  SAFETY: {
    EVALUATE: (productId: string) => `/api/safety/${productId}`,
  },

  // Safer Product Alternatives (Stage 5)
  ALTERNATIVES: {
    RECOMMEND: (productId: string) => `/api/alternatives/${productId}`,
  },

  // Regulatory Standards & Limits (Stage 5)
  STANDARDS: {
    LIST: "/api/standards",
    SUMMARY: "/api/standards/summary",
    BY_CATEGORY: (categoryId: string) => `/api/standards/categories/${categoryId}`,
    DETAIL: (id: string) => `/api/standards/${id}`,
  },

  // RAG Assistant (Stage 6)
  CHAT: {
    ASK: "/api/chat",
  },

  // Brand Logos (Stage 6)
  BRANDS: {
    LIST: "/api/brands",
    LOGO: (slug: string) => `/api/brands/${slug}/logo`,
  },
} as const;

export default ENDPOINTS;
