export type QuotaPolicy = 'HARD_CAP' | 'SOFT_CAP'
export type ApiKeyStatus = 'ACTIVE' | 'REVOKED'
export type InvoiceStatus = 'GENERATED' | 'PAID'

export interface Plan {
  id: number
  name: string
  basePrice: number
  rateLimitPerMinute: number
  monthlyQuota: number
  quotaPolicy: QuotaPolicy
  overagePricePerThousand: number
}

export interface PlanPayload {
  name: string
  basePrice: number
  rateLimitPerMinute: number
  monthlyQuota: number
  quotaPolicy: QuotaPolicy
  overagePricePerThousand: number
}

export interface Tenant {
  id: number
  name: string
  email: string
  plan: Plan
  createdAt: string
}

export interface CreateTenantPayload {
  name: string
  email: string
  planName: string
}

export interface UpdateTenantPayload {
  name: string
  email: string
  planName?: string
}

export interface ApiKeySummary {
  keyId: number
  userId: number
  userName: string
  userEmail: string
  planName: string
  keyPrefix: string
  status: ApiKeyStatus
  createdAt: string
  revokedAt: string | null
}

export interface GeneratedApiKeyResponse {
  keyId: number
  userId: number
  rawKey: string
  keyPrefix: string
  status: ApiKeyStatus
  createdAt: string
}

export interface ValidateKeyResponse {
  valid: boolean
  apiKeyId: number | null
  userId: number | null
  planName: string | null
  rateLimitPerMinute: number
  monthlyQuota: number
  quotaPolicy: QuotaPolicy | null
  overagePricePerThousand: number | null
  status: string
}

export interface UsageRecord {
  id?: number
  apiKeyId: number
  period: string
  usedCount: number
  overageCount: number
  totalUsage: number
}

export interface UsageSummary {
  period: string
  activeKeysWithUsage: number
  totalUsed: number
  totalOverage: number
  totalMeteredRequests: number
  allowedRequests: number
  rateLimitRejected: number
  quotaRejected: number
  totalRejected: number
  activeBuckets: number
}

export interface InvoiceLineItem {
  id: number
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

export interface Invoice {
  id: number
  userId: number
  period: string
  totalAmount: number
  status: InvoiceStatus
  createdAt: string
  lineItems: InvoiceLineItem[]
}

export interface BillingSummary {
  invoiceCount: number
  totalRevenue: number
  paidRevenue: number
  pendingRevenue: number
  totalOverageRevenue: number
  revenueByPeriod: { period: string; revenue: number }[]
}

export interface ServiceHealthStatus {
  id: string
  name: string
  port: number
  role: string
  baseUrl: string
  status: 'UP' | 'DOWN' | 'DEGRADED'
  latencyMs: number
  details?: Record<string, unknown>
  error?: string
  checkedAt: string
}

export interface GatewayRouteInfo {
  route_id?: string
  predicate?: string
  uri?: string
  order?: number
}

export interface EurekaAppInstance {
  instanceId: string
  app: string
  ipAddr: string
  port: number
  status: string
}

export interface PlaygroundResult {
  id: string
  timestamp: string
  url: string
  city: string
  status: number
  statusText: string
  latencyMs: number
  rateLimitLimit: string | null
  rateLimitRemaining: string | null
  retryAfter: string | null
  body: unknown
}
