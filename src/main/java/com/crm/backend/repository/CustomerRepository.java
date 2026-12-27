package com.crm.backend.repository;

import com.crm.backend.entity.Customer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CustomerRepository extends JpaRepository<Customer, Long> {
    List<Customer> findByShopId(Long shopId);
    Optional<Customer> findByIdAndShopId(Long id, Long shopId);
    Optional<Customer> findByShopIdAndPhone(Long shopId, String phone);
}
