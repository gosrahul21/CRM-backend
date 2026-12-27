package com.crm.backend.controller;

import com.crm.backend.dto.CustomerRequest;
import com.crm.backend.dto.CustomerResponse;
import com.crm.backend.dto.PaymentRequest;
import com.crm.backend.service.CustomerService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/shops/{shopId}/customers")
@RequiredArgsConstructor
public class CustomerController {

    private final CustomerService customerService;

    @GetMapping
    public ResponseEntity<List<CustomerResponse>> listCustomers(
            Authentication auth,
            @PathVariable Long shopId) {
        return ResponseEntity.ok(customerService.listCustomers(shopId, Long.parseLong(auth.getName())));
    }

    @GetMapping("/by-phone")
    public ResponseEntity<CustomerResponse> findByPhone(
            Authentication auth,
            @PathVariable Long shopId,
            @RequestParam String phone) {
        return ResponseEntity.ok(customerService.findByPhone(shopId, Long.parseLong(auth.getName()), phone));
    }

    @PostMapping
    public ResponseEntity<CustomerResponse> createCustomer(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody CustomerRequest request) {
        return ResponseEntity.ok(customerService.createCustomer(shopId, Long.parseLong(auth.getName()), request));
    }

    @PostMapping("/{customerId}/payments")
    public ResponseEntity<Void> recordPayment(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long customerId,
            @Valid @RequestBody PaymentRequest request) {
        customerService.recordPayment(shopId, Long.parseLong(auth.getName()), customerId, request);
        return ResponseEntity.ok().build();
    }
}
