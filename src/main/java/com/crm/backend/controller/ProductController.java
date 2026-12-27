package com.crm.backend.controller;

import com.crm.backend.dto.AddStockRequest;
import com.crm.backend.dto.BatchResponse;
import com.crm.backend.dto.ProductRequest;
import com.crm.backend.dto.ProductResponse;
import com.crm.backend.service.ProductService;
import com.crm.backend.service.StockService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/shops/{shopId}/products")
@RequiredArgsConstructor
public class ProductController {

    private final ProductService productService;
    private final StockService stockService;

    @GetMapping
    public ResponseEntity<List<ProductResponse>> listProducts(
            Authentication auth,
            @PathVariable Long shopId) {
        return ResponseEntity.ok(productService.listProducts(shopId, Long.parseLong(auth.getName())));
    }

    @PostMapping
    public ResponseEntity<ProductResponse> createProduct(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody ProductRequest request) {
        return ResponseEntity.ok(productService.createProduct(shopId, Long.parseLong(auth.getName()), request));
    }

    @PatchMapping("/{productId}")
    public ResponseEntity<ProductResponse> updateProduct(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long productId,
            @Valid @RequestBody ProductRequest request) {
        return ResponseEntity.ok(productService.updateProduct(shopId, Long.parseLong(auth.getName()), productId, request));
    }

    @GetMapping("/{productId}/batches")
    public ResponseEntity<List<BatchResponse>> listBatches(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long productId) {
        return ResponseEntity.ok(productService.listBatches(shopId, Long.parseLong(auth.getName()), productId));
    }

    @PostMapping("/{productId}/batches")
    public ResponseEntity<BatchResponse> addStockBatch(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long productId,
            @Valid @RequestBody AddStockRequest request) {
        return ResponseEntity.ok(stockService.addStockBatch(shopId, Long.parseLong(auth.getName()), productId, request));
    }
}
