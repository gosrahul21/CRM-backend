package com.crm.backend.repository;

import com.crm.backend.entity.Purchase;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PurchaseRepository extends JpaRepository<Purchase, Long> {
    List<Purchase> findByShopIdOrderByPurchaseDateDesc(Long shopId);
}
