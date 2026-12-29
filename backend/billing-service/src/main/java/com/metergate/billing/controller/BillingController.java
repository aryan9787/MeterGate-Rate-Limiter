package com.metergate.billing.controller;

import com.metergate.billing.entity.Invoice;
import com.metergate.billing.service.BillingService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/billing")
public class BillingController {

    private final BillingService billingService;

    // Constructor injection
    public BillingController(BillingService billingService) {
        this.billingService = billingService;
    }

    /**
     * Trigger invoice generation on-demand.
     * POST /billing/invoices/generate?userId=1&apiKeyId=1&period=2026-10
     */
    @PostMapping("/invoices/generate")
    public ResponseEntity<Invoice> generateInvoice(
            @RequestParam("userId") Long userId,
            @RequestParam("apiKeyId") Long apiKeyId,
            @RequestParam("period") String period) {

        Invoice invoice = billingService.generateInvoice(userId, apiKeyId, period);
        return ResponseEntity.status(HttpStatus.CREATED).body(invoice);
    }

    /**
     * Get a specific invoice by its ID
     * GET /billing/invoices/{id}
     */
    @GetMapping("/invoices/{id}")
    public ResponseEntity<Invoice> getInvoiceById(@PathVariable("id") Long id) {
        Invoice invoice = billingService.getInvoiceById(id);
        return ResponseEntity.ok(invoice);
    }

    /**
     * Get all historical invoices for a specific user
     * GET /billing/users/{userId}/invoices
     */
    @GetMapping("/users/{userId}/invoices")
    public ResponseEntity<List<Invoice>> getInvoicesByUserId(@PathVariable("userId") Long userId) {
        List<Invoice> invoices = billingService.getInvoicesByUserId(userId);
        return ResponseEntity.ok(invoices);
    }

    /**
     * List all invoices with optional period and status filters
     * GET /billing/invoices?period=2026-10&status=PAID
     */
    @GetMapping("/invoices")
    public ResponseEntity<List<Invoice>> getAllInvoices(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "status", required = false) String status) {
        return ResponseEntity.ok(billingService.getAllInvoices(period, status));
    }

    /**
     * Update invoice status (GENERATED or PAID)
     * PATCH /billing/invoices/{id}/status
     */
    @PatchMapping("/invoices/{id}/status")
    public ResponseEntity<Invoice> updateInvoiceStatus(
            @PathVariable("id") Long id,
            @RequestBody Map<String, String> request) {
        return ResponseEntity.ok(billingService.updateInvoiceStatus(id, request.get("status")));
    }

    /**
     * Aggregated billing & revenue summary
     * GET /billing/summary
     */
    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> getBillingSummary() {
        return ResponseEntity.ok(billingService.getBillingSummary());
    }
}