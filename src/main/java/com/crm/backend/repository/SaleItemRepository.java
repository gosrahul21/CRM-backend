package com.crm.backend.repository;

import com.crm.backend.entity.SaleItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface SaleItemRepository extends JpaRepository<SaleItem, Long> {
    List<SaleItem> findBySaleId(Long saleId);

    @Query("""
            SELECT si FROM SaleItem si
            JOIN FETCH si.product p
            LEFT JOIN FETCH p.category
            JOIN FETCH si.batch
            WHERE si.sale.id IN :saleIds
            """)
    List<SaleItem> findBySaleIdInWithDetails(@Param("saleIds") Collection<Long> saleIds);
}
