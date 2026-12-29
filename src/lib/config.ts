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
  // Approval TTL in minutes
  approvalTtlMinutes: 10,
  // IP block timeout in minutes (falls back to rate_limit, never opens fully)
  ipBlockTimeoutMinutes: 30,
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

export const DECOY_API_KEY = "pg_decoy_live_9999_DO_NOT_USE";
export const REAL_API_KEY = "pg_shop_live_0042";
export const OFFICE_IP = "192.0.2.10";
export const WEBSITE_SERVER_IP = "198.51.100.1";
