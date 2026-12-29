import path from 'path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  const gatewayTarget = env.VITE_PROXY_GATEWAY || 'http://localhost:8080'
  const customerTarget = env.VITE_PROXY_CUSTOMER || 'http://localhost:8081'
  const limiterTarget = env.VITE_PROXY_LIMITER || 'http://localhost:8082'
  const billingTarget = env.VITE_PROXY_BILLING || 'http://localhost:8083'
  const mockTarget = env.VITE_PROXY_MOCK || 'http://localhost:8084'
  const discoveryTarget = env.VITE_PROXY_DISCOVERY || 'http://localhost:8761'

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api/v1/weather': { target: gatewayTarget, changeOrigin: true },
        '/api/v1/customers': { target: customerTarget, changeOrigin: true },
        '/api/v1/plans': { target: customerTarget, changeOrigin: true },
        '/limiter': { target: limiterTarget, changeOrigin: true },
        '/usage': { target: limiterTarget, changeOrigin: true },
        '/billing': { target: billingTarget, changeOrigin: true },
        '/svc/gateway': {
          target: gatewayTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/svc\/gateway/, ''),
        },
        '/svc/customer': {
          target: customerTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/svc\/customer/, ''),
        },
        '/svc/limiter': {
          target: limiterTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/svc\/limiter/, ''),
        },
        '/svc/billing': {
          target: billingTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/svc\/billing/, ''),
        },
        '/svc/mock': {
          target: mockTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/svc\/mock/, ''),
        },
        '/svc/discovery': {
          target: discoveryTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/svc\/discovery/, ''),
        },
      },
    },
  }
})
