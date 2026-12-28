package com.crm.backend.service;

import com.crm.backend.dto.BatchResponse;
import com.crm.backend.dto.ProductRequest;
import com.crm.backend.dto.ProductResponse;
import com.crm.backend.entity.*;
import com.crm.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ProductService {

    private static final Map<String, Set<String>> ALLOWED_PACK_UNITS = Map.of(
            "BAG", Set.of("KG", "G"),
            "PACKET", Set.of("KG", "G"),
            "BOTTLE", Set.of("L", "ML"),
            "PIECE", Set.of()
    );

    private final ProductRepository productRepository;
    private final BatchRepository batchRepository;
    private final ShopRepository shopRepository;
    private final CategoryRepository categoryRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Cacheable(value = "products", key = "#shopId")
    public List<ProductResponse> listProducts(Long shopId, Long userId) {
        // shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.STOCK_VIEW);
        Map<Long, BigDecimal> stockByProduct = new HashMap<>();
        for (Object[] row : batchRepository.sumQuantityLeftByShopGroupByProduct(shopId)) {
            stockByProduct.put((Long) row[0], (BigDecimal) row[1]);
        }
        return productRepository.findByShopIdAndActiveTrue(shopId)
                .stream()
                .map(p -> toResponse(p, stockByProduct.getOrDefault(p.getId(), BigDecimal.ZERO)))
                .toList();
    }

    public List<BatchResponse> listBatches(Long shopId, Long userId, Long productId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.STOCK_VIEW);
        productRepository.findByIdAndShopId(productId, shopId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        return batchRepository.findAllByShopAndProductFefo(shopId, productId)
                .stream()
                .map(b -> new BatchResponse(
                        b.getId(),
                        b.getProduct().getId(),
                        b.getBatchNo(),
                        b.getExpiryDate(),
                        b.getCostPrice(),
                        b.getQuantityLeft(),
                        b.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    @CacheEvict(value = "products", key = "#shopId")
    public ProductResponse createProduct(Long shopId, Long userId, ProductRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.PRODUCT_MANAGE);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));
        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));

        validatePackAndLoose(request);
        String resolvedUnit = request.unit().trim().toUpperCase();
        String resolvedPackUnit = normalizePackUnit(request.packUnit());
        boolean isPiece = "PIECE".equals(resolvedUnit);
        BigDecimal resolvedPackQuantity = isPiece ? null : request.packQuantity();
        if (isPiece) {
            resolvedPackUnit = null;
        }
        String resolvedPackSize = resolvePackSize(request.packSize(), resolvedPackQuantity, resolvedPackUnit);

        Product product = productRepository.save(Product.builder()
                .shop(shop)
                .category(category)
                .name(request.name())
                .brand(request.brand())
                .unit(resolvedUnit)
                .packSize(resolvedPackSize)
                .packQuantity(resolvedPackQuantity)
                .packUnit(resolvedPackUnit)
                .allowLoose(!isPiece && request.allowLoose())
                .loosePrice(!isPiece && request.allowLoose() ? request.loosePrice() : null)
                .sellingPrice(request.sellingPrice())
                .gstRate(request.gstRate())
                .lowStockLevel(request.lowStockLevel() != null ? request.lowStockLevel() : BigDecimal.ZERO)
                .subsidised(request.subsidised())
                .build());

        return toResponse(product, BigDecimal.ZERO);
    }

    @Transactional
    @CacheEvict(value = "products", key = "#shopId")
    public ProductResponse updateProduct(Long shopId, Long userId, Long productId, ProductRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.PRODUCT_MANAGE);
        Product product = productRepository.findByIdAndShopId(productId, shopId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));

        validatePackAndLoose(request);
        String resolvedUnit = request.unit().trim().toUpperCase();
        String resolvedPackUnit = normalizePackUnit(request.packUnit());
        boolean isPiece = "PIECE".equals(resolvedUnit);
        BigDecimal resolvedPackQuantity = isPiece ? null : request.packQuantity();
        if (isPiece) {
            resolvedPackUnit = null;
        }
        String resolvedPackSize = resolvePackSize(request.packSize(), resolvedPackQuantity, resolvedPackUnit);

        product.setCategory(category);
        product.setName(request.name());
        product.setBrand(request.brand());
        product.setUnit(resolvedUnit);
        product.setPackSize(resolvedPackSize);
        product.setPackQuantity(resolvedPackQuantity);
        product.setPackUnit(resolvedPackUnit);
        product.setAllowLoose(!isPiece && request.allowLoose());
        product.setLoosePrice(!isPiece && request.allowLoose() ? request.loosePrice() : null);
        product.setSellingPrice(request.sellingPrice());
        product.setGstRate(request.gstRate());
        if (request.lowStockLevel() != null) {
            product.setLowStockLevel(request.lowStockLevel());
        }
        product.setSubsidised(request.subsidised());

        Product saved = productRepository.save(product);
        BigDecimal totalStock = batchRepository.findAllByShopAndProductFefo(shopId, saved.getId())
                .stream()
                .map(Batch::getQuantityLeft)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return toResponse(saved, totalStock);
    }

    private void validatePackAndLoose(ProductRequest request) {
        String unit = request.unit() != null ? request.unit().trim().toUpperCase() : "";
        String packUnit = normalizePackUnit(request.packUnit());
        BigDecimal packQty = request.packQuantity();

        if (ALLOWED_PACK_UNITS.containsKey(unit)) {
            Set<String> allowed = ALLOWED_PACK_UNITS.get(unit);
            if ("PIECE".equals(unit)) {
                if (request.allowLoose()) {
                    throw new IllegalArgumentException("Loose selling is not supported for unit PIECE");
                }
                return;
            }
            if (packUnit != null && !allowed.contains(packUnit)) {
                throw new IllegalArgumentException(
                        "Invalid packUnit '" + packUnit + "' for unit '" + unit + "'. Allowed: " + allowed
                );
            }
        }

        if (request.allowLoose()) {
            if (packQty == null || packQty.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("packQuantity (> 0) is required when allowLoose is true");
            }
            if (packUnit == null) {
                throw new IllegalArgumentException("packUnit is required when allowLoose is true");
            }
            if (request.loosePrice() == null || request.loosePrice().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("loosePrice (>= 0) is required when allowLoose is true");
            }
        }
    }

    private String normalizePackUnit(String packUnit) {
        if (packUnit == null || packUnit.isBlank()) {
            return null;
        }
        return packUnit.trim().toUpperCase();
    }

    private String resolvePackSize(String packSize, BigDecimal packQuantity, String packUnit) {
        if (packSize != null && !packSize.isBlank()) {
            return packSize.trim();
        }
        if (packQuantity != null && packUnit != null) {
            return packQuantity.stripTrailingZeros().toPlainString() + " " + packUnit;
        }
        return null;
    }

    private ProductResponse toResponse(Product p, BigDecimal totalStock) {
        return new ProductResponse(
                p.getId(),
                p.getShop().getId(),
                p.getCategory().getId(),
                p.getCategory().getName(),
                p.getName(),
                p.getBrand(),
                p.getUnit(),
                p.getPackSize(),
                p.getPackQuantity(),
                p.getPackUnit(),
                p.isAllowLoose(),
                p.getLoosePrice(),
                p.getSellingPrice(),
                p.getGstRate(),
                p.getLowStockLevel(),
                totalStock != null ? totalStock : BigDecimal.ZERO,
                p.isSubsidised(),
                p.isActive()
        );
    }
}
