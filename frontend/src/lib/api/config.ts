const stripTrailingSlash = (val: string | undefined, fallback = ''): string => {
  const raw = (val ?? fallback).trim()
  return raw.endsWith('/') ? raw.slice(0, -1) : raw
}

export const API_CONFIG = {
  gatewayUrl: stripTrailingSlash(import.meta.env.VITE_GATEWAY_URL, ''),
  customerServiceUrl: stripTrailingSlash(import.meta.env.VITE_CUSTOMER_SERVICE_URL, ''),
  limiterServiceUrl: stripTrailingSlash(import.meta.env.VITE_LIMITER_SERVICE_URL, ''),
  billingServiceUrl: stripTrailingSlash(import.meta.env.VITE_BILLING_SERVICE_URL, ''),
  discoveryServiceUrl: stripTrailingSlash(import.meta.env.VITE_DISCOVERY_SERVICE_URL, ''),
  mockServiceUrl: stripTrailingSlash(import.meta.env.VITE_MOCK_SERVICE_URL, ''),
  health: {
    gateway: stripTrailingSlash(import.meta.env.VITE_HEALTH_GATEWAY_URL, '/svc/gateway'),
    customer: stripTrailingSlash(import.meta.env.VITE_HEALTH_CUSTOMER_URL, '/svc/customer'),
    limiter: stripTrailingSlash(import.meta.env.VITE_HEALTH_LIMITER_URL, '/svc/limiter'),
    billing: stripTrailingSlash(import.meta.env.VITE_HEALTH_BILLING_URL, '/svc/billing'),
    mock: stripTrailingSlash(import.meta.env.VITE_HEALTH_MOCK_URL, '/svc/mock'),
    discovery: stripTrailingSlash(import.meta.env.VITE_HEALTH_DISCOVERY_URL, '/svc/discovery'),
  },
} as const
