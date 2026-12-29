package com.metergate.customer.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;

public record PlanRequest(
        @NotBlank(message = "Plan name cannot be empty")
        String name,

        @NotNull(message = "Base price is required")
        @DecimalMin(value = "0.00", message = "Base price must be >= 0")
        BigDecimal basePrice,

        @Min(value = 1, message = "Rate limit per minute must be at least 1")
        int rateLimitPerMinute,

        @Min(value = 1, message = "Monthly quota must be at least 1")
        long monthlyQuota,

        @NotBlank(message = "Quota policy is required")
        @Pattern(regexp = "HARD_CAP|SOFT_CAP", message = "Quota policy must be HARD_CAP or SOFT_CAP")
        String quotaPolicy,

        @NotNull(message = "Overage price per thousand is required")
        @DecimalMin(value = "0.0000", message = "Overage price must be >= 0")
        BigDecimal overagePricePerThousand
) {}
