import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity, CheckCircle2, RefreshCw, Route, Server, XCircle } from 'lucide-react'
import { PageHeader, StatCard } from '@/components/shared/primitives'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { healthApi } from '@/lib/api/health'
import { cn, formatDate } from '@/lib/utils'

export default function HealthPage() {
  const [autoRefresh, setAutoRefresh] = useState(true)

  const servicesQuery = useQuery({
    queryKey: ['health-all-detail'],
    queryFn: healthApi.checkAll,
    refetchInterval: autoRefresh ? 10000 : false,
  })

  const routesQuery = useQuery({
    queryKey: ['gateway-routes'],
    queryFn: healthApi.getGatewayRoutes,
    refetchInterval: autoRefresh ? 30000 : false,
    retry: false,
  })

  const eurekaQuery = useQuery({
    queryKey: ['eureka-apps'],
    queryFn: healthApi.getEurekaApps,
    refetchInterval: autoRefresh ? 15000 : false,
    retry: false,
  })

  const services = servicesQuery.data ?? []
  const upCount = services.filter((s) => s.status === 'UP').length
  const downCount = services.filter((s) => s.status === 'DOWN').length
  const avgLatency =
    services.length > 0
      ? Math.round(services.reduce((acc, s) => acc + s.latencyMs, 0) / services.length)
      : 0

  const refreshAll = () => {
    servicesQuery.refetch()
    routesQuery.refetch()
    eurekaQuery.refetch()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Service Health & Monitoring"
        description="Real-time Spring Boot Actuator probes, Eureka service registry, and Gateway route definitions"
        actions={
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch id="auto-refresh" checked={autoRefresh} onCheckedChange={setAutoRefresh} />
              <Label htmlFor="auto-refresh" className="cursor-pointer text-xs text-muted-foreground">
                Auto-refresh (10s)
              </Label>
            </div>
            <Button variant="outline" size="sm" onClick={refreshAll} disabled={servicesQuery.isFetching}>
              <RefreshCw className={cn('h-3.5 w-3.5', servicesQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Services"
          value={services.length || 6}
          subtext="Spring Boot microservices"
          icon={Server}
          loading={servicesQuery.isLoading}
        />
        <StatCard
          label="Healthy (UP)"
          value={upCount}
          subtext="Passing /actuator/health"
          icon={CheckCircle2}
          tone="success"
          loading={servicesQuery.isLoading}
        />
        <StatCard
          label="Unreachable (DOWN)"
          value={downCount}
          subtext="Failed health probe"
          icon={XCircle}
          tone={downCount > 0 ? 'danger' : 'success'}
          loading={servicesQuery.isLoading}
        />
        <StatCard
          label="Avg Probe Latency"
          value={`${avgLatency} ms`}
          subtext="Round-trip from browser"
          icon={Activity}
          tone="info"
          loading={servicesQuery.isLoading}
        />
      </div>

      {/* Service cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {servicesQuery.isLoading
          ? [1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)
          : services.map((svc) => (
              <Card key={svc.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">{svc.name}</CardTitle>
                      <CardDescription className="mt-1">{svc.role}</CardDescription>
                    </div>
                    <Badge
                      variant={
                        svc.status === 'UP'
                          ? 'success'
                          : svc.status === 'DEGRADED'
                            ? 'warning'
                            : 'destructive'
                      }
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          svc.status === 'UP'
                            ? 'bg-emerald-500'
                            : svc.status === 'DEGRADED'
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        )}
                      />
                      {svc.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 border-t border-border/60 pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Default port</span>
                    <span className="font-mono">{svc.port}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Latency</span>
                    <span className="font-mono">{svc.latencyMs} ms</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Last probe</span>
                    <span className="text-[11px] text-muted-foreground">{formatDate(svc.checkedAt)}</span>
                  </div>
                  {svc.error && (
                    <p className="truncate rounded bg-red-500/10 px-2 py-1 font-mono text-[11px] text-red-600 dark:text-red-400">
                      {svc.error}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Eureka + Gateway routes */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-muted-foreground" />
              <CardTitle>Eureka Registered Instances</CardTitle>
            </div>
            <CardDescription>Live registry fetched from discovery-service /eureka/apps</CardDescription>
          </CardHeader>
          {eurekaQuery.isLoading ? (
            <div className="p-5 pt-0">
              <Skeleton className="h-24 w-full" />
            </div>
          ) : eurekaQuery.isError ? (
            <div className="px-5 pb-5 text-xs text-muted-foreground">
              Discovery service unreachable — start discovery-service on port 8761 to inspect live instances.
            </div>
          ) : (eurekaQuery.data?.length ?? 0) === 0 ? (
            <div className="px-5 pb-5 text-xs text-muted-foreground">No instances currently registered in Eureka.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Application</TableHead>
                  <TableHead>Instance ID</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {eurekaQuery.data?.map((inst) => (
                  <TableRow key={inst.instanceId}>
                    <TableCell className="font-mono text-xs font-medium">{inst.app}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{inst.instanceId}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {inst.ipAddr}:{inst.port}
                    </TableCell>
                    <TableCell>
                      <Badge variant={inst.status === 'UP' ? 'success' : 'warning'}>{inst.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Route className="h-4 w-4 text-muted-foreground" />
              <CardTitle>API Gateway Routes</CardTitle>
            </div>
            <CardDescription>Active routes from api-gateway /actuator/gateway/routes</CardDescription>
          </CardHeader>
          {routesQuery.isLoading ? (
            <div className="p-5 pt-0">
              <Skeleton className="h-24 w-full" />
            </div>
          ) : routesQuery.isError ? (
            <div className="px-5 pb-5 text-xs text-muted-foreground">
              API Gateway unreachable — start api-gateway on port 8080 to inspect live routes.
            </div>
          ) : (routesQuery.data?.length ?? 0) === 0 ? (
            <div className="px-5 pb-5 text-xs text-muted-foreground">No routes reported by gateway.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Route ID</TableHead>
                  <TableHead>Target URI</TableHead>
                  <TableHead>Predicate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {routesQuery.data?.map((r, idx) => (
                  <TableRow key={r.route_id ?? idx}>
                    <TableCell className="font-mono text-xs font-medium">{r.route_id ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                      {r.uri ?? '—'}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {r.predicate ?? '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  )
}
