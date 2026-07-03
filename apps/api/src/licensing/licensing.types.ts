import type { ModuleKey } from "@erp-hotels/shared";

export interface EffectiveLimits {
  maxSites: number;
  maxRooms: number;
  maxUsers: number;
  maxDevicesPerSite: number;
  modules: ModuleKey[];
}

export interface LicenseValidationResult {
  valid: boolean;
  reason?: string;
  licenseId?: string;
  organizationId?: string;
  planCode?: string;
  limits?: EffectiveLimits;
  expiresAt?: Date;
  graceToken?: string;
  graceTokenExpiresAt?: Date;
}
