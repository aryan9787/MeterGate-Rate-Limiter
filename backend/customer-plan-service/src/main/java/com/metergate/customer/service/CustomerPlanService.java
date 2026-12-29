package com.metergate.customer.service;

import com.metergate.customer.dto.ApiKeyResponse;
import com.metergate.customer.dto.ApiKeySummaryResponse;
import com.metergate.customer.dto.CreateUserRequest;
import com.metergate.customer.dto.PlanRequest;
import com.metergate.customer.dto.UpdateUserRequest;
import com.metergate.customer.dto.ValidateKeyResponse;
import com.metergate.customer.entity.ApiKey;
import com.metergate.customer.entity.Plan;
import com.metergate.customer.entity.User;
import com.metergate.customer.repository.ApiKeyRepository;
import com.metergate.customer.repository.PlanRepository;
import com.metergate.customer.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

@Service
public class CustomerPlanService {

    private final UserRepository userRepository;
    private final PlanRepository planRepository;
    private final ApiKeyRepository apiKeyRepository;

    // Cryptographically strong random generator for API keys
    private final SecureRandom secureRandom = new SecureRandom();

    // Constructor injection (Best practice: no @Autowired field injection)
    public CustomerPlanService(UserRepository userRepository,
                               PlanRepository planRepository,
                               ApiKeyRepository apiKeyRepository) {
        this.userRepository = userRepository;
        this.planRepository = planRepository;
        this.apiKeyRepository = apiKeyRepository;
    }

    /**
     * 1. Register a new user with a chosen plan (defaults to FREE).
     */
    @Transactional
    public User createUser(CreateUserRequest request) {
        if (userRepository.existsByEmail(request.email())) {
            throw new IllegalArgumentException("User with email already exists: " + request.email());
        }

        String targetPlanName = (request.planName() != null && !request.planName().isBlank())
                ? request.planName().toUpperCase()
                : "FREE";

        Plan plan = planRepository.findByName(targetPlanName)
                .orElseThrow(() -> new IllegalArgumentException("Plan not found: " + targetPlanName));

        User user = new User(request.name(), request.email(), plan);
        return userRepository.save(user);
    }

    /**
     * 2. Generate a Stripe-style API Key (sk_live_...) for a user.
     * The raw key is returned ONLY ONCE in the response.
     * Only the SHA-256 hash is saved to the database.
     */
    @Transactional
    public ApiKeyResponse generateApiKey(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found with id: " + userId));

        // Generate 24 random bytes (produces ~32 URL-safe chars)
        byte[] randomBytes = new byte[24];
        secureRandom.nextBytes(randomBytes);
        String randomEntropy = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);

        // Final raw key format: sk_live_<random entropy>
        String rawKey = "sk_live_" + randomEntropy;

        // Visible prefix for dashboard identification (first 16 chars, e.g. "sk_live_aB3dEf")
        String keyPrefix = rawKey.substring(0, Math.min(rawKey.length(), 16));

        // Compute SHA-256 hash (64 hex characters)
        String keyHash = hashKey(rawKey);

        // Save entity to DB (raw key is NEVER persisted)
        ApiKey apiKey = new ApiKey(user, keyPrefix, keyHash);
        ApiKey savedKey = apiKeyRepository.save(apiKey);

        return new ApiKeyResponse(
                savedKey.getId(),
                user.getId(),
                rawKey, // Exposed only this one time!
                keyPrefix,
                savedKey.getStatus(),
                savedKey.getCreatedAt()
        );
    }

    /**
     * 3. Validate key when Gateway calls.
     * Gateway passes the raw key. We hash it and do a fast indexed DB lookup.
     */
    @Transactional(readOnly = true)
    public ValidateKeyResponse validateKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return invalidResponse();
        }

        String keyHash = hashKey(rawKey);
        Optional<ApiKey> apiKeyOpt = apiKeyRepository.findByKeyHash(keyHash);

        if (apiKeyOpt.isEmpty()) {
            return invalidResponse();
        }

        ApiKey apiKey = apiKeyOpt.get();

        // If key is revoked, reject it
        if (!"ACTIVE".equalsIgnoreCase(apiKey.getStatus())) {
            return new ValidateKeyResponse(
                    false,
                    apiKey.getId(),
                    apiKey.getUser().getId(),
                    apiKey.getUser().getPlan().getName(),
                    apiKey.getUser().getPlan().getRateLimitPerMinute(),
                    apiKey.getUser().getPlan().getMonthlyQuota(),
                    apiKey.getUser().getPlan().getQuotaPolicy(),
                    apiKey.getUser().getPlan().getOveragePricePerThousand(),
                    "REVOKED"
            );
        }

        // Active key -> Return limits and user info to Gateway
        Plan plan = apiKey.getUser().getPlan();
        return new ValidateKeyResponse(
                true,
                apiKey.getId(),
                apiKey.getUser().getId(),
                plan.getName(),
                plan.getRateLimitPerMinute(),
                plan.getMonthlyQuota(),
                plan.getQuotaPolicy(),
                plan.getOveragePricePerThousand(),
                "ACTIVE"
        );
    }

    /**
     * 4. Revoke an API Key.
     */
    @Transactional
    public void revokeApiKey(Long keyId) {
        ApiKey apiKey = apiKeyRepository.findById(keyId)
                .orElseThrow(() -> new IllegalArgumentException("API Key not found: " + keyId));
        apiKey.setStatus("REVOKED");
        apiKey.setRevokedAt(LocalDateTime.now());
        apiKeyRepository.save(apiKey);
    }

    /**
     * 5. Change a user's plan (e.g. FREE -> PRO).
     */
    @Transactional
    public User changeUserPlan(Long userId, String newPlanName) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + userId));

        Plan newPlan = planRepository.findByName(newPlanName.toUpperCase())
                .orElseThrow(() -> new IllegalArgumentException("Plan not found: " + newPlanName));

        user.setPlan(newPlan);
        return userRepository.save(user);
    }

    /**
     * Helper: Compute SHA-256 hash of a string, formatted as 64-character hex.
     */
    public String hashKey(String rawKey) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = digest.digest(rawKey.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashBytes);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }

    private ValidateKeyResponse invalidResponse() {
        return new ValidateKeyResponse(
                false, null, null, null, 0, 0, null, null, "INVALID"
        );
    }

    /**
     * Fetch user by ID
     */
    @Transactional(readOnly = true)
    public User getUserById(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found with id: " + userId));
    }

    /**
     * List all registered users/tenants.
     */
    @Transactional(readOnly = true)
    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    /**
     * Update tenant profile (and optionally plan).
     */
    @Transactional
    public User updateUser(Long userId, UpdateUserRequest request) {
        User user = getUserById(userId);
        if (!user.getEmail().equalsIgnoreCase(request.email()) && userRepository.existsByEmail(request.email())) {
            throw new IllegalArgumentException("User with email already exists: " + request.email());
        }
        user.setName(request.name());
        user.setEmail(request.email());
        if (request.planName() != null && !request.planName().isBlank()) {
            Plan plan = planRepository.findByName(request.planName().toUpperCase())
                    .orElseThrow(() -> new IllegalArgumentException("Plan not found: " + request.planName()));
            user.setPlan(plan);
        }
        return userRepository.save(user);
    }

    /**
     * Delete a tenant and their API keys.
     */
    @Transactional
    public void deleteUser(Long userId) {
        User user = getUserById(userId);
        List<ApiKey> keys = apiKeyRepository.findByUserId(userId);
        apiKeyRepository.deleteAll(keys);
        userRepository.delete(user);
    }

    /**
     * List all API keys for a user without exposing keyHash.
     */
    @Transactional(readOnly = true)
    public List<ApiKeySummaryResponse> getKeysByUserId(Long userId) {
        getUserById(userId);
        return apiKeyRepository.findByUserId(userId).stream()
                .map(this::toSummary)
                .toList();
    }

    /**
     * List all API keys across all tenants without exposing keyHash.
     */
    @Transactional(readOnly = true)
    public List<ApiKeySummaryResponse> getAllKeys() {
        return apiKeyRepository.findAll().stream()
                .map(this::toSummary)
                .toList();
    }

    private ApiKeySummaryResponse toSummary(ApiKey key) {
        User u = key.getUser();
        return new ApiKeySummaryResponse(
                key.getId(),
                u.getId(),
                u.getName(),
                u.getEmail(),
                u.getPlan().getName(),
                key.getKeyPrefix(),
                key.getStatus(),
                key.getCreatedAt(),
                key.getRevokedAt()
        );
    }

    /**
     * List all subscription plans.
     */
    @Transactional(readOnly = true)
    public List<Plan> getAllPlans() {
        return planRepository.findAll();
    }

    /**
     * Create a new subscription plan.
     */
    @Transactional
    public Plan createPlan(PlanRequest request) {
        String normalizedName = request.name().trim().toUpperCase();
        if (planRepository.findByName(normalizedName).isPresent()) {
            throw new IllegalArgumentException("Plan already exists: " + normalizedName);
        }
        Plan plan = new Plan(
                normalizedName,
                request.basePrice(),
                request.rateLimitPerMinute(),
                request.monthlyQuota(),
                request.quotaPolicy().toUpperCase(),
                request.overagePricePerThousand()
        );
        return planRepository.save(plan);
    }

    /**
     * Update an existing subscription plan's pricing, rate limits, quota, or policy.
     */
    @Transactional
    public Plan updatePlan(Long planId, PlanRequest request) {
        Plan plan = planRepository.findById(planId)
                .orElseThrow(() -> new IllegalArgumentException("Plan not found with id: " + planId));
        String normalizedName = request.name().trim().toUpperCase();
        planRepository.findByName(normalizedName).ifPresent(existing -> {
            if (!existing.getId().equals(planId)) {
                throw new IllegalArgumentException("Another plan already uses name: " + normalizedName);
            }
        });
        plan.setName(normalizedName);
        plan.setBasePrice(request.basePrice());
        plan.setRateLimitPerMinute(request.rateLimitPerMinute());
        plan.setMonthlyQuota(request.monthlyQuota());
        plan.setQuotaPolicy(request.quotaPolicy().toUpperCase());
        plan.setOveragePricePerThousand(request.overagePricePerThousand());
        return planRepository.save(plan);
    }

    /**
     * Delete a plan only if no tenants are currently subscribed to it.
     */
    @Transactional
    public void deletePlan(Long planId) {
        Plan plan = planRepository.findById(planId)
                .orElseThrow(() -> new IllegalArgumentException("Plan not found with id: " + planId));
        if (userRepository.countByPlanId(planId) > 0) {
            throw new IllegalArgumentException("Cannot delete plan '" + plan.getName() + "' while tenants are assigned to it.");
        }
        planRepository.delete(plan);
    }
}