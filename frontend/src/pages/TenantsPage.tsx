import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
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
import type { Tenant } from '@/lib/api/types'
import { formatDate, formatNumber } from '@/lib/utils'

interface TenantFormState {
  name: string
  email: string
  planName: string
}

const initialForm: TenantFormState = { name: '', email: '', planName: 'FREE' }

export default function TenantsPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [planFilter, setPlanFilter] = useState('ALL')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Tenant | null>(null)
  const [form, setForm] = useState<TenantFormState>(initialForm)

  const tenantsQuery = useQuery({ queryKey: ['tenants'], queryFn: customerApi.listTenants })
  const plansQuery = useQuery({ queryKey: ['plans'], queryFn: customerApi.listPlans })

  const createMutation = useMutation({
    mutationFn: customerApi.createTenant,
    onSuccess: (created) => {
      toast.success(`Tenant "${created.name}" created`)
      queryClient.invalidateQueries({ queryKey: ['tenants'] })
      setDialogOpen(false)
      setForm(initialForm)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create tenant')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: TenantFormState }) =>
      customerApi.updateTenant(id, payload),
    onSuccess: async (updated) => {
      toast.success(`Tenant "${updated.name}" updated`)
      queryClient.invalidateQueries({ queryKey: ['tenants'] })
      queryClient.invalidateQueries({ queryKey: ['api-keys'] })
      // Evict in-memory token buckets so plan rate-limit changes apply immediately
      try {
        const keys = await customerApi.listTenantKeys(updated.id)
        await Promise.all(keys.map((k) => limiterApi.evictBucket(k.keyId).catch(() => undefined)))
      } catch {
        // Non-blocking if rate-limiter is offline
      }
      setDialogOpen(false)
      setEditingTenant(null)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update tenant')),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => customerApi.deleteTenant(id),
    onSuccess: () => {
      toast.success('Tenant deleted')
      queryClient.invalidateQueries({ queryKey: ['tenants'] })
      queryClient.invalidateQueries({ queryKey: ['api-keys'] })
      setDeleteTarget(null)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to delete tenant')),
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (tenantsQuery.data ?? []).filter((t) => {
      const matchesPlan = planFilter === 'ALL' || t.plan?.name === planFilter
      const matchesSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        String(t.id).includes(q)
      return matchesPlan && matchesSearch
    })
  }, [tenantsQuery.data, search, planFilter])

  const openCreate = () => {
    setEditingTenant(null)
    setForm({ name: '', email: '', planName: plansQuery.data?.[0]?.name ?? 'FREE' })
    setDialogOpen(true)
  }

  const openEdit = (tenant: Tenant) => {
    setEditingTenant(tenant)
    setForm({
      name: tenant.name,
      email: tenant.email,
      planName: tenant.plan?.name ?? 'FREE',
    })
    setDialogOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.email.trim()) {
      toast.error('Name and email are required')
      return
    }
    if (editingTenant) {
      updateMutation.mutate({ id: editingTenant.id, payload: form })
    } else {
      createMutation.mutate(form)
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants"
        description="Manage customer accounts and their assigned subscription plans"
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Tenant
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={planFilter} onValueChange={setPlanFilter}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Filter plan" />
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
      </div>

      <Card className="overflow-hidden">
        {tenantsQuery.isLoading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : tenantsQuery.isError ? (
          <div className="p-6">
            <ErrorState
              message={extractApiError(tenantsQuery.error)}
              onRetry={() => tenantsQuery.refetch()}
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title={search || planFilter !== 'ALL' ? 'No matching tenants' : 'No tenants yet'}
              description={
                search || planFilter !== 'ALL'
                  ? 'Try adjusting your search query or plan filter.'
                  : 'Create your first customer tenant to issue API keys and track usage.'
              }
              action={
                !search && planFilter === 'ALL' ? (
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Add Tenant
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
                <TableHead>Rate Limit</TableHead>
                <TableHead>Monthly Quota</TableHead>
                <TableHead>Policy</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">#{t.id}</TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium text-foreground">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.email}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.plan?.name === 'ENTERPRISE' ? 'info' : t.plan?.name === 'PRO' ? 'success' : 'secondary'}>
                      {t.plan?.name}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {formatNumber(t.plan?.rateLimitPerMinute)} req/min
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {formatNumber(t.plan?.monthlyQuota)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.plan?.quotaPolicy === 'HARD_CAP' ? 'destructive' : 'warning'}>
                      {t.plan?.quotaPolicy}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(t.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="sr-only">Edit</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(t)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTenant ? 'Edit Tenant' : 'Create Tenant'}</DialogTitle>
            <DialogDescription>
              {editingTenant
                ? 'Update tenant details or change their subscription plan.'
                : 'Register a new API consumer tenant in customer-plan-service.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="tenant-name">Name</Label>
              <Input
                id="tenant-name"
                placeholder="Acme Corp"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tenant-email">Email</Label>
              <Input
                id="tenant-email"
                type="email"
                placeholder="platform@acme.io"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Subscription Plan</Label>
              <Select value={form.planName} onValueChange={(v) => setForm((f) => ({ ...f, planName: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Select plan" />
                </SelectTrigger>
                <SelectContent>
                  {(plansQuery.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.name}>
                      {p.name} — {formatNumber(p.rateLimitPerMinute)}/min · {formatNumber(p.monthlyQuota)}/mo ({p.quotaPolicy})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Saving...' : editingTenant ? 'Save Changes' : 'Create Tenant'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete tenant?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes <span className="font-semibold text-foreground">{deleteTarget?.name}</span> and
              all of their API keys from the database. Existing invoices remain intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete Tenant'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
