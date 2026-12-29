import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Play, Trash2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { PageHeader } from '@/components/shared/primitives'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { playgroundApi } from '@/lib/api/health'
import type { PlaygroundResult } from '@/lib/api/types'
import { cn } from '@/lib/utils'

const SESSION_KEY_STORAGE = 'metergate-playground-apikey'

function statusBadgeVariant(status: number) {
  if (status >= 200 && status < 300) return 'success' as const
  if (status === 429) return 'warning' as const
  if (status === 401 || status === 403 || status >= 500) return 'destructive' as const
  return 'secondary' as const
}

function statusBarColor(status: number) {
  if (status >= 200 && status < 300) return '#10b981'
  if (status === 429) return '#f59e0b'
  return '#f43f5e'
}

export default function PlaygroundPage() {
  const queryClient = useQueryClient()
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem(SESSION_KEY_STORAGE) ?? '')
  const [showKey, setShowKey] = useState(false)
  const [city, setCity] = useState('Mumbai')
  const [burstCount, setBurstCount] = useState(12)
  const [running, setRunning] = useState(false)
  const [history, setHistory] = useState<PlaygroundResult[]>([])
  const [selected, setSelected] = useState<PlaygroundResult | null>(null)

  useEffect(() => {
    if (apiKey) {
      sessionStorage.setItem(SESSION_KEY_STORAGE, apiKey)
    } else {
      sessionStorage.removeItem(SESSION_KEY_STORAGE)
    }
  }, [apiKey])

  const sendSingle = async () => {
    setRunning(true)
    try {
      const result = await playgroundApi.callWeather(apiKey, city || 'Delhi')
      setHistory((prev) => [result, ...prev].slice(0, 50))
      setSelected(result)
      if (result.status === 429) {
        toast.warning(`HTTP 429 Rate Limit Exceeded (Retry-After: ${result.retryAfter ?? '?'}s)`)
      } else if (result.status === 403) {
        toast.error('HTTP 403 Monthly Quota Exceeded (HARD_CAP)')
      } else if (result.status === 401) {
        toast.error('HTTP 401 Invalid or missing X-API-KEY')
      } else if (result.status >= 200 && result.status < 300) {
        toast.success(`200 OK · ${result.latencyMs} ms`)
      }
      queryClient.invalidateQueries({ queryKey: ['usage-summary'] })
      queryClient.invalidateQueries({ queryKey: ['usage-list'] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gateway request failed')
    } finally {
      setRunning(false)
    }
  }

  const sendBurst = async () => {
    const count = Math.min(30, Math.max(2, Number(burstCount) || 12))
    setRunning(true)
    let ok = 0
    let limited = 0
    let errors = 0
    try {
      for (let i = 0; i < count; i++) {
        const result = await playgroundApi.callWeather(apiKey, city || 'Delhi')
        if (result.status >= 200 && result.status < 300) ok++
        else if (result.status === 429) limited++
        else errors++
        setHistory((prev) => [result, ...prev].slice(0, 50))
        setSelected(result)
      }
      if (limited > 0) {
        toast.warning(`Burst complete: ${ok} allowed, ${limited} HTTP 429 rate-limited, ${errors} errors`)
      } else {
        toast.success(`Burst complete: ${ok} allowed, ${errors} errors`)
      }
      queryClient.invalidateQueries({ queryKey: ['usage-summary'] })
      queryClient.invalidateQueries({ queryKey: ['usage-list'] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Burst test failed')
    } finally {
      setRunning(false)
    }
  }

  const chartData = useMemo(
    () =>
      [...history]
        .slice(0, 20)
        .reverse()
        .map((r, idx) => ({
          idx: `#${idx + 1}`,
          latencyMs: r.latencyMs,
          status: r.status,
        })),
    [history]
  )

  const summaryCounts = useMemo(() => {
    let ok = 0
    let rateLimited = 0
    let forbidden = 0
    let unauth = 0
    for (const r of history) {
      if (r.status >= 200 && r.status < 300) ok++
      else if (r.status === 429) rateLimited++
      else if (r.status === 403) forbidden++
      else if (r.status === 401) unauth++
    }
    return { ok, rateLimited, forbidden, unauth }
  }, [history])

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Playground"
        description="Send live requests through the API Gateway to inspect latency, headers, quota consumption, and HTTP 429 enforcement"
        actions={
          history.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setHistory([])
                setSelected(null)
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear History
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Badge variant="info" className="font-mono">
              GET
            </Badge>
            <code className="font-mono text-xs font-medium">/api/v1/weather?city={city || 'Delhi'}</code>
          </CardTitle>
          <CardDescription>
            Protected by <code className="font-mono">ApiKeyValidationFilter</code> → Bucket4j token bucket → mock-target-service. Keys stay only in this tab&apos;s sessionStorage.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-12">
            <div className="space-y-2 md:col-span-6">
              <Label htmlFor="pg-key">X-API-KEY Header</Label>
              <div className="relative">
                <Input
                  id="pg-key"
                  type={showKey ? 'text' : 'password'}
                  placeholder="sk_live_..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="pr-10 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label="Toggle API key visibility"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2 md:col-span-3">
              <Label htmlFor="pg-city">City Query Param</Label>
              <Input
                id="pg-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Mumbai"
              />
            </div>
            <div className="space-y-2 md:col-span-3">
              <Label htmlFor="pg-burst">Burst Size (max 30)</Label>
              <Input
                id="pg-burst"
                type="number"
                min={2}
                max={30}
                value={burstCount}
                onChange={(e) => setBurstCount(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={sendSingle} disabled={running}>
              <Play className="h-4 w-4" />
              {running ? 'Sending...' : 'Send Request'}
            </Button>
            <Button variant="outline" onClick={sendBurst} disabled={running}>
              <Zap className="h-4 w-4 text-amber-500" />
              Burst Test ({Math.min(30, Math.max(2, Number(burstCount) || 12))}x)
            </Button>
            {history.length > 0 && (
              <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="success">200 OK: {summaryCounts.ok}</Badge>
                <Badge variant="warning">429: {summaryCounts.rateLimited}</Badge>
                {summaryCounts.forbidden > 0 && (
                  <Badge variant="destructive">403: {summaryCounts.forbidden}</Badge>
                )}
                {summaryCounts.unauth > 0 && (
                  <Badge variant="destructive">401: {summaryCounts.unauth}</Badge>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Latest Response</CardTitle>
              {selected && (
                <div className="flex items-center gap-2">
                  <Badge variant={statusBadgeVariant(selected.status)}>
                    {selected.status} {selected.statusText}
                  </Badge>
                  <Badge variant="outline" className="font-mono">
                    {selected.latencyMs} ms
                  </Badge>
                </div>
              )}
            </div>
            <CardDescription>Response body and rate-limit headers exposed by API Gateway</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selected ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Send a request above to inspect the live response.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-border bg-muted/40 p-2.5">
                    <span className="text-[11px] text-muted-foreground">X-RateLimit-Limit</span>
                    <p className="mt-1 font-mono font-semibold">{selected.rateLimitLimit ?? '—'}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/40 p-2.5">
                    <span className="text-[11px] text-muted-foreground">X-RateLimit-Remaining</span>
                    <p className="mt-1 font-mono font-semibold">{selected.rateLimitRemaining ?? '—'}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/40 p-2.5">
                    <span className="text-[11px] text-muted-foreground">Retry-After</span>
                    <p className={cn('mt-1 font-mono font-semibold', selected.retryAfter && 'text-amber-600 dark:text-amber-400')}>
                      {selected.retryAfter ? `${selected.retryAfter}s` : '—'}
                    </p>
                  </div>
                </div>
                <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs text-zinc-100">
                  {typeof selected.body === 'string'
                    ? selected.body
                    : JSON.stringify(selected.body, null, 2)}
                </pre>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Request Latency (ms)</CardTitle>
            <CardDescription>Last 20 requests colored by status (green 2xx, amber 429, red error)</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {chartData.length === 0 ? (
              <p className="py-16 text-center text-xs text-muted-foreground">
                Run a single request or burst test to visualize response latencies.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="idx" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value: number, _name, item) => [
                      `${value} ms (HTTP ${item?.payload?.status})`,
                      'Latency',
                    ]}
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="latencyMs" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={statusBarColor(entry.status)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {history.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Request Log</CardTitle>
            <CardDescription>Click any row to inspect its response payload and headers</CardDescription>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>City</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Latency</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Retry-After</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((r) => (
                <TableRow
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className={cn('cursor-pointer', selected?.id === r.id && 'bg-muted/60')}
                >
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {new Date(r.timestamp).toLocaleTimeString()}
                  </TableCell>
                  <TableCell className="text-xs font-medium">{r.city}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadgeVariant(r.status)}>{r.status}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.latencyMs} ms</TableCell>
                  <TableCell className="font-mono text-xs">{r.rateLimitRemaining ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {r.retryAfter ? `${r.retryAfter}s` : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
