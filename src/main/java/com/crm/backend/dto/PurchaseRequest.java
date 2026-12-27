package com.crm.backend.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record PurchaseRequest(
        @NotNull(message = "Supplier ID is required")
        Long supplierId,
        @NotBlank(message = "Invoice number is required")
        String invoiceNo,
        @NotNull(message = "Purchase date is required")
        LocalDate purchaseDate,
        @NotEmpty(message = "At least one item is required")
        @Valid
        List<PurchaseItemRequest> items
) {
    public record PurchaseItemRequest(
            @NotNull Long productId,
            String batchNo,
            LocalDate expiryDate,
            @NotNull @Positive BigDecimal quantity,
            @NotNull @Positive BigDecimal costPrice
    ) {}
}
