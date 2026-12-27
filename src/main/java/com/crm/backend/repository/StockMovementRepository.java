package com.crm.backend.repository;

import com.crm.backend.entity.StockMovement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {
    List<StockMovement> findByShopIdAndBatchIdOrderByCreatedAtDesc(Long shopId, Long batchId);
}
