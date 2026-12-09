/**
 * SafeBite Feature Flags
 * Toggle features ON/OFF cleanly without deleting screen or service files.
 */

export const FEATURES = {
  /** Product Discovery, Search Bar, Browse All & Suggestions (Barcode Scan stays active) */
  ENABLE_PRODUCT_SEARCH: false,

  /** Saved Products (Favorites) & Safety Watchlist */
  ENABLE_SAVED_WATCHLIST: false,
} as const;

export default FEATURES;
