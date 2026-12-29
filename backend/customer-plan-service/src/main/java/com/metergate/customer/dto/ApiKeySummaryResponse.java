package com.metergate.customer.dto;

import java.time.LocalDateTime;

/**
 * Safe API key view for dashboard responses — NEVER exposes keyHash or rawKey.
 */
public record ApiKeySummaryResponse(
        Long keyId,
        Long userId,
        String userName,
        String userEmail,
        String planName,
        String keyPrefix,
        String status,
        LocalDateTime createdAt,
        LocalDateTime revokedAt
) {}
