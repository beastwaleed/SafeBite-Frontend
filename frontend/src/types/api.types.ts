/**
 * SafeBite API Contract Types
 * Derived strictly from backend OpenAPI spec and Prisma schemas.
 */

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  statusCode?: number;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  statusCode?: number;
  errors?: Array<{
    field: string;
    message: string;
  }>;
}

export type HealthTag =
  | "PREGNANCY"
  | "INFANT"
  | "KIDNEY_ISSUE"
  | "HYPERTENSION"
  | "DIABETES"
  | "CELIAC"
  | "NUT_ALLERGY"
  | "HEART_CONDITION"
  | "ELDERLY"
  | "GENERAL_POPULATION";

export interface HealthProfileResponse {
  consent: boolean;
  consentDate: string | null;
  tags: HealthTag[];
  healthConsent?: boolean;
  healthTags?: HealthTag[];
}

export interface UserHistoryResponse {
  scans: any[];
  searches: any[];
  scanHistory: any[];
  searchHistory: any[];
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  role: "USER" | "ADMIN";
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  healthConsent: boolean;
  consentDate: string | null;
  healthTags: HealthTag[];
  consent?: boolean;
  tags?: HealthTag[];
  createdAt: string;
  updatedAt?: string;
}

export interface AuthSuccessData {
  user: UserProfile;
  token: string;
}

export interface SignUpRequest {
  email: string;
  password: string;
  fullName?: string;
}

export interface SignUpPendingData {
  user: UserProfile;
  requiresEmailVerification: boolean;
  expiresInMinutes: number;
}

export interface VerifyEmailRequest {
  email: string;
  otp: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface SignInRequest {
  email: string;
  password: string;
}

export interface UpdateProfileRequest {
  fullName?: string;
}

export interface ResetPasswordRequest {
  email: string;
}

export interface VerifyResetOtpRequest {
  email: string;
  otp: string;
}

export interface VerifyResetOtpResponseData {
  resetToken: string;
  expiresInMinutes: number;
}

export interface ResetPasswordWithTokenRequest {
  resetToken: string;
  newPassword: string;
}

export interface ValidateEmailRequest {
  email: string;
}

export interface ValidateEmailChecks {
  syntax: boolean;
  noInvalidChars: boolean;
  notDisposable: boolean;
  noKnownTypo: boolean;
  domainResolvable: boolean | null;
}

export interface ValidateEmailResponseData {
  valid: boolean;
  normalizedEmail: string;
  checks: ValidateEmailChecks;
  suggestion?: string;
  message?: string;
}

// ==========================================
// Stage 4 & 5: Products, Safety & Standards
// ==========================================

export type ContaminantType =
  | "LEAD"
  | "CADMIUM"
  | "CHROMIUM"
  | "COBALT"
  | "COPPER";

export type StandardAuthority = "PSQCA" | "CODEX" | "EU";

export type ReferenceRole =
  | "PRIMARY_NATIONAL"
  | "INTERNATIONAL_FALLBACK"
  | "SECONDARY_COMPARISON";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
}

export interface CategorySummaryItem {
  id: string;
  name: string;
  description?: string | null;
  productCount: number;
  referenceStandardCount: number;
  createdAt: string;
}

export interface ProductAnalysisSnapshot {
  id?: string;
  grade?: string | null;
  cci?: number | null;
  maxClr?: number | null;
  statusText?: string;
  overallStatusText?: string;
  isGradeEligible?: boolean;
  reasonCode?: string | null;
  ruleVersion?: string;
  clrBreakdown?: any[];
  calculatedAt: string;
}

export interface ProductListItem {
  id: string;
  productCode?: string | null;
  name: string;
  brand: string;
  packageSize?: string | null;
  matrix: string;
  imageUrl?: string | null;
  category?: {
    id: string;
    name: string;
    description?: string | null;
  };
  primaryBarcode?: string | null;
  barcodes: string[];
  latestAnalysis?: ProductAnalysisSnapshot | null;
  createdAt: string;
}

export interface ResearchSource {
  id: string;
  externalSourceId?: number | null;
  title: string;
  doi?: string | null;
  url?: string | null;
  authors?: string | null;
  publicationYear?: number | null;
  journal?: string | null;
}

export interface ResearchMeasurementItem {
  id: string;
  contaminant: ContaminantType;
  concentration: number;
  unit: string;
  basis: string;
  evidenceLevel: string;
  measurementStatus: string;
  sd?: number | null;
  qualifier?: string | null;
  flag?: string | null;
  source?: ResearchSource | null;
}

export interface ProductDetail {
  id: string;
  productCode?: string | null;
  name: string;
  brand: string;
  packageSize?: string | null;
  matrix: string;
  imageUrl?: string | null;
  category?: {
    id: string;
    name: string;
    description?: string | null;
  };
  matchedBarcode?: string | null;
  primaryBarcode?: string | null;
  barcodes: string[];
  latestAnalysis?: ProductAnalysisSnapshot | null;
  researchMeasurements: ResearchMeasurementItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductsQuery {
  search?: string;
  category?: string;
  brand?: string;
  grade?: string;
  page?: number;
  limit?: number;
}

export interface ReferenceStandardItem {
  id: string;
  externalRecordId?: string | null;
  authority: StandardAuthority;
  standardCode: string;
  version: string;
  contaminant: ContaminantType;
  categoryId: string;
  productMatrix?: string | null;
  limitValue: number;
  unit: string;
  basis: string;
  referenceRole: ReferenceRole;
  notes?: string | null;
  sourceUrl?: string | null;
  effectiveDate?: string | null;
  createdAt: string;
  category?: {
    id: string;
    name: string;
  };
}

export interface StandardsQuery {
  authority?: StandardAuthority;
  contaminant?: ContaminantType;
  categoryId?: string;
  page?: number;
  limit?: number;
}

export interface StandardsSummaryData {
  totalRecords: number;
  distinctStandardsCount: number;
  byAuthority: Record<StandardAuthority | string, number>;
  byContaminant: Record<ContaminantType | string, number>;
  byReferenceRole: Record<ReferenceRole | string, number>;
}

export interface CategoryStandardsData {
  category: {
    id: string;
    name: string;
    description?: string | null;
  };
  requestedMatrix?: string | null;
  resolved: Record<
    string,
    {
      primaryReference?: ReferenceStandardItem | null;
      secondaryReference?: ReferenceStandardItem | null;
    }
  >;
  applicableLimits: ReferenceStandardItem[];
}

export interface SafetyScoreClrBreakdown {
  contaminant: ContaminantType;
  concentration?: number | null;
  unit?: string | null;
  clr?: number | null;
  margin?: number | null;
  statusText: string;
  reasonCode?: string | null;
  evidenceLevel?: string | null;
  referenceApplied?: ReferenceStandardItem | null;
}

export interface SafetyScoreResult {
  ruleVersion: string;
  isGradeEligible: boolean;
  overallStatusText: string;
  overallReasonCode?: string | null;
  grade?: string | null;
  cci?: number | null;
  maxClr?: number | null;
  highestContaminant?: string | null;
  testedCount: number;
  eligibleCount: number;
  missingCount: number;
  ineligibleCount: number;
  clrBreakdown: SafetyScoreClrBreakdown[];
  includedContaminants: string[];
  excludedReasons: Record<string, string>;
  calculatedAt: string;
}

export interface SafetyInterpretation {
  headline: string;
  summary: string;
  driverContaminantExplanation?: string | null;
  evidenceTransparencyNotice: string;
  disclaimer: string;
  contaminantSummaries?: Array<{
    contaminant: ContaminantType | string;
    symbol?: string;
    status?: string;
    statusText?: string;
    clr?: number | null;
    message?: string;
    description?: string;
    referenceLimitApplied?: string | null;
  }>;
}

export interface SafetyReportData {
  product: {
    id: string;
    barcode?: string | null;
    name: string;
    brand: string;
    category: string;
    imageUrl?: string | null;
  };
  score: SafetyScoreResult;
  interpretation: SafetyInterpretation;
}

export interface AlternativeRecommendationItem {
  productId: string;
  productName: string;
  brand: string;
  imageUrl?: string | null;
  grade?: string | null;
  cci?: number | null;
  maxClr?: number | null;
  comparisonNote: string;
}

export interface AlternativesData {
  sourceProductId: string;
  categoryName: string;
  status: string;
  reasonCode?: string | null;
  alternatives: AlternativeRecommendationItem[];
}

// ─── RAG Assistant (POST /api/chat) ────────────────────────────────────
export type ChatRole = "user" | "assistant";

export interface ChatHistoryItem {
  role: ChatRole;
  content: string;
}

export type ChatCitationSourceType =
  | "PRODUCT"
  | "STUDY"
  | "STANDARD"
  | "HEALTH"
  | "POLICY";

export interface ChatCitation {
  tag: string;
  sourceType: ChatCitationSourceType;
  title: string;
  year: number | null;
  doi: string | null;
  url: string | null;
}

export type ChatResponseStatus =
  | "OK"
  | "Refused"
  | "No Supporting Evidence Found"
  | string;

export interface ChatRequest {
  message: string;
  productId?: string;
  history?: ChatHistoryItem[];
}

export interface ChatResponseData {
  status: ChatResponseStatus;
  answer: string;
  citations: ChatCitation[];
}

// ─── Brand Logos (GET /api/brands) ─────────────────────────────────────
export interface BrandLogoItem {
  brand: string;
  slug: string;
  logoUrl: string;
  mimeType: string;
  sizeBytes: number;
}
