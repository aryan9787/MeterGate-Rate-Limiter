import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  CreditCard,
  Gauge,
  KeyRound,
  LayoutDashboard,
  Menu,
  Moon,
  ShieldCheck,
  Sliders,
  Sun,
  Terminal,
  Users,
  X,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/components/theme-provider'
import { healthApi } from '@/lib/api/health'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/tenants', label: 'Tenants', icon: Users },
  { to: '/api-keys', label: 'API Keys', icon: KeyRound },
  { to: '/plans', label: 'Plans & Limits', icon: Sliders },
  { to: '/analytics', label: 'Usage Analytics', icon: BarChart3 },
  { to: '/billing', label: 'Billing & Invoices', icon: CreditCard },
  { to: '/health', label: 'Service Health', icon: Activity },
  { to: '/playground', label: 'API Playground', icon: Terminal },
]

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()

  const { data: services } = useQuery({
    queryKey: ['health-all-indicator'],
    queryFn: healthApi.checkAll,
    refetchInterval: 30000,
    retry: false,
  })

  const upCount = services?.filter((s) => s.status === 'UP').length ?? 0
  const totalCount = services?.length ?? 6

  const currentNav = NAV_ITEMS.find((item) =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
  )

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 border-b border-border/80 px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <Gauge className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-none tracking-tight">MeterGate</p>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">Rate Limiter & Billing</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto h-8 w-8 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Platform
        </p>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border/80 p-3">
        <NavLink
          to="/health"
          onClick={() => setMobileOpen(false)}
          className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs transition-colors hover:bg-accent"
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                !services
                  ? 'bg-muted-foreground/50'
                  : upCount === totalCount
                    ? 'bg-emerald-500'
                    : upCount > 0
                      ? 'bg-amber-500'
                      : 'bg-red-500'
              )}
            />
            <span className="font-medium text-foreground">Cluster</span>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            {services ? `${upCount}/${totalCount} UP` : 'Checking...'}
          </span>
        </NavLink>
        <div className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Gateway auth: X-API-KEY</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-border/80 bg-card/60 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-64 border-r border-border bg-card shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/80 bg-background/85 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">MeterGate</span>
              <span className="hidden text-muted-foreground/50 sm:inline">/</span>
              <span className="font-medium text-foreground">{currentNav?.label ?? 'Dashboard'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="hidden h-8 text-xs sm:inline-flex"
              asChild
            >
              <NavLink to="/playground">
                <Terminal className="h-3.5 w-3.5" />
                Test Gateway
              </NavLink>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
