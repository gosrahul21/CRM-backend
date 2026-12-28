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
        @DecimalMin(value = "0.0", inclusive = false, message = "Pack quantity must be greater than 0")
        BigDecimal packQuantity,
        String packUnit,
        boolean allowLoose,
        @DecimalMin(value = "0.0", inclusive = true, message = "Loose price must be >= 0")
        BigDecimal loosePrice,
        @NotNull(message = "Selling price is required")
        @DecimalMin(value = "0.0", inclusive = true)
        BigDecimal sellingPrice,
        @NotNull(message = "GST rate is required")
        @DecimalMin(value = "0.0", inclusive = true)
        BigDecimal gstRate,
        BigDecimal lowStockLevel,
        boolean subsidised
) {}
