package com.crm.backend.repository;

import com.crm.backend.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    List<Payment> findByShopIdAndCustomerIdOrderByCreatedAtDesc(Long shopId, Long customerId);
}
