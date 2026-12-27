package com.crm.backend.repository;

import com.crm.backend.entity.Batch;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface BatchRepository extends JpaRepository<Batch, Long> {
    Optional<Batch> findByShopIdAndProductIdAndBatchNo(Long shopId, Long productId, String batchNo);

    List<Batch> findByShopIdAndProductIdAndQuantityLeftGreaterThanOrderByExpiryDateAsc(
            Long shopId, Long productId, BigDecimal quantity);

    @Query("""
            SELECT b FROM Batch b
            WHERE b.shop.id = :shopId AND b.product.id = :productId
            ORDER BY CASE WHEN b.expiryDate IS NULL THEN 1 ELSE 0 END ASC, b.expiryDate ASC, b.id ASC
            """)
    List<Batch> findAllByShopAndProductFefo(@Param("shopId") Long shopId, @Param("productId") Long productId);

    @Query("""
            SELECT b FROM Batch b
            WHERE b.shop.id = :shopId AND b.product.id = :productId AND b.quantityLeft > 0
            ORDER BY CASE WHEN b.expiryDate IS NULL THEN 1 ELSE 0 END ASC, b.expiryDate ASC, b.id ASC
            """)
    List<Batch> findAvailableByShopAndProductFefo(@Param("shopId") Long shopId, @Param("productId") Long productId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT b FROM Batch b
            WHERE b.shop.id = :shopId AND b.product.id IN :productIds AND b.quantityLeft > 0
            ORDER BY CASE WHEN b.expiryDate IS NULL THEN 1 ELSE 0 END ASC, b.expiryDate ASC, b.id ASC
            """)
    List<Batch> findAvailableByShopAndProductsFefo(@Param("shopId") Long shopId, @Param("productIds") Collection<Long> productIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Batch b WHERE b.id IN :batchIds")
    List<Batch> findByIdInForUpdate(@Param("batchIds") Collection<Long> batchIds);

    @Query("""
            SELECT b.product.id, COALESCE(SUM(b.quantityLeft), 0)
            FROM Batch b
            WHERE b.shop.id = :shopId
            GROUP BY b.product.id
            """)
    List<Object[]> sumQuantityLeftByShopGroupByProduct(@Param("shopId") Long shopId);
}
