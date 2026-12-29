package com.metergate.customer.controller;

import com.metergate.customer.dto.PlanRequest;
import com.metergate.customer.entity.Plan;
import com.metergate.customer.service.CustomerPlanService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/plans")
public class PlanController {

    private final CustomerPlanService customerPlanService;

    public PlanController(CustomerPlanService customerPlanService) {
        this.customerPlanService = customerPlanService;
    }

    @GetMapping
    public ResponseEntity<List<Plan>> getAllPlans() {
        return ResponseEntity.ok(customerPlanService.getAllPlans());
    }

    @PostMapping
    public ResponseEntity<Plan> createPlan(@Valid @RequestBody PlanRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(customerPlanService.createPlan(request));
    }

    @PutMapping("/{planId}")
    public ResponseEntity<Plan> updatePlan(@PathVariable("planId") Long planId,
                                           @Valid @RequestBody PlanRequest request) {
        return ResponseEntity.ok(customerPlanService.updatePlan(planId, request));
    }

    @DeleteMapping("/{planId}")
    public ResponseEntity<Map<String, String>> deletePlan(@PathVariable("planId") Long planId) {
        customerPlanService.deletePlan(planId);
        return ResponseEntity.ok(Map.of("message", "Plan deleted successfully"));
    }
}
