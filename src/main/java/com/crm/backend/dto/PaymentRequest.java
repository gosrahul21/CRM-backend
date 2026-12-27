package com.crm.backend.dto;

import com.crm.backend.entity.PaymentMode;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public record PaymentRequest(
        Long saleId,
        @NotNull PaymentMode mode,
        @NotNull @Positive BigDecimal amount
) {}
