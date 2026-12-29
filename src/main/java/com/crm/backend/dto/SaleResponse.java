package com.crm.backend.dto;

import com.crm.backend.entity.SaleStatus;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record SaleResponse(
        Long id,
        Long shopId,
        Long customerId,
        String billNo,
        SaleStatus status,
        BigDecimal subtotal,
        BigDecimal gstTotal,
        BigDecimal grandTotal,
        String posReference,
        LocalDateTime confirmedAt,
        List<SaleItemResponse> items
) implements Serializable {
    public record SaleItemResponse(
            Long id,
            Long productId,
            String productName,
            String categoryName,
            Long batchId,
            String batchNo,
            BigDecimal quantity,
            boolean loose,
            BigDecimal unitPrice,
            BigDecimal gstRate,
            BigDecimal gstAmount,
            BigDecimal lineTotal
    ) implements Serializable {}
}
