import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  BarChart3,
  Gauge,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatCard,
  TableSkeleton,
} from '@/components/shared/primitives'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { customerApi } from '@/lib/api/customers'
import { limiterApi } from '@/lib/api/services'
import { extractApiError } from '@/lib/api/http'
import { formatNumber, getCurrentPeriod } from '@/lib/utils'

export default function AnalyticsPage() {
  const defaultPeriod = getCurrentPeriod()
  const [period, setPeriod] = useState(defaultPeriod)
  const [planFilter, setPlanFilter] = useState('ALL')

  const periodsQuery = useQuery({
    queryKey: ['usage-periods'],
    queryFn: limiterApi.listPeriods,
  })
  const summaryQuery = useQuery({
    queryKey: ['usage-summary', period],
    queryFn: () => limiterApi.getSummary(period),
    refetchInterval: 15000,
  })
  const usageQuery = useQuery({
    queryKey: ['usage-list', period],
    queryFn: () => limiterApi.listUsage(period),
    refetchInterval: 15000,
  })
  const keysQuery = useQuery({ queryKey: ['api-keys'], queryFn: customerApi.listAllKeys })
  const tenantsQuery = useQuery({ queryKey: ['tenants'], queryFn: customerApi.listTenants })
  const plansQuery = useQuery({ queryKey: ['plans'], queryFn: customerApi.listPlans })

  const availablePeriods = useMemo(() => {
    const set = new Set<string>([defaultPeriod, ...(periodsQuery.data ?? [])])
    return Array.from(set).sort().reverse()
  }, [defaultPeriod, periodsQuery.data])

  const enrichedRows = useMemo(() => {
    const keysById = new Map((keysQuery.data ?? []).map((k) => [k.keyId, k]))
    const tenantsById = new Map((tenantsQuery.data ?? []).map((t) => [t.id, t]))

    return (usageQuery.data ?? [])
      .map((u) => {
        const key = keysById.get(u.apiKeyId)
        const tenant = key ? tenantsById.get(key.userId) : undefined
        const quota = tenant?.plan?.monthlyQuota ?? 0
        const pct = quota > 0 ? Math.min(100, (u.totalUsage / quota) * 100) : 0
        return {
          ...u,
          label: key ? `${key.userName} (#${u.apiKeyId})` : `Key #${u.apiKeyId}`,
          userName: key?.userName ?? 'Unknown',
          keyPrefix: key?.keyPrefix ?? '—',
          planName: tenant?.plan?.name ?? key?.planName ?? '—',
          quotaPolicy: tenant?.plan?.quotaPolicy ?? '—',
          quota,
          pct,
        }
      })
      .filter((row) => planFilter === 'ALL' || row.planName === planFilter)
      .sort((a, b) => b.totalUsage - a.totalUsage)
  }, [usageQuery.data, keysQuery.data, tenantsQuery.data, planFilter])

  const outcomeData = useMemo(() => {
    const s = summaryQuery.data
    if (!s) return []
    return [
      { name: 'Allowed', value: s.allowedRequests, color: '#10b981' },
      { name: '429 Rate Limited', value: s.rateLimitRejected, color: '#f59e0b' },
      { name: '403 Hard Cap', value: s.quotaRejected, color: '#f43f5e' },
    ]
  }, [summaryQuery.data])

  const refetchAll = () => {
    summaryQuery.refetch()
    usageQuery.refetch()
    periodsQuery.refetch()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage Analytics"
        description="Metered request consumption, overage breakdown, and live rate-limiter counters"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue placeholder="Period" />
              </SelectTrigger>
              <SelectContent>
                {availablePeriods.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue placeholder="Plan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Plans</SelectItem>
                {(plansQuery.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.name}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={refetchAll}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Metered Requests"
          value={formatNumber(summaryQuery.data?.totalMeteredRequests)}
          subtext={`Period ${period}`}
          icon={Activity}
          tone="info"
          loading={summaryQuery.isLoading}
        />
        <StatCard
          label="Within Quota"
          value={formatNumber(summaryQuery.data?.totalUsed)}
          subtext={`${summaryQuery.data?.activeKeysWithUsage ?? 0} keys with traffic`}
          icon={Gauge}
          tone="success"
          loading={summaryQuery.isLoading}
        />
        <StatCard
          label="Overage Requests"
          value={formatNumber(summaryQuery.data?.totalOverage)}
          subtext="Billable SOFT_CAP excess"
          icon={TrendingUp}
          tone={(summaryQuery.data?.totalOverage ?? 0) > 0 ? 'warning' : 'default'}
          loading={summaryQuery.isLoading}
        />
        <StatCard
          label="Rejected (Live)"
          value={formatNumber(summaryQuery.data?.totalRejected)}
          subtext={`${formatNumber(summaryQuery.data?.rateLimitRejected)} 429 · ${formatNumber(summaryQuery.data?.quotaRejected)} 403`}
          icon={ShieldAlert}
          tone={(summaryQuery.data?.totalRejected ?? 0) > 0 ? 'danger' : 'success'}
          loading={summaryQuery.isLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Usage by API Key ({period})</CardTitle>
            <CardDescription>Regular included usage vs billable overage requests</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {usageQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : usageQuery.isError ? (
              <ErrorState message={extractApiError(usageQuery.error)} onRetry={() => usageQuery.refetch()} />
            ) : enrichedRows.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title={`No metered usage for ${period}`}
                description="Send requests through the API Gateway to populate usage counters."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={enrichedRows} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="usedCount" name="Included Usage" stackId="a" fill="#6366f1" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="overageCount" name="Overage" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Enforcement Decisions</CardTitle>
            <CardDescription>
              Live counters · {summaryQuery.data?.activeBuckets ?? 0} active token buckets
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {summaryQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : outcomeData.every((d) => d.value === 0) ? (
              <EmptyState
                icon={ShieldAlert}
                title="No live decisions yet"
                description="Counters reset when rate-limiter-service restarts."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={outcomeData} layout="vertical" margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                    {outcomeData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Quota Consumption Table</CardTitle>
          <CardDescription>Detailed usage counters stored in metergate_limiter.usage_counters</CardDescription>
        </CardHeader>
        {usageQuery.isLoading ? (
          <TableSkeleton rows={4} cols={7} />
        ) : enrichedRows.length === 0 ? (
          <div className="p-6 pt-0 text-xs text-muted-foreground">No usage records for the selected filters.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>API Key</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Included</TableHead>
                <TableHead>Overage</TableHead>
                <TableHead>Total / Quota</TableHead>
                <TableHead className="w-48">Utilization</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrichedRows.map((row) => (
                <TableRow key={`${row.apiKeyId}-${row.period}`}>
                  <TableCell className="font-mono text-xs">
                    #{row.apiKeyId}
                    {row.keyPrefix !== '—' && (
                      <span className="ml-1.5 text-muted-foreground">{row.keyPrefix}…</span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{row.userName}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{row.planName}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{formatNumber(row.usedCount)}</TableCell>
                  <TableCell className="font-mono text-xs">
                    <span className={row.overageCount > 0 ? 'font-semibold text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}>
                      {formatNumber(row.overageCount)}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {formatNumber(row.totalUsage)} / {formatNumber(row.quota)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress
                        value={row.pct}
                        indicatorClassName={
                          row.pct >= 100 ? 'bg-red-500' : row.pct >= 80 ? 'bg-amber-500' : 'bg-indigo-500'
                        }
                      />
                      <span className="w-10 text-right font-mono text-[11px] text-muted-foreground">
                        {row.pct.toFixed(0)}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
