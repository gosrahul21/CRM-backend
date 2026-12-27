package com.crm.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record ProductRequest(
        @NotNull(message = "Category ID is required")
        Long categoryId,
        @NotBlank(message = "Product name is required")
        String name,
        String brand,
        @NotBlank(message = "Unit is required")
        String unit,
        String packSize,
        @NotNull(message = "Selling price is required")
        @DecimalMin(value = "0.0", inclusive = true)
        BigDecimal sellingPrice,
        @NotNull(message = "GST rate is required")
        @DecimalMin(value = "0.0", inclusive = true)
        BigDecimal gstRate,
        BigDecimal lowStockLevel,
        boolean subsidised
) {}
