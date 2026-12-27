package com.crm.backend.service;

import com.crm.backend.entity.SaleStatus;
import com.crm.backend.entity.ShopPermission;
import com.crm.backend.repository.SaleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final SaleRepository saleRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Cacheable(value = "dailySales", key = "#shopId")
    public Map<String, Object> getDailySales(Long shopId, Long userId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.REPORT_VIEW);
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime endOfDay = today.plusDays(1).atStartOfDay();

        List<Object[]> rows = saleRepository.summarizeSalesBetween(shopId, SaleStatus.CONFIRMED, startOfDay, endOfDay);
        long count = 0L;
        BigDecimal total = BigDecimal.ZERO;
        if (!rows.isEmpty()) {
            Object[] row = rows.get(0);
            count = row[0] != null ? ((Number) row[0]).longValue() : 0L;
            total = row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO;
        }

        return Map.of(
                "date", today.toString(),
                "count", count,
                "totalAmount", total
        );
    }
}
