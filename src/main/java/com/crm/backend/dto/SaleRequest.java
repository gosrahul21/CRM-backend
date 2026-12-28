package com.crm.backend.dto;

import com.crm.backend.entity.PaymentMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.util.List;

public record SaleRequest(
        Long customerId,
        @NotEmpty(message = "At least one item is required")
        @Valid
        List<SaleItemRequest> items,
        @NotNull(message = "Payment mode is required")
        PaymentMode paymentMode,
        String posReference
) {
    public record SaleItemRequest(
            @NotNull Long productId,
            Long batchId,
            @NotNull @Positive BigDecimal quantity,
            Boolean loose
    ) {}
}
