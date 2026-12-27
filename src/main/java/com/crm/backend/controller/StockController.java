package com.crm.backend.controller;

import com.crm.backend.dto.PurchaseRequest;
import com.crm.backend.dto.StockAdjustmentRequest;
import com.crm.backend.service.StockService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/shops/{shopId}")
@RequiredArgsConstructor
public class StockController {

    private final StockService stockService;

    @PostMapping("/purchases")
    public ResponseEntity<Map<String, Long>> recordPurchase(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody PurchaseRequest request) {
        Long purchaseId = stockService.recordPurchase(shopId, Long.parseLong(auth.getName()), request);
        return ResponseEntity.ok(Map.of("purchaseId", purchaseId));
    }

    @PostMapping("/stock-adjustments")
    public ResponseEntity<Void> adjustStock(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody StockAdjustmentRequest request) {
        stockService.adjustStock(shopId, Long.parseLong(auth.getName()), request);
        return ResponseEntity.ok().build();
    }
}
