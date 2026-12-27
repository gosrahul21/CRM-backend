package com.crm.backend.service;

import com.crm.backend.dto.AddStockRequest;
import com.crm.backend.dto.BatchResponse;
import com.crm.backend.dto.PurchaseRequest;
import com.crm.backend.dto.StockAdjustmentRequest;
import com.crm.backend.entity.*;
import com.crm.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class StockService {

    private final ShopRepository shopRepository;
    private final ShopMemberRepository shopMemberRepository;
    private final SupplierRepository supplierRepository;
    private final ProductRepository productRepository;
    private final BatchRepository batchRepository;
    private final PurchaseRepository purchaseRepository;
    private final PurchaseItemRepository purchaseItemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final UserRepository userRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Transactional
    @CacheEvict(value = "products", key = "#shopId")
    public Long recordPurchase(Long shopId, Long userId, PurchaseRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.PURCHASE_RECORD);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));
        Supplier supplier = supplierRepository.findById(request.supplierId())
                .orElseThrow(() -> new IllegalArgumentException("Supplier not found"));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        BigDecimal totalAmount = request.items().stream()
                .map(i -> i.costPrice().multiply(i.quantity()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        Purchase purchase = purchaseRepository.save(Purchase.builder()
                .shop(shop)
                .supplier(supplier)
                .invoiceNo(request.invoiceNo())
                .purchaseDate(request.purchaseDate())
                .totalAmount(totalAmount)
                .createdBy(user)
                .build());

        for (PurchaseRequest.PurchaseItemRequest item : request.items()) {
            Product product = productRepository.findByIdAndShopId(item.productId(), shopId)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found"));

            String batchNo = resolveBatchNo(item.batchNo());

            Batch batch = batchRepository.findByShopIdAndProductIdAndBatchNo(shopId, product.getId(), batchNo)
                    .map(existing -> {
                        existing.setQuantityLeft(existing.getQuantityLeft().add(item.quantity()));
                        existing.setCostPrice(item.costPrice());
                        return batchRepository.save(existing);
                    })
                    .orElseGet(() -> batchRepository.save(Batch.builder()
                            .shop(shop)
                            .product(product)
                            .batchNo(batchNo)
                            .expiryDate(item.expiryDate())
                            .costPrice(item.costPrice())
                            .quantityLeft(item.quantity())
                            .build()));

            purchaseItemRepository.save(PurchaseItem.builder()
                    .purchase(purchase)
                    .product(product)
                    .batch(batch)
                    .quantity(item.quantity())
                    .costPrice(item.costPrice())
                    .build());

            stockMovementRepository.save(StockMovement.builder()
                    .shop(shop)
                    .batch(batch)
                    .type(StockMovementType.PURCHASE)
                    .quantity(item.quantity())
                    .referenceType("PURCHASE")
                    .referenceId(purchase.getId())
                    .createdBy(user)
                    .build());
        }

        return purchase.getId();
    }

    @Transactional
    @CacheEvict(value = "products", key = "#shopId")
    public BatchResponse addStockBatch(Long shopId, Long userId, Long productId, AddStockRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.PURCHASE_RECORD);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));
        Product product = productRepository.findByIdAndShopId(productId, shopId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        String batchNo = resolveBatchNo(request.batchNo());

        Batch batch = batchRepository.findByShopIdAndProductIdAndBatchNo(shopId, product.getId(), batchNo)
                .map(existing -> {
                    existing.setQuantityLeft(existing.getQuantityLeft().add(request.quantity()));
                    existing.setCostPrice(request.costPrice());
                    if (request.expiryDate() != null) {
                        existing.setExpiryDate(request.expiryDate());
                    }
                    return batchRepository.save(existing);
                })
                .orElseGet(() -> batchRepository.save(Batch.builder()
                        .shop(shop)
                        .product(product)
                        .batchNo(batchNo)
                        .expiryDate(request.expiryDate())
                        .costPrice(request.costPrice())
                        .quantityLeft(request.quantity())
                        .build()));

        stockMovementRepository.save(StockMovement.builder()
                .shop(shop)
                .batch(batch)
                .type(StockMovementType.PURCHASE)
                .quantity(request.quantity())
                .referenceType("QUICK_ADD")
                .note("Added directly from inventory")
                .createdBy(user)
                .build());

        return new BatchResponse(
                batch.getId(),
                batch.getProduct().getId(),
                batch.getBatchNo(),
                batch.getExpiryDate(),
                batch.getCostPrice(),
                batch.getQuantityLeft(),
                batch.getCreatedAt()
        );
    }

    private String resolveBatchNo(String rawBatchNo) {
        if (rawBatchNo != null && !rawBatchNo.isBlank()) {
            return rawBatchNo.trim();
        }
        String datePart = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
        String suffix = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        return "B-" + datePart + "-" + suffix;
    }

    @Transactional
    @CacheEvict(value = "products", key = "#shopId")
    public void adjustStock(Long shopId, Long userId, StockAdjustmentRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.STOCK_ADJUST);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));
        Batch batch = batchRepository.findById(request.batchId())
                .orElseThrow(() -> new IllegalArgumentException("Batch not found"));
        if (!batch.getShop().getId().equals(shopId)) {
            throw new IllegalArgumentException("Batch does not belong to this shop");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        BigDecimal newQty = batch.getQuantityLeft().add(request.quantity());
        if (newQty.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Stock cannot be negative");
        }
        batch.setQuantityLeft(newQty);
        batchRepository.save(batch);

        stockMovementRepository.save(StockMovement.builder()
                .shop(shop)
                .batch(batch)
                .type(request.type())
                .quantity(request.quantity())
                .referenceType("MANUAL")
                .note(request.note())
                .createdBy(user)
                .build());
    }

    private void verifyAccess(Long shopId, Long userId) {
        shopMemberRepository.findByShopIdAndUserIdAndStatus(shopId, userId, ShopMemberStatus.ACTIVE)
                .orElseThrow(() -> new IllegalArgumentException("Access denied to shop"));
    }
}
