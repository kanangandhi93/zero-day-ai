export const APP_CONFIG = {
  name: "Zero-day-AI",
  tagline: "We pause the risk, not the business.",
  subtitle: "AI investigates. Fixed rules decide.",
  defaultTenantId: "shop-gulf-mart",
  defaultTenantName: "GulfMart Online (Synthetic Demo Shop)",
  // Rate limit: max automatic blocks per hour before requiring owner approval
  maxAutoBlocksPerHour: 5,
  // Evidence freshness window in minutes
  evidenceMaxAgeMinutes: 60,
  // Actions that always need a person may cite evidence up to this old
  humanReviewEvidenceMaxAgeMinutes: 24 * 60,
  // Shop time zone (Gulf Standard Time, UTC+4), used for "unusual hours"
  shopUtcOffsetHours: 4,
  // How far back the rules look when linking events together
  correlationWindowMinutes: 24 * 60,
  // After the block time ends, the address may make this many requests a minute
  rateLimitedRequestsPerMinute: 2,
  // A rehearsal report must be this recent when a server isolation is approved
  rehearsalMaxAgeMinutes: 10,
  mfaCodeMinutes: 5,
  mfaMaxAttempts: 5,
  // After an owner undoes an action, the same rule stays quiet for that target this long
  undoQuietMinutes: 60,
  // Approval TTL in minutes
  approvalTtlMinutes: 10,
  // IP block timeout in minutes (falls back to rate_limit, never opens fully)
  ipBlockTimeoutMinutes: 30,
} as const;

/** Limits on real AI calls, so the public link cannot run up a bill. */
export const AI_LIMITS = {
  perVisitorPerHour: 10,
  perAddressPerHour: 30,
  perDay: 200,
} as const;

export const SHOP_USERS = {
  sara: {
    id: "sara",
    name: "Sara Al-Mansoori",
    role: "owner" as const,
    email: "sara@gulfmart.demo",
    usualExportLimit: 200,
    knownDevices: ["sara-phone-01", "sara-laptop-01"],
    protected: true,
  },
  omar: {
    id: "omar",
    name: "Omar Hassan",
    role: "backup_approver" as const,
    email: "omar@gulfmart.demo",
    usualExportLimit: 150,
    knownDevices: ["omar-laptop-01"],
    protected: true,
  },
  ravi: {
    id: "ravi",
    name: "Ravi Patel",
    role: "finance" as const,
    email: "ravi@gulfmart.demo",
    usualExportLimit: 200,
    knownDevices: ["ravi-laptop-01"],
    protected: false,
  },
  lina: {
    id: "lina",
    name: "Lina Haddad",
    role: "staff" as const,
    email: "lina@gulfmart.demo",
    usualExportLimit: 50,
    knownDevices: ["lina-laptop-01"],
    protected: false,
  },
  noor: {
    id: "noor",
    name: "Noor Al-Hashimi",
    role: "support" as const,
    email: "noor@gulfmart.demo",
    usualExportLimit: 50,
    knownDevices: ["noor-tablet-01", "noor-phone-01"],
    protected: false,
  },
};

export const PROTECTED_ENTITIES = new Set<string>([
  "sara",
  "omar",
  "payment-server",
  "backup-service",
  "192.0.2.10", // shop office IP
  "198.51.100.1", // usual website server IP
]);

export const SHOP_KEY_ID = "shop-key";

/** Servers in the synthetic shop, with what depends on them. Used by the rehearsal report. */
export const SHOP_SERVERS: Record<
  string,
  { name: string; stops: string[]; keepsWorking: string[] }
> = {
  "web-server": {
    name: "Website server",
    stops: ["Online store pages", "New customer orders", "Order lookup for staff"],
    keepsWorking: ["Supplier payments", "Backups", "Customer messages"],
  },
  "payment-server": {
    name: "Payment server",
    stops: ["Card checkout", "Refunds", "Supplier payments"],
    keepsWorking: ["Online store pages", "Backups", "Customer messages"],
  },
  "backup-service": {
    name: "Backup service",
    stops: ["Nightly backups", "Restoring files"],
    keepsWorking: ["Online store pages", "Payments", "Customer messages"],
  },
};

export const DECOY_API_KEY = "pg_decoy_live_9999_DO_NOT_USE";
export const REAL_API_KEY = "pg_shop_live_0042";
export const OFFICE_IP = "192.0.2.10";
export const WEBSITE_SERVER_IP = "198.51.100.1";
