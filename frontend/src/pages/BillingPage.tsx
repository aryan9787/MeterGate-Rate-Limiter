import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  CreditCard,
  DollarSign,
  Eye,
  FileText,
  Plus,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatCard,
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
import { billingApi } from '@/lib/api/services'
import { extractApiError } from '@/lib/api/http'
import type { Invoice, InvoiceStatus } from '@/lib/api/types'
import { formatCurrency, formatDate, formatNumber, getCurrentPeriod } from '@/lib/utils'

export default function BillingPage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [periodFilter, setPeriodFilter] = useState('')
  const [generateOpen, setGenerateOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)

  const [genTenantId, setGenTenantId] = useState('')
  const [genKeyId, setGenKeyId] = useState('')
  const [genPeriod, setGenPeriod] = useState(getCurrentPeriod())

  const summaryQuery = useQuery({
    queryKey: ['billing-summary'],
    queryFn: billingApi.getSummary,
  })
  const invoicesQuery = useQuery({
    queryKey: ['invoices', periodFilter || 'ALL', statusFilter],
    queryFn: () =>
      billingApi.listInvoices({
        period: periodFilter.trim() || undefined,
        status: statusFilter,
      }),
  })
  const tenantsQuery = useQuery({ queryKey: ['tenants'], queryFn: customerApi.listTenants })
  const keysQuery = useQuery({ queryKey: ['api-keys'], queryFn: customerApi.listAllKeys })

  const tenantsById = useMemo(
    () => new Map((tenantsQuery.data ?? []).map((t) => [t.id, t])),
    [tenantsQuery.data]
  )

  const keysForTenant = useMemo(
    () => (keysQuery.data ?? []).filter((k) => String(k.userId) === genTenantId),
    [keysQuery.data, genTenantId]
  )

  const generateMutation = useMutation({
    mutationFn: () => billingApi.generateInvoice(Number(genTenantId), Number(genKeyId), genPeriod.trim()),
    onSuccess: (invoice) => {
      toast.success(`Invoice #${invoice.id} ready (${formatCurrency(invoice.totalAmount)})`)
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      queryClient.invalidateQueries({ queryKey: ['billing-summary'] })
      setGenerateOpen(false)
      setSelectedInvoice(invoice)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to generate invoice')),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: InvoiceStatus }) =>
      billingApi.updateStatus(id, status),
    onSuccess: (updated) => {
      toast.success(`Invoice #${updated.id} marked ${updated.status}`)
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
      queryClient.invalidateQueries({ queryKey: ['billing-summary'] })
      setSelectedInvoice((prev) => (prev?.id === updated.id ? updated : prev))
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update invoice status')),
  })

  const openGenerate = () => {
    const firstTenant = tenantsQuery.data?.[0]
    const tid = firstTenant ? String(firstTenant.id) : ''
    setGenTenantId(tid)
    const firstKey = (keysQuery.data ?? []).find((k) => String(k.userId) === tid)
    setGenKeyId(firstKey ? String(firstKey.keyId) : '')
    setGenPeriod(getCurrentPeriod())
    setGenerateOpen(true)
  }

  const handleTenantChange = (tid: string) => {
    setGenTenantId(tid)
    const firstKey = (keysQuery.data ?? []).find((k) => String(k.userId) === tid)
    setGenKeyId(firstKey ? String(firstKey.keyId) : '')
  }

  const handleGenerateSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!genTenantId || !genKeyId || !/^\d{4}-\d{2}$/.test(genPeriod.trim())) {
      toast.error('Select a tenant, API key, and valid period (YYYY-MM)')
      return
    }
    generateMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing & Invoices"
        description="Idempotent monthly invoice generation with itemized base plan and overage line items"
        actions={
          <Button size="sm" onClick={openGenerate}>
            <Plus className="h-4 w-4" />
            Generate Invoice
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Revenue"
          value={formatCurrency(summaryQuery.data?.totalRevenue)}
          subtext={`${summaryQuery.data?.invoiceCount ?? 0} total invoices`}
          icon={DollarSign}
          tone="info"
          loading={summaryQuery.isLoading}
        />
        <StatCard
          label="Collected (PAID)"
          value={formatCurrency(summaryQuery.data?.paidRevenue)}
          subtext="Settled invoices"
          icon={CheckCircle2}
          tone="success"
          loading={summaryQuery.isLoading}
        />
        <StatCard
          label="Pending (GENERATED)"
          value={formatCurrency(summaryQuery.data?.pendingRevenue)}
          subtext="Awaiting settlement"
          icon={CreditCard}
          tone="warning"
          loading={summaryQuery.isLoading}
        />
        <StatCard
          label="Overage Revenue"
          value={formatCurrency(summaryQuery.data?.totalOverageRevenue)}
          subtext="Excess SOFT_CAP usage billed"
          icon={TrendingUp}
          tone="default"
          loading={summaryQuery.isLoading}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          placeholder="Filter by period (e.g. 2026-12)"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          className="font-mono text-xs sm:w-56"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="GENERATED">GENERATED</SelectItem>
            <SelectItem value="PAID">PAID</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {invoicesQuery.isLoading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : invoicesQuery.isError ? (
          <div className="p-6">
            <ErrorState message={extractApiError(invoicesQuery.error)} onRetry={() => invoicesQuery.refetch()} />
          </div>
        ) : (invoicesQuery.data?.length ?? 0) === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title="No invoices found"
              description="Generate a monthly invoice to calculate base subscription fees and overage charges."
              action={
                <Button size="sm" onClick={openGenerate}>
                  <Plus className="h-4 w-4" />
                  Generate Invoice
                </Button>
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Line Items</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoicesQuery.data?.map((inv) => {
                const tenant = tenantsById.get(inv.userId)
                const hasOverage = inv.lineItems?.some((li) =>
                  li.description.toLowerCase().includes('overage')
                )
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs font-medium">#{inv.id}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{tenant?.name ?? `Tenant #${inv.userId}`}</p>
                        {tenant?.email && (
                          <p className="text-xs text-muted-foreground">{tenant.email}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{inv.period}</TableCell>
                    <TableCell className="text-xs">
                      <span>{inv.lineItems?.length ?? 0} items</span>
                      {hasOverage && (
                        <Badge variant="warning" className="ml-2">
                          Overage
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {formatCurrency(inv.totalAmount)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={inv.status === 'PAID' ? 'success' : 'warning'}>
                        {inv.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(inv.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => setSelectedInvoice(inv)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </Button>
                        {inv.status === 'GENERATED' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id: inv.id, status: 'PAID' })}
                          >
                            Mark Paid
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs text-muted-foreground"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id: inv.id, status: 'GENERATED' })}
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Generate Invoice Dialog */}
      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Monthly Invoice</DialogTitle>
            <DialogDescription>
              Calls billing-service (OpenFeign → customer-plan-service + rate-limiter-service). Idempotent per tenant &amp; period.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGenerateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Tenant</Label>
              <Select value={genTenantId} onValueChange={handleTenantChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select tenant" />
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
            <div className="space-y-2">
              <Label>Metered API Key</Label>
              <Select value={genKeyId} onValueChange={setGenKeyId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select API key" />
                </SelectTrigger>
                <SelectContent>
                  {keysForTenant.map((k) => (
                    <SelectItem key={k.keyId} value={String(k.keyId)}>
                      #{k.keyId} · {k.keyPrefix}… ({k.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {genTenantId && keysForTenant.length === 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  This tenant has no API keys yet. Issue a key first.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="billing-period">Billing Period (YYYY-MM)</Label>
              <Input
                id="billing-period"
                placeholder="2026-12"
                className="font-mono"
                value={genPeriod}
                onChange={(e) => setGenPeriod(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGenerateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={generateMutation.isPending || !genTenantId || !genKeyId}
              >
                {generateMutation.isPending ? 'Generating...' : 'Generate Invoice'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Detail Dialog */}
      <Dialog open={!!selectedInvoice} onOpenChange={(o) => !o && setSelectedInvoice(null)}>
        <DialogContent className="max-w-xl">
          {selectedInvoice && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <DialogTitle className="font-mono">Invoice #{selectedInvoice.id}</DialogTitle>
                  <Badge variant={selectedInvoice.status === 'PAID' ? 'success' : 'warning'}>
                    {selectedInvoice.status}
                  </Badge>
                </div>
                <DialogDescription>
                  {tenantsById.get(selectedInvoice.userId)?.name ?? `Tenant #${selectedInvoice.userId}`} · Period{' '}
                  {selectedInvoice.period} · Issued {formatDate(selectedInvoice.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Unit</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(selectedInvoice.lineItems ?? []).map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="text-xs font-medium">{item.description}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {formatNumber(item.quantity)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground">
                          {formatCurrency(item.unitPrice, 4)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">
                          {formatCurrency(item.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3">
                <span className="text-xs font-medium text-muted-foreground">Total Due (USD)</span>
                <span className="font-mono text-lg font-semibold">
                  {formatCurrency(selectedInvoice.totalAmount)}
                </span>
              </div>

              <DialogFooter>
                {selectedInvoice.status === 'GENERATED' && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      statusMutation.mutate({ id: selectedInvoice.id, status: 'PAID' })
                    }
                    disabled={statusMutation.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Mark as Paid
                  </Button>
                )}
                <Button onClick={() => setSelectedInvoice(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
