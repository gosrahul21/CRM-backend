package com.crm.backend.repository;

import com.crm.backend.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findByShopIdAndActiveTrue(Long shopId);
    Optional<Product> findByIdAndShopId(Long id, Long shopId);
}
