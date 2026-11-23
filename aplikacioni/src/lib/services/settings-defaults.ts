/** Platform configuration defaults (no server-only imports, shared with the seed script). */
export type PlatformConfig = {
  antiSnipeEnabled: boolean;
  antiSnipeWindowSec: number;
  antiSnipeExtensionSec: number;
  /** Logged-in companies that are not yet verified may browse the marketplace. */
  allowUnverifiedBrowse: boolean;
  /** Anonymous visitors may browse public listings. */
  publicCatalog: boolean;
  maxImagesPerListing: number;
  bidRateLimitPerMinute: number;
  endingSoonMinutes: number;
};

export const DEFAULT_SETTINGS: PlatformConfig = {
  antiSnipeEnabled: true,
  antiSnipeWindowSec: 120,
  antiSnipeExtensionSec: 120,
  allowUnverifiedBrowse: true,
  publicCatalog: true,
  maxImagesPerListing: 20,
  bidRateLimitPerMinute: 10,
  endingSoonMinutes: 60,
};
