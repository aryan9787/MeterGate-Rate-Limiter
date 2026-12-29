import axios from 'axios'
import { API_CONFIG } from './config'
import type { EurekaAppInstance, GatewayRouteInfo, PlaygroundResult, ServiceHealthStatus } from './types'

const SERVICES = [
  { id: 'discovery-service', name: 'Discovery Service', port: 8761, role: 'Eureka Registry', baseUrl: API_CONFIG.health.discovery },
  { id: 'api-gateway', name: 'API Gateway', port: 8080, role: 'Reactive Edge Proxy', baseUrl: API_CONFIG.health.gateway },
  { id: 'customer-plan-service', name: 'Customer & Plan Service', port: 8081, role: 'Tenants, Plans & Keys', baseUrl: API_CONFIG.health.customer },
  { id: 'rate-limiter-service', name: 'Rate Limiter Service', port: 8082, role: 'Bucket4j & Usage Metering', baseUrl: API_CONFIG.health.limiter },
  { id: 'billing-service', name: 'Billing Service', port: 8083, role: 'Invoices & Overage', baseUrl: API_CONFIG.health.billing },
  { id: 'mock-target-service', name: 'Mock Target Service', port: 8084, role: 'Protected Weather API', baseUrl: API_CONFIG.health.mock },
] as const

export const healthApi = {
  checkAll: async (): Promise<ServiceHealthStatus[]> => {
    const results = await Promise.all(
      SERVICES.map(async (svc): Promise<ServiceHealthStatus> => {
        const start = performance.now()
        try {
          const { data } = await axios.get<{ status?: string; [key: string]: unknown }>(
            `${svc.baseUrl}/actuator/health`,
            { timeout: 5000 }
          )
          const latencyMs = Math.round(performance.now() - start)
          const status = data?.status === 'UP' ? 'UP' : 'DEGRADED'
          return {
            ...svc,
            status,
            latencyMs,
            details: data,
            checkedAt: new Date().toISOString(),
          }
        } catch (err) {
          const latencyMs = Math.round(performance.now() - start)
          return {
            ...svc,
            status: 'DOWN',
            latencyMs,
            error: axios.isAxiosError(err) ? err.message : 'Unreachable',
            checkedAt: new Date().toISOString(),
          }
        }
      })
    )
    return results
  },

  getGatewayRoutes: async (): Promise<GatewayRouteInfo[]> => {
    const { data } = await axios.get<GatewayRouteInfo[]>(
      `${API_CONFIG.health.gateway}/actuator/gateway/routes`,
      { timeout: 5000 }
    )
    return Array.isArray(data) ? data : []
  },

  getEurekaApps: async (): Promise<EurekaAppInstance[]> => {
    const { data } = await axios.get<{
      applications?: {
        application?: Array<{
          name: string
          instance: Array<{
            instanceId: string
            ipAddr: string
            port: { $: number }
            status: string
          }> | {
            instanceId: string
            ipAddr: string
            port: { $: number }
            status: string
          }
        }>
      }
    }>(`${API_CONFIG.health.discovery}/eureka/apps`, {
      timeout: 5000,
      headers: { Accept: 'application/json' },
    })

    const apps = data?.applications?.application ?? []
    const flattened: EurekaAppInstance[] = []
    for (const app of apps) {
      const list = Array.isArray(app.instance) ? app.instance : [app.instance]
      for (const inst of list) {
        if (!inst) continue
        flattened.push({
          instanceId: inst.instanceId,
          app: app.name,
          ipAddr: inst.ipAddr,
          port: inst.port?.$ ?? 0,
          status: inst.status,
        })
      }
    }
    return flattened
  },

  getMetricValue: async (serviceBase: string, metricName: string): Promise<number | null> => {
    try {
      const { data } = await axios.get<{ measurements?: Array<{ value: number }> }>(
        `${serviceBase}/actuator/metrics/${metricName}`,
        { timeout: 4000 }
      )
      return data?.measurements?.[0]?.value ?? null
    } catch {
      return null
    }
  },
}

export const playgroundApi = {
  callWeather: async (apiKey: string, city: string): Promise<PlaygroundResult> => {
    const url = `${API_CONFIG.gatewayUrl}/api/v1/weather?city=${encodeURIComponent(city)}`
    const start = performance.now()
    const res = await fetch(url, {
      method: 'GET',
      headers: apiKey.trim() ? { 'X-API-KEY': apiKey.trim() } : {},
    })
    const latencyMs = Math.round(performance.now() - start)
    let body: unknown = null
    const text = await res.text()
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }

    return {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      url,
      city,
      status: res.status,
      statusText: res.statusText || (res.status === 429 ? 'Too Many Requests' : res.status === 200 ? 'OK' : ''),
      latencyMs,
      rateLimitLimit: res.headers.get('X-RateLimit-Limit'),
      rateLimitRemaining: res.headers.get('X-RateLimit-Remaining'),
      retryAfter: res.headers.get('Retry-After'),
      body,
    }
  },
}
