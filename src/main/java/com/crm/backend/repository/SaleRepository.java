package com.crm.backend.repository;

import com.crm.backend.entity.Sale;
import com.crm.backend.entity.SaleStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SaleRepository extends JpaRepository<Sale, Long> {
    List<Sale> findByShopIdOrderByCreatedAtDesc(Long shopId);
    Optional<Sale> findByIdAndShopId(Long id, Long shopId);
    Optional<Sale> findByIdempotencyKey(String idempotencyKey);

    @Query("""
            SELECT COUNT(s), COALESCE(SUM(s.grandTotal), 0)
            FROM Sale s
            WHERE s.shop.id = :shopId
              AND s.status = :status
              AND s.confirmedAt >= :startOfDay
              AND s.confirmedAt < :endOfDay
            """)
    List<Object[]> summarizeSalesBetween(
            @Param("shopId") Long shopId,
            @Param("status") SaleStatus status,
            @Param("startOfDay") LocalDateTime startOfDay,
            @Param("endOfDay") LocalDateTime endOfDay
    );
}
