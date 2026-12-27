package com.crm.backend.repository;

import com.crm.backend.entity.Category;
import com.crm.backend.entity.ShopType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CategoryRepository extends JpaRepository<Category, Long> {
    List<Category> findByParentIsNull();
    List<Category> findByParentId(Long parentId);

    @Query("SELECT c FROM Category c WHERE (c.shopType = :shopType AND c.shop IS NULL) OR c.shop.id = :shopId")
    List<Category> findAvailableForShop(@Param("shopType") ShopType shopType, @Param("shopId") Long shopId);
}
