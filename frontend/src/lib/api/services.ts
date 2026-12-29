import { billingHttp, limiterHttp } from './http'
import type { BillingSummary, Invoice, InvoiceStatus, UsageRecord, UsageSummary } from './types'

export const limiterApi = {
  getUsageByKey: async (apiKeyId: number, period?: string): Promise<UsageRecord> => {
    const { data } = await limiterHttp.get<UsageRecord>(`/usage/${apiKeyId}`, {
      params: period ? { period } : undefined,
    })
    return data
  },

  listUsage: async (period?: string): Promise<UsageRecord[]> => {
    const { data } = await limiterHttp.get<UsageRecord[]>('/usage', {
      params: period ? { period } : undefined,
    })
    return data
  },

  listPeriods: async (): Promise<string[]> => {
    const { data } = await limiterHttp.get<string[]>('/usage/periods')
    return data
  },

  getSummary: async (period?: string): Promise<UsageSummary> => {
    const { data } = await limiterHttp.get<UsageSummary>('/usage/summary', {
      params: period ? { period } : undefined,
    })
    return data
  },

  evictBucket: async (apiKeyId: number): Promise<void> => {
    await limiterHttp.delete(`/limiter/buckets/${apiKeyId}`)
  },

  evictAllBuckets: async (): Promise<void> => {
    await limiterHttp.delete('/limiter/buckets')
  },
}

export const billingApi = {
  listInvoices: async (filters?: { period?: string; status?: string }): Promise<Invoice[]> => {
    const params: Record<string, string> = {}
    if (filters?.period && filters.period !== 'ALL') params.period = filters.period
    if (filters?.status && filters.status !== 'ALL') params.status = filters.status
    const { data } = await billingHttp.get<Invoice[]>('/billing/invoices', { params })
    return data
  },

  getInvoice: async (id: number): Promise<Invoice> => {
    const { data } = await billingHttp.get<Invoice>(`/billing/invoices/${id}`)
    return data
  },

  listTenantInvoices: async (userId: number): Promise<Invoice[]> => {
    const { data } = await billingHttp.get<Invoice[]>(`/billing/users/${userId}/invoices`)
    return data
  },

  generateInvoice: async (userId: number, apiKeyId: number, period: string): Promise<Invoice> => {
    const { data } = await billingHttp.post<Invoice>('/billing/invoices/generate', null, {
      params: { userId, apiKeyId, period },
    })
    return data
  },

  updateStatus: async (id: number, status: InvoiceStatus): Promise<Invoice> => {
    const { data } = await billingHttp.patch<Invoice>(`/billing/invoices/${id}/status`, { status })
    return data
  },

  getSummary: async (): Promise<BillingSummary> => {
    const { data } = await billingHttp.get<BillingSummary>('/billing/summary')
    return data
  },
}
