package com.crm.backend.dto;

import java.io.Serializable;
import java.math.BigDecimal;

public record ProductResponse(
        Long id,
        Long shopId,
        Long categoryId,
        String categoryName,
        String name,
        String brand,
        String unit,
        String packSize,
        BigDecimal packQuantity,
        String packUnit,
        boolean allowLoose,
        BigDecimal loosePrice,
        BigDecimal sellingPrice,
        BigDecimal gstRate,
        BigDecimal lowStockLevel,
        BigDecimal totalStock,
        boolean subsidised,
        boolean active
) implements Serializable {}
