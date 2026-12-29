import axios, { type AxiosError } from 'axios'
import { API_CONFIG } from './config'

export const customerHttp = axios.create({
  baseURL: API_CONFIG.customerServiceUrl,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
})

export const limiterHttp = axios.create({
  baseURL: API_CONFIG.limiterServiceUrl,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
})

export const billingHttp = axios.create({
  baseURL: API_CONFIG.billingServiceUrl,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
})

export const gatewayHttp = axios.create({
  baseURL: API_CONFIG.gatewayUrl,
  timeout: 10000,
})

export function extractApiError(error: unknown, fallback = 'Request failed'): string {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ message?: string; error?: string }>
    if (axiosErr.response?.data?.message) {
      return axiosErr.response.data.message
    }
    if (axiosErr.response?.data?.error) {
      return axiosErr.response.data.error
    }
    if (axiosErr.code === 'ERR_NETWORK') {
      return 'Backend service unreachable. Ensure microservices are running.'
    }
    if (axiosErr.response) {
      return `${axiosErr.response.status} ${axiosErr.response.statusText || fallback}`
    }
    return axiosErr.message || fallback
  }
  if (error instanceof Error) {
    return error.message
  }
  return fallback
}
