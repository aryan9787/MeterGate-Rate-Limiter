import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Ban, Check, Copy, KeyRound, Plus, RefreshCw, Search } from 'lucide-react'
import { toast } from 'sonner'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  TableSkeleton,
} from '@/components/shared/primitives'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import type { ApiKeySummary, GeneratedApiKeyResponse } from '@/lib/api/types'
import { formatDate, maskKeyPrefix } from '@/lib/utils'

export default function ApiKeysPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [generateOpen, setGenerateOpen] = useState(false)
  const [selectedTenantId, setSelectedTenantId] = useState<string>('')
  const [generatedKey, setGeneratedKey] = useState<GeneratedApiKeyResponse | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [revokeTarget, setRevokeTarget] = useState<ApiKeySummary | null>(null)

  const keysQuery = useQuery({ queryKey: ['api-keys'], queryFn: customerApi.listAllKeys })
  const tenantsQuery = useQuery({ queryKey: ['tenants'], queryFn: customerApi.listTenants })

  const generateMutation = useMutation({
    mutationFn: (userId: number) => customerApi.generateKey(userId),
    onSuccess: (data) => {
      setGeneratedKey(data)
      queryClient.invalidateQueries({ queryKey: ['api-keys'] })
      toast.success('API key generated — copy it now, it will not be shown again')
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to generate API key')),
  })

  const revokeMutation = useMutation({
    mutationFn: async (keyId: number) => {
      await customerApi.revokeKey(keyId)
      await limiterApi.evictBucket(keyId).catch(() => undefined)
    },
    onSuccess: () => {
      toast.success('API key revoked and bucket evicted')
      queryClient.invalidateQueries({ queryKey: ['api-keys'] })
      setRevokeTarget(null)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to revoke API key')),
  })

  const evictMutation = useMutation({
    mutationFn: (keyId: number) => limiterApi.evictBucket(keyId),
    onSuccess: () => toast.success('In-memory token bucket evicted'),
    onError: (err) => toast.error(extractApiError(err, 'Failed to evict bucket')),
  })

  const copyText = async (text: string, marker: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(marker)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopiedId((prev) => (prev === marker ? null : prev)), 2000)
    } catch {
      toast.error('Clipboard copy failed')
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (keysQuery.data ?? []).filter((k) => {
      const matchesStatus = statusFilter === 'ALL' || k.status === statusFilter
      const matchesSearch =
        !q ||
        k.userName.toLowerCase().includes(q) ||
        k.userEmail.toLowerCase().includes(q) ||
        k.keyPrefix.toLowerCase().includes(q) ||
        String(k.keyId).includes(q)
      return matchesStatus && matchesSearch
    })
  }, [keysQuery.data, search, statusFilter])

  const openGenerate = () => {
    setGeneratedKey(null)
    const firstId = tenantsQuery.data?.[0]?.id
    setSelectedTenantId(firstId ? String(firstId) : '')
    setGenerateOpen(true)
  }

  const handleGenerate = () => {
    if (!selectedTenantId) {
      toast.error('Select a tenant first')
      return
    }
    generateMutation.mutate(Number(selectedTenantId))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Keys"
        description="Issue, mask, copy prefixes, and revoke SHA-256 hashed credentials"
        actions={
          <Button size="sm" onClick={openGenerate}>
            <Plus className="h-4 w-4" />
            Generate Key
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by tenant, email, prefix, or key ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="ACTIVE">ACTIVE</SelectItem>
            <SelectItem value="REVOKED">REVOKED</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {keysQuery.isLoading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : keysQuery.isError ? (
          <div className="p-6">
            <ErrorState
              message={extractApiError(keysQuery.error)}
              onRetry={() => keysQuery.refetch()}
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={KeyRound}
              title={search || statusFilter !== 'ALL' ? 'No matching API keys' : 'No API keys issued yet'}
              description="Generate a Stripe-style sk_live_ key for a tenant to authenticate requests through the gateway."
              action={
                !search && statusFilter === 'ALL' ? (
                  <Button size="sm" onClick={openGenerate}>
                    <Plus className="h-4 w-4" />
                    Generate Key
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Masked Key</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((k) => (
                <TableRow key={k.keyId}>
                  <TableCell className="font-mono text-xs text-muted-foreground">#{k.keyId}</TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium">{k.userName}</p>
                      <p className="text-xs text-muted-foreground">{k.userEmail}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{k.planName}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                        {maskKeyPrefix(k.keyPrefix)}
                      </code>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Copy key prefix"
                        onClick={() => copyText(k.keyPrefix, `prefix-${k.keyId}`)}
                      >
                        {copiedId === `prefix-${k.keyId}` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={k.status === 'ACTIVE' ? 'success' : 'destructive'}>
                      {k.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <div>{formatDate(k.createdAt)}</div>
                    {k.revokedAt && (
                      <div className="text-[11px] text-red-500">Revoked {formatDate(k.revokedAt)}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        title="Reset in-memory token bucket"
                        onClick={() => evictMutation.mutate(k.keyId)}
                        disabled={evictMutation.isPending}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reset Bucket
                      </Button>
                      {k.status === 'ACTIVE' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-destructive hover:text-destructive"
                          onClick={() => setRevokeTarget(k)}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Generate Key Dialog */}
      <Dialog
        open={generateOpen}
        onOpenChange={(open) => {
          setGenerateOpen(open)
          if (!open) setGeneratedKey(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{generatedKey ? 'Save Your New API Key' : 'Generate API Key'}</DialogTitle>
            <DialogDescription>
              {generatedKey
                ? 'Only the SHA-256 hash is stored in the database. This raw key cannot be retrieved again.'
                : 'Select the tenant that will own the newly generated API key.'}
            </DialogDescription>
          </DialogHeader>

          {!generatedKey ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Tenant</Label>
                <Select value={selectedTenantId} onValueChange={setSelectedTenantId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose tenant..." />
                  </SelectTrigger>
                  <SelectContent>
                    {(tenantsQuery.data ?? []).map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        #{t.id} · {t.name} ({t.plan?.name})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(tenantsQuery.data?.length ?? 0) === 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  No tenants found. Create a tenant first before issuing API keys.
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setGenerateOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleGenerate}
                  disabled={generateMutation.isPending || !selectedTenantId}
                >
                  {generateMutation.isPending ? 'Generating...' : 'Generate API Key'}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Store this key securely now. Once you close this dialog, only the prefix{' '}
                  <code className="font-mono font-semibold">{generatedKey.keyPrefix}</code> will remain visible.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Input readOnly value={generatedKey.rawKey} className="font-mono text-xs" />
                <Button
                  size="sm"
                  onClick={() => copyText(generatedKey.rawKey, 'raw-key')}
                >
                  {copiedId === 'raw-key' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  Copy
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/40 p-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Key ID</span>
                  <p className="mt-0.5 font-mono font-semibold">#{generatedKey.keyId}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Status</span>
                  <p className="mt-0.5">
                    <Badge variant="success">{generatedKey.status}</Badge>
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => setGenerateOpen(false)}>Done</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Revoke Confirmation */}
      <AlertDialog open={!!revokeTarget} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke API key?</AlertDialogTitle>
            <AlertDialogDescription>
              Key <code className="font-mono font-semibold">{revokeTarget?.keyPrefix}…</code> for{' '}
              <span className="font-semibold text-foreground">{revokeTarget?.userName}</span> will be immediately
              blocked with HTTP 401 by the API Gateway.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => revokeTarget && revokeMutation.mutate(revokeTarget.keyId)}
              disabled={revokeMutation.isPending}
            >
              {revokeMutation.isPending ? 'Revoking...' : 'Revoke Key'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
