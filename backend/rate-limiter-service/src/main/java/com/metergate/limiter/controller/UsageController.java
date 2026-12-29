package com.metergate.limiter.controller;

import com.metergate.limiter.entity.UsageCounter;
import com.metergate.limiter.repository.UsageCounterRepository;
import com.metergate.limiter.service.BucketManager;
import com.metergate.limiter.service.RateLimiterMetrics;
import com.metergate.limiter.service.UsageTrackerService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/usage")
public class UsageController {

    private final UsageCounterRepository usageCounterRepository;
    private final UsageTrackerService usageTrackerService;
    private final RateLimiterMetrics metrics;
    private final BucketManager bucketManager;

    // Constructor injection
    public UsageController(UsageCounterRepository usageCounterRepository,
                           UsageTrackerService usageTrackerService,
                           RateLimiterMetrics metrics,
                           BucketManager bucketManager) {
        this.usageCounterRepository = usageCounterRepository;
        this.usageTrackerService = usageTrackerService;
        this.metrics = metrics;
        this.bucketManager = bucketManager;
    }

    /**
     * List all usage records, optionally filtered by period (e.g. "2026-10").
     * GET /usage?period=2026-10
     */
    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> getAllUsage(
            @RequestParam(name = "period", required = false) String period) {

        List<UsageCounter> counters = (period != null && !period.isBlank())
                ? usageCounterRepository.findByPeriod(period)
                : usageCounterRepository.findAll();

        List<Map<String, Object>> result = counters.stream()
                .map(c -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", c.getId());
                    item.put("apiKeyId", c.getApiKeyId());
                    item.put("period", c.getPeriod());
                    item.put("usedCount", c.getUsedCount());
                    item.put("overageCount", c.getOverageCount());
                    item.put("totalUsage", c.getUsedCount() + c.getOverageCount());
                    return item;
                })
                .toList();

        return ResponseEntity.ok(result);
    }

    /**
     * List distinct billing periods available in usage_counters.
     * GET /usage/periods
     */
    @GetMapping("/periods")
    public ResponseEntity<List<String>> getPeriods() {
        return ResponseEntity.ok(usageCounterRepository.findDistinctPeriods());
    }

    /**
     * Aggregated usage + live Micrometer request counters for dashboard analytics.
     * GET /usage/summary?period=2026-10
     */
    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> getSummary(
            @RequestParam(name = "period", required = false) String period) {

        String targetPeriod = (period != null && !period.isBlank())
                ? period
                : usageTrackerService.getCurrentPeriod();

        List<UsageCounter> counters = usageCounterRepository.findByPeriod(targetPeriod);
        long totalUsed = counters.stream().mapToLong(UsageCounter::getUsedCount).sum();
        long totalOverage = counters.stream().mapToLong(UsageCounter::getOverageCount).sum();

        long allowedLive = Math.round(metrics.getAllowedCount());
        long rateLimitRejected = Math.round(metrics.getRateLimitRejectedCount());
        long quotaRejected = Math.round(metrics.getQuotaRejectedCount());

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("period", targetPeriod);
        summary.put("activeKeysWithUsage", counters.size());
        summary.put("totalUsed", totalUsed);
        summary.put("totalOverage", totalOverage);
        summary.put("totalMeteredRequests", totalUsed + totalOverage);
        summary.put("allowedRequests", allowedLive);
        summary.put("rateLimitRejected", rateLimitRejected);
        summary.put("quotaRejected", quotaRejected);
        summary.put("totalRejected", rateLimitRejected + quotaRejected);
        summary.put("activeBuckets", bucketManager.getActiveBucketCount());

        return ResponseEntity.ok(summary);
    }

    /**
     * Inspect usage for an API Key in a given billing period.
     * Example: GET /usage/1?period=2026-10
     * If period is omitted, defaults to the current month.
     */
    @GetMapping("/{apiKeyId}")
    public ResponseEntity<Map<String, Object>> getUsage(
            @PathVariable("apiKeyId") Long apiKeyId,
            @RequestParam(name = "period", required = false) String period) {

        // If period query param not provided, use current period (e.g. "2026-10")
        String targetPeriod = (period != null && !period.isBlank())
                ? period
                : usageTrackerService.getCurrentPeriod();

        Optional<UsageCounter> counterOpt = usageCounterRepository.findByApiKeyIdAndPeriod(apiKeyId, targetPeriod);

        long usedCount = counterOpt.map(UsageCounter::getUsedCount).orElse(0L);
        long overageCount = counterOpt.map(UsageCounter::getOverageCount).orElse(0L);

        Map<String, Object> response = Map.of(
                "apiKeyId", apiKeyId,
                "period", targetPeriod,
                "usedCount", usedCount,
                "overageCount", overageCount,
                "totalUsage", (usedCount + overageCount)
        );

        return ResponseEntity.ok(response);
    }
}