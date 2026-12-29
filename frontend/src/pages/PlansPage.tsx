import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RefreshCw, Shield, Sliders, Trash2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, ErrorState, PageHeader } from '@/components/shared/primitives'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Skeleton } from '@/components/ui/skeleton'
import { customerApi } from '@/lib/api/customers'
import { limiterApi } from '@/lib/api/services'
import { extractApiError } from '@/lib/api/http'
import type { Plan, PlanPayload, QuotaPolicy } from '@/lib/api/types'
import { formatCurrency, formatNumber } from '@/lib/utils'

const emptyPlan: PlanPayload = {
  name: '',
  basePrice: 0,
  rateLimitPerMinute: 60,
  monthlyQuota: 10000,
  quotaPolicy: 'HARD_CAP',
  overagePricePerThousand: 0,
}

export default function PlansPage() {
  const queryClient = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null)
  const [form, setForm] = useState<PlanPayload>(emptyPlan)

  const plansQuery = useQuery({ queryKey: ['plans'], queryFn: customerApi.listPlans })

  const createMutation = useMutation({
    mutationFn: customerApi.createPlan,
    onSuccess: (p) => {
      toast.success(`Plan "${p.name}" created`)
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      setDialogOpen(false)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create plan')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: PlanPayload }) =>
      customerApi.updatePlan(id, payload),
    onSuccess: async (p) => {
      toast.success(`Plan "${p.name}" updated`)
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      queryClient.invalidateQueries({ queryKey: ['tenants'] })
      await limiterApi.evictAllBuckets().catch(() => undefined)
      setDialogOpen(false)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update plan')),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => customerApi.deletePlan(id),
    onSuccess: () => {
      toast.success('Plan deleted')
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      setDeleteTarget(null)
    },
    onError: (err) => toast.error(extractApiError(err, 'Cannot delete plan')),
  })

  const evictAllMutation = useMutation({
    mutationFn: limiterApi.evictAllBuckets,
    onSuccess: () => toast.success('All in-memory token buckets cleared'),
    onError: (err) => toast.error(extractApiError(err, 'Failed to evict buckets')),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyPlan)
    setDialogOpen(true)
  }

  const openEdit = (plan: Plan) => {
    setEditing(plan)
    setForm({
      name: plan.name,
      basePrice: Number(plan.basePrice),
      rateLimitPerMinute: plan.rateLimitPerMinute,
      monthlyQuota: plan.monthlyQuota,
      quotaPolicy: plan.quotaPolicy,
      overagePricePerThousand: Number(plan.overagePricePerThousand),
    })
    setDialogOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error('Plan name is required')
      return
    }
    if (form.rateLimitPerMinute < 1 || form.monthlyQuota < 1) {
      toast.error('Rate limit and monthly quota must be at least 1')
      return
    }
    const payload: PlanPayload = {
      ...form,
      name: form.name.trim().toUpperCase(),
      basePrice: Number(form.basePrice),
      rateLimitPerMinute: Number(form.rateLimitPerMinute),
      monthlyQuota: Number(form.monthlyQuota),
      overagePricePerThousand: Number(form.overagePricePerThousand),
    }
    if (editing) {
      updateMutation.mutate({ id: editing.id, payload })
    } else {
      createMutation.mutate(payload)
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans & Rate Limits"
        description="Configure token-bucket throughput, monthly quotas, and HARD_CAP vs SOFT_CAP overage policies"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => evictAllMutation.mutate()}
              disabled={evictAllMutation.isPending}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload Buckets
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New Plan
            </Button>
          </>
        }
      />

      {plansQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 w-full rounded-xl" />
          ))}
        </div>
      ) : plansQuery.isError ? (
        <ErrorState message={extractApiError(plansQuery.error)} onRetry={() => plansQuery.refetch()} />
      ) : (plansQuery.data?.length ?? 0) === 0 ? (
        <EmptyState
          icon={Sliders}
          title="No plans configured"
          description="Create a subscription plan to define rate limits and billing rules."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New Plan
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plansQuery.data?.map((plan) => (
            <Card key={plan.id} className="flex flex-col">
              <CardHeader className="pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                    <CardDescription className="mt-1 font-mono text-[11px]">
                      Plan #{plan.id}
                    </CardDescription>
                  </div>
                  <Badge variant={plan.quotaPolicy === 'HARD_CAP' ? 'destructive' : 'warning'}>
                    {plan.quotaPolicy === 'HARD_CAP' ? (
                      <Shield className="h-3 w-3" />
                    ) : (
                      <Zap className="h-3 w-3" />
                    )}
                    {plan.quotaPolicy}
                  </Badge>
                </div>
                <div className="pt-3">
                  <span className="text-3xl font-semibold tracking-tight tabular-nums">
                    {formatCurrency(plan.basePrice)}
                  </span>
                  <span className="ml-1 text-xs text-muted-foreground">/ month</span>
                </div>
              </CardHeader>
              <CardContent className="flex-1 space-y-3 border-t border-border/60 pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Rate limit (Bucket4j)</span>
                  <span className="font-mono font-semibold">
                    {formatNumber(plan.rateLimitPerMinute)} req/min
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Monthly quota</span>
                  <span className="font-mono font-semibold">
                    {formatNumber(plan.monthlyQuota)} requests
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Overage rate</span>
                  <span className="font-mono font-semibold">
                    {plan.quotaPolicy === 'HARD_CAP'
                      ? 'Blocked (HTTP 403)'
                      : `${formatCurrency(plan.overagePricePerThousand, 4)} / 1k`}
                  </span>
                </div>
                <p className="rounded-md bg-muted/50 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  {plan.quotaPolicy === 'HARD_CAP'
                    ? 'Requests exceeding the monthly quota are rejected with 403 Forbidden.'
                    : 'Requests exceeding the monthly quota remain allowed and accrue overage billing.'}
                </p>
              </CardContent>
              <CardFooter className="gap-2 border-t border-border/60 pt-4">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(plan)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Limits
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget(plan)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'Create Subscription Plan'}</DialogTitle>
            <DialogDescription>
              Updates persist to customer-plan-service and clear cached token buckets automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="plan-name">Plan Name</Label>
                <Input
                  id="plan-name"
                  placeholder="GROWTH"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Quota Policy</Label>
                <Select
                  value={form.quotaPolicy}
                  onValueChange={(v) => setForm((f) => ({ ...f, quotaPolicy: v as QuotaPolicy }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HARD_CAP">HARD_CAP (Block at quota)</SelectItem>
                    <SelectItem value="SOFT_CAP">SOFT_CAP (Bill overage)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="base-price">Base Price (USD / mo)</Label>
                <Input
                  id="base-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.basePrice}
                  onChange={(e) => setForm((f) => ({ ...f, basePrice: Number(e.target.value) }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="overage-price">Overage Price / 1k req</Label>
                <Input
                  id="overage-price"
                  type="number"
                  step="0.0001"
                  min="0"
                  value={form.overagePricePerThousand}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, overagePricePerThousand: Number(e.target.value) }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rpm">Rate Limit (req / min)</Label>
                <Input
                  id="rpm"
                  type="number"
                  min="1"
                  value={form.rateLimitPerMinute}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, rateLimitPerMinute: Number(e.target.value) }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quota">Monthly Quota</Label>
                <Input
                  id="quota"
                  type="number"
                  min="1"
                  value={form.monthlyQuota}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, monthlyQuota: Number(e.target.value) }))
                  }
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Saving...' : editing ? 'Save Plan' : 'Create Plan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete plan?</AlertDialogTitle>
            <AlertDialogDescription>
              Deletes <span className="font-semibold text-foreground">{deleteTarget?.name}</span> if no tenants are
              currently assigned to it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              Delete Plan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
