package com.crm.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record BatchResponse(
        Long id,
        Long productId,
        String batchNo,
        LocalDate expiryDate,
        BigDecimal costPrice,
        BigDecimal quantityLeft,
        LocalDateTime createdAt
) {}
