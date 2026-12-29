import { customerHttp } from './http'
import type {
  ApiKeySummary,
  CreateTenantPayload,
  GeneratedApiKeyResponse,
  Plan,
  PlanPayload,
  Tenant,
  UpdateTenantPayload,
  ValidateKeyResponse,
} from './types'

export const customerApi = {
  listTenants: async (): Promise<Tenant[]> => {
    const { data } = await customerHttp.get<Tenant[]>('/api/v1/customers')
    return data
  },

  getTenant: async (userId: number): Promise<Tenant> => {
    const { data } = await customerHttp.get<Tenant>(`/api/v1/customers/${userId}`)
    return data
  },

  createTenant: async (payload: CreateTenantPayload): Promise<Tenant> => {
    const { data } = await customerHttp.post<Tenant>('/api/v1/customers', payload)
    return data
  },

  updateTenant: async (userId: number, payload: UpdateTenantPayload): Promise<Tenant> => {
    const { data } = await customerHttp.put<Tenant>(`/api/v1/customers/${userId}`, payload)
    return data
  },

  deleteTenant: async (userId: number): Promise<void> => {
    await customerHttp.delete(`/api/v1/customers/${userId}`)
  },

  changePlan: async (userId: number, planName: string): Promise<Tenant> => {
    const { data } = await customerHttp.put<Tenant>(`/api/v1/customers/${userId}/plan`, { planName })
    return data
  },

  listAllKeys: async (): Promise<ApiKeySummary[]> => {
    const { data } = await customerHttp.get<ApiKeySummary[]>('/api/v1/customers/keys')
    return data
  },

  listTenantKeys: async (userId: number): Promise<ApiKeySummary[]> => {
    const { data } = await customerHttp.get<ApiKeySummary[]>(`/api/v1/customers/${userId}/keys`)
    return data
  },

  generateKey: async (userId: number): Promise<GeneratedApiKeyResponse> => {
    const { data } = await customerHttp.post<GeneratedApiKeyResponse>(`/api/v1/customers/${userId}/keys`)
    return data
  },

  revokeKey: async (keyId: number): Promise<void> => {
    await customerHttp.post(`/api/v1/customers/keys/${keyId}/revoke`)
  },

  validateKey: async (apiKey: string): Promise<ValidateKeyResponse> => {
    const { data } = await customerHttp.post<ValidateKeyResponse>('/api/v1/customers/keys/validate', { apiKey })
    return data
  },

  listPlans: async (): Promise<Plan[]> => {
    const { data } = await customerHttp.get<Plan[]>('/api/v1/plans')
    return data
  },

  createPlan: async (payload: PlanPayload): Promise<Plan> => {
    const { data } = await customerHttp.post<Plan>('/api/v1/plans', payload)
    return data
  },

  updatePlan: async (planId: number, payload: PlanPayload): Promise<Plan> => {
    const { data } = await customerHttp.put<Plan>(`/api/v1/plans/${planId}`, payload)
    return data
  },

  deletePlan: async (planId: number): Promise<void> => {
    await customerHttp.delete(`/api/v1/plans/${planId}`)
  },
}
