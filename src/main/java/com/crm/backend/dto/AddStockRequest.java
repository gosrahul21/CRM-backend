package com.crm.backend.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;

public record AddStockRequest(
        String batchNo,
        LocalDate expiryDate,
        @NotNull(message = "Quantity is required")
        @Positive(message = "Quantity must be greater than 0")
        BigDecimal quantity,
        @NotNull(message = "Cost price is required")
        @Positive(message = "Cost price must be greater than 0")
        BigDecimal costPrice
) {}
