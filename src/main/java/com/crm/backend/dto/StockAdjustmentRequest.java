package com.crm.backend.dto;

import com.crm.backend.entity.StockMovementType;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record StockAdjustmentRequest(
        @NotNull Long batchId,
        @NotNull StockMovementType type,
        @NotNull BigDecimal quantity,
        String note
) {}
