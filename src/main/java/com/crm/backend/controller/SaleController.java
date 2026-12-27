package com.crm.backend.controller;

import com.crm.backend.dto.SaleRequest;
import com.crm.backend.dto.SaleResponse;
import com.crm.backend.entity.PaymentMode;
import com.crm.backend.service.SaleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/shops/{shopId}/sales")
@RequiredArgsConstructor
public class SaleController {

    private final SaleService saleService;

    @GetMapping
    public ResponseEntity<List<SaleResponse>> listSales(
            Authentication auth,
            @PathVariable Long shopId) {
        return ResponseEntity.ok(saleService.listSales(shopId, Long.parseLong(auth.getName())));
    }

    @PostMapping
    public ResponseEntity<SaleResponse> createDraftSale(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody SaleRequest request) {
        return ResponseEntity.ok(saleService.createDraftSale(shopId, Long.parseLong(auth.getName()), request));
    }

    @PostMapping("/complete")
    public ResponseEntity<SaleResponse> completeSale(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody SaleRequest request) {
        return ResponseEntity.ok(saleService.completeSale(shopId, Long.parseLong(auth.getName()), request));
    }

    @PostMapping("/{saleId}/confirm")
    public ResponseEntity<SaleResponse> confirmSale(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long saleId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestParam(required = false) PaymentMode paymentMode) {
        return ResponseEntity.ok(saleService.confirmSale(shopId, Long.parseLong(auth.getName()), saleId, idempotencyKey, paymentMode));
    }

    @PostMapping("/{saleId}/cancel")
    public ResponseEntity<SaleResponse> cancelSale(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long saleId) {
        return ResponseEntity.ok(saleService.cancelSale(shopId, Long.parseLong(auth.getName()), saleId));
    }
}
