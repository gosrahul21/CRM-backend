package com.crm.backend.controller;

import com.crm.backend.entity.Category;
import com.crm.backend.entity.Shop;
import com.crm.backend.entity.ShopPermission;
import com.crm.backend.repository.CategoryRepository;
import com.crm.backend.repository.ShopRepository;
import com.crm.backend.service.ShopAuthorizationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.Serializable;
import java.util.List;

@RestController
@RequestMapping("/api/v1/shops/{shopId}/categories")
@RequiredArgsConstructor
public class CategoryController {

    private final CategoryRepository categoryRepository;
    private final ShopRepository shopRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @GetMapping
    @Cacheable(value = "categories", key = "#shopId")
    public List<CategoryResponse> listCategories(
            Authentication auth,
            @PathVariable Long shopId) {
        shopAuthorizationService.requirePermission(shopId, Long.parseLong(auth.getName()), ShopPermission.STOCK_VIEW);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));

        return categoryRepository.findAvailableForShop(shop.getShopType(), shopId)
                .stream()
                .map(c -> new CategoryResponse(c.getId(), c.getName(), c.getParent() != null ? c.getParent().getId() : null))
                .toList();
    }

    @PostMapping
    @CacheEvict(value = "categories", key = "#shopId")
    public ResponseEntity<CategoryResponse> createCategory(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody CreateCategoryRequest request) {
        shopAuthorizationService.requirePermission(shopId, Long.parseLong(auth.getName()), ShopPermission.PRODUCT_MANAGE);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));
        Category parent = request.parentId() != null
                ? categoryRepository.findById(request.parentId()).orElseThrow(() -> new IllegalArgumentException("Parent category not found"))
                : null;

        Category saved = categoryRepository.save(Category.builder()
                .name(request.name())
                .parent(parent)
                .shop(shop)
                .build());
        return ResponseEntity.ok(new CategoryResponse(saved.getId(), saved.getName(), saved.getParent() != null ? saved.getParent().getId() : null));
    }

    public record CreateCategoryRequest(@NotBlank String name, Long parentId) {}
    public record CategoryResponse(Long id, String name, Long parentId) implements Serializable {}
}
