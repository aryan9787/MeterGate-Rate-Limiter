import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Gauge,
  KeyRound,
  ShieldAlert,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts'
import { PageHeader, StatCard, EmptyState, ErrorState } from '@/components/shared/primitives'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { customerApi } from '@/lib/api/customers'
import { billingApi, limiterApi } from '@/lib/api/services'
import { healthApi } from '@/lib/api/health'
import { extractApiError } from '@/lib/api/http'
import { formatCurrency, formatNumber, getCurrentPeriod } from '@/lib/utils'

const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#0ea5e9']

export default function DashboardPage() {
  const period = getCurrentPeriod()

  const tenantsQuery = useQuery({ queryKey: ['tenants'], queryFn: customerApi.listTenants })
  const keysQuery = useQuery({ queryKey: ['api-keys'], queryFn: customerApi.listAllKeys })
  const usageSummaryQuery = useQuery({
    queryKey: ['usage-summary', period],
    queryFn: () => limiterApi.getSummary(period),
  })
  const usageListQuery = useQuery({
    queryKey: ['usage-list', period],
    queryFn: () => limiterApi.listUsage(period),
  })
  const billingSummaryQuery = useQuery({
    queryKey: ['billing-summary'],
    queryFn: billingApi.getSummary,
  })
  const invoicesQuery = useQuery({
    queryKey: ['invoices', 'ALL', 'ALL'],
    queryFn: () => billingApi.listInvoices(),
  })
  const healthQuery = useQuery({
    queryKey: ['health-all-indicator'],
    queryFn: healthApi.checkAll,
    refetchInterval: 30000,
    retry: false,
  })

  const activeKeysCount = useMemo(
    () => keysQuery.data?.filter((k) => k.status === 'ACTIVE').length ?? 0,
    [keysQuery.data]
  )

  const planDistribution = useMemo(() => {
    const counts = new Map<string, number>()
    for (const t of tenantsQuery.data ?? []) {
      const name = t.plan?.name ?? 'UNKNOWN'
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }))
  }, [tenantsQuery.data])

  const trafficBreakdown = useMemo(() => {
    const s = usageSummaryQuery.data
    if (!s) return []
    return [
      { name: 'Allowed', count: s.allowedRequests, fill: '#10b981' },
      { name: '429 Rate Limit', count: s.rateLimitRejected, fill: '#f59e0b' },
      { name: '403 Hard Cap', count: s.quotaRejected, fill: '#f43f5e' },
    ]
  }, [usageSummaryQuery.data])

  const quotaStats = useMemo(() => {
    const keys = keysQuery.data ?? []
    const tenantsById = new Map((tenantsQuery.data ?? []).map((t) => [t.id, t]))
    const usageByKey = new Map((usageListQuery.data ?? []).map((u) => [u.apiKeyId, u]))

    let totalQuota = 0
    let totalConsumed = 0

    const items = keys
      .filter((k) => k.status === 'ACTIVE')
      .map((k) => {
        const tenant = tenantsById.get(k.userId)
        const quota = tenant?.plan?.monthlyQuota ?? 0
        const usage = usageByKey.get(k.keyId)
        const used = usage ? usage.usedCount + usage.overageCount : 0
        totalQuota += quota
        totalConsumed += used
        const pct = quota > 0 ? Math.min(100, (used / quota) * 100) : 0
        return {
          keyId: k.keyId,
          keyPrefix: k.keyPrefix,
          userName: k.userName,
          planName: k.planName,
          used,
          quota,
          overage: usage?.overageCount ?? 0,
          pct,
        }
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 5)

    const overallPct = totalQuota > 0 ? (totalConsumed / totalQuota) * 100 : 0
    return { items, totalQuota, totalConsumed, overallPct }
  }, [keysQuery.data, tenantsQuery.data, usageListQuery.data])

  const totalRequests =
    (usageSummaryQuery.data?.allowedRequests ?? 0) + (usageSummaryQuery.data?.totalRejected ?? 0)
  const meteredTotal = usageSummaryQuery.data?.totalMeteredRequests ?? 0
  const displayedRequests = Math.max(totalRequests, meteredTotal)

  const recentInvoices = (invoicesQuery.data ?? []).slice(0, 5)
  const tenantsById = useMemo(
    () => new Map((tenantsQuery.data ?? []).map((t) => [t.id, t])),
    [tenantsQuery.data]
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={`Live telemetry, quotas, and revenue for billing period ${period}`}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/tenants">Manage Tenants</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/playground">
                Open Playground
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </>
        }
      />

      {/* Primary KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Requests"
          value={formatNumber(displayedRequests)}
          subtext={`${formatNumber(usageSummaryQuery.data?.totalMeteredRequests)} metered in ${period}`}
          icon={Activity}
          tone="info"
          loading={usageSummaryQuery.isLoading}
        />
        <StatCard
          label="Allowed / Rejected"
          value={`${formatNumber(usageSummaryQuery.data?.allowedRequests)} / ${formatNumber(usageSummaryQuery.data?.totalRejected)}`}
          subtext={`${formatNumber(usageSummaryQuery.data?.rateLimitRejected)} 429s · ${formatNumber(usageSummaryQuery.data?.quotaRejected)} 403s`}
          icon={ShieldAlert}
          tone={
            (usageSummaryQuery.data?.totalRejected ?? 0) > 0 ? 'warning' : 'success'
          }
          loading={usageSummaryQuery.isLoading}
        />
        <StatCard
          label="Quota Consumption"
          value={`${quotaStats.overallPct.toFixed(1)}%`}
          subtext={`${formatNumber(quotaStats.totalConsumed)} of ${formatNumber(quotaStats.totalQuota)} monthly quota`}
          icon={Gauge}
          tone={quotaStats.overallPct >= 90 ? 'danger' : 'default'}
          loading={usageListQuery.isLoading || keysQuery.isLoading}
        />
        <StatCard
          label="Total Revenue"
          value={formatCurrency(billingSummaryQuery.data?.totalRevenue)}
          subtext={`${formatCurrency(billingSummaryQuery.data?.totalOverageRevenue)} overage · ${billingSummaryQuery.data?.invoiceCount ?? 0} invoices`}
          icon={CreditCard}
          tone="success"
          loading={billingSummaryQuery.isLoading}
        />
      </div>

      {/* Secondary KPI pills */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Registered Tenants"
          value={formatNumber(tenantsQuery.data?.length)}
          subtext="Active customer accounts"
          icon={Users}
          loading={tenantsQuery.isLoading}
        />
        <StatCard
          label="Active API Keys"
          value={formatNumber(activeKeysCount)}
          subtext={`${formatNumber(keysQuery.data?.length)} total issued`}
          icon={KeyRound}
          loading={keysQuery.isLoading}
        />
        <StatCard
          label="Healthy Microservices"
          value={
            healthQuery.data
              ? `${healthQuery.data.filter((s) => s.status === 'UP').length} / ${healthQuery.data.length}`
              : '—'
          }
          subtext={`${usageSummaryQuery.data?.activeBuckets ?? 0} active token buckets`}
          icon={CheckCircle2}
          tone="success"
          loading={healthQuery.isLoading}
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Live Traffic Outcomes</CardTitle>
            <CardDescription>
              Micrometer counters since rate-limiter-service started
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[270px]">
            {usageSummaryQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : usageSummaryQuery.isError ? (
              <ErrorState
                message={extractApiError(usageSummaryQuery.error)}
                onRetry={() => usageSummaryQuery.refetch()}
              />
            ) : trafficBreakdown.every((d) => d.count === 0) ? (
              <EmptyState
                icon={Activity}
                title="No live traffic recorded yet"
                description="Send requests through the API Gateway Playground to populate live allowed and rejected counters."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/playground">Send Test Request</Link>
                  </Button>
                }
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trafficBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {trafficBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Revenue by Billing Period</CardTitle>
            <CardDescription>Aggregated from generated and paid invoices</CardDescription>
          </CardHeader>
          <CardContent className="h-[270px]">
            {billingSummaryQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : billingSummaryQuery.isError ? (
              <ErrorState
                message={extractApiError(billingSummaryQuery.error)}
                onRetry={() => billingSummaryQuery.refetch()}
              />
            ) : (billingSummaryQuery.data?.revenueByPeriod?.length ?? 0) === 0 ? (
              <EmptyState
                icon={CreditCard}
                title="No invoices generated yet"
                description="Generate an invoice in Billing & Invoices to visualize revenue trends."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/billing">Go to Billing</Link>
                  </Button>
                }
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={billingSummaryQuery.data?.revenueByPeriod ?? []}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: number) => [formatCurrency(val), 'Revenue']}
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#revGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Top Quota Consumers, Plan Distribution, Recent Invoices */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Plan Distribution</CardTitle>
            <CardDescription>Tenants grouped by subscription tier</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            {tenantsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : planDistribution.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No tenants yet"
                description="Create a tenant to see plan distribution."
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center">
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={planDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {planDistribution.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="mt-1 flex flex-wrap justify-center gap-3 text-xs">
                  {planDistribution.map((item, idx) => (
                    <div key={item.name} className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="font-medium">{item.name}</span>
                      <span className="text-muted-foreground">({item.value})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Top Quota Usage</CardTitle>
              <CardDescription>Active keys in {period}</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/analytics">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {keysQuery.isLoading || usageListQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : quotaStats.items.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No active API keys available yet.
              </p>
            ) : (
              quotaStats.items.map((item) => (
                <div key={item.keyId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="min-w-0 truncate">
                      <span className="font-medium">{item.userName}</span>
                      <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                        {item.keyPrefix}…
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {formatNumber(item.used)} / {formatNumber(item.quota)}
                    </span>
                  </div>
                  <Progress
                    value={item.pct}
                    indicatorClassName={
                      item.pct >= 100
                        ? 'bg-red-500'
                        : item.pct >= 80
                          ? 'bg-amber-500'
                          : 'bg-indigo-500'
                    }
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Invoices</CardTitle>
              <CardDescription>Latest billing activity</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/billing">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {invoicesQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : recentInvoices.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No invoices have been generated yet.
              </p>
            ) : (
              recentInvoices.map((inv) => {
                const tenant = tenantsById.get(inv.userId)
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {tenant?.name ?? `Tenant #${inv.userId}`}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        #{inv.id} · {inv.period}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">
                        {formatCurrency(inv.totalAmount)}
                      </span>
                      <Badge variant={inv.status === 'PAID' ? 'success' : 'warning'}>
                        {inv.status}
                      </Badge>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
