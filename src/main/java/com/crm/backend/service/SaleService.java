package com.crm.backend.service;

import com.crm.backend.dto.SaleRequest;
import com.crm.backend.dto.SaleResponse;
import com.crm.backend.entity.*;
import com.crm.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SaleService {

    private final SaleRepository saleRepository;
    private final SaleItemRepository saleItemRepository;
    private final ShopRepository shopRepository;
    private final ShopMemberRepository shopMemberRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final BatchRepository batchRepository;
    private final PaymentRepository paymentRepository;
    private final StockMovementRepository stockMovementRepository;
    private final UserRepository userRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Cacheable(value = "sales", key = "#shopId")
    public List<SaleResponse> listSales(Long shopId, Long userId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.ORDER_VIEW);
        List<Sale> sales = saleRepository.findByShopIdOrderByCreatedAtDesc(shopId);
        if (sales.isEmpty()) {
            return List.of();
        }
        List<Long> saleIds = sales.stream().map(Sale::getId).toList();
        Map<Long, List<SaleItem>> itemsBySale = saleItemRepository.findBySaleIdInWithDetails(saleIds)
                .stream()
                .collect(Collectors.groupingBy(i -> i.getSale().getId()));
        return sales.stream()
                .map(s -> toResponse(s, itemsBySale.getOrDefault(s.getId(), Collections.emptyList())))
                .toList();
    }

    @Transactional
    @CacheEvict(value = {"products", "dailySales", "sales"}, key = "#shopId")
    public SaleResponse completeSale(Long shopId, Long userId, SaleRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.SALE_CREATE);
        Shop shop = shopRepository.getReferenceById(shopId);
        User user = userRepository.getReferenceById(userId);
        
        Customer customer = null;
        if (request.customerId() != null) {
            customer = customerRepository.findByIdAndShopId(request.customerId(), shopId)
                    .orElseThrow(() -> new IllegalArgumentException("Customer not found"));
        }

        Sale sale = saleRepository.save(Sale.builder()
                .shop(shop)
                .customer(customer)
                .status(SaleStatus.CONFIRMED)
                .posReference(request.posReference())
                .createdBy(user)
                .confirmedAt(LocalDateTime.now())
                .build());

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal gstTotal = BigDecimal.ZERO;
        List<SaleItem> items = new ArrayList<>();
        List<StockMovement> movements = new ArrayList<>();

        List<Long> productIds = request.items().stream()
                .map(SaleRequest.SaleItemRequest::productId)
                .distinct()
                .toList();
        Map<Long, Product> productMap = productRepository.findAllById(productIds).stream()
                .filter(p -> p.getShop().getId().equals(shopId))
                .collect(Collectors.toMap(Product::getId, p -> p));
        Map<Long, List<Batch>> batchesByProduct = batchRepository.findAvailableByShopAndProductsFefo(shopId, productIds)
                .stream()
                .collect(Collectors.groupingBy(b -> b.getProduct().getId()));
        List<Long> explicitBatchIds = request.items().stream()
                .map(SaleRequest.SaleItemRequest::batchId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, Batch> selectedBatches = explicitBatchIds.isEmpty()
                ? Collections.emptyMap()
                : batchRepository.findByIdInForUpdate(explicitBatchIds).stream()
                        .collect(Collectors.toMap(Batch::getId, Function.identity()));

        for (SaleRequest.SaleItemRequest itemReq : request.items()) {
            Product product = productMap.get(itemReq.productId());
            if (product == null) {
                throw new IllegalArgumentException("Product not found");
            }

            boolean isLoose = Boolean.TRUE.equals(itemReq.loose());
            BigDecimal unitPrice = resolveUnitPrice(product, isLoose);
            BigDecimal stockQty = resolveStockQuantity(product, itemReq.quantity(), isLoose);

            Batch batch;
            if (itemReq.batchId() != null) {
                batch = selectedBatches.get(itemReq.batchId());
                if (batch == null) {
                    throw new IllegalArgumentException("Batch not found");
                }
                if (!batch.getShop().getId().equals(shopId) || !batch.getProduct().getId().equals(product.getId())) {
                    throw new IllegalArgumentException("Selected batch does not belong to this product");
                }
            } else {
                List<Batch> available = batchesByProduct.getOrDefault(product.getId(), Collections.emptyList());
                batch = available.stream()
                        .filter(b -> b.getQuantityLeft().compareTo(stockQty) >= 0)
                        .findFirst()
                        .orElseThrow(() -> {
                            BigDecimal totalAvail = available.stream()
                                    .map(Batch::getQuantityLeft)
                                    .reduce(BigDecimal.ZERO, BigDecimal::add);
                            return new IllegalArgumentException(
                                    "Insufficient stock for " + product.getName() + " (available: " + totalAvail.stripTrailingZeros().toPlainString() + ")");
                        });
            }

            BigDecimal newQty = batch.getQuantityLeft().subtract(stockQty);
            if (newQty.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Insufficient stock for batch: " + batch.getBatchNo());
            }
            batch.setQuantityLeft(newQty);

            BigDecimal lineSub = unitPrice.multiply(itemReq.quantity());
            BigDecimal gstAmt = lineSub.multiply(product.getGstRate())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = lineSub.add(gstAmt);

            subtotal = subtotal.add(lineSub);
            gstTotal = gstTotal.add(gstAmt);

            items.add(SaleItem.builder()
                    .sale(sale)
                    .product(product)
                    .batch(batch)
                    .quantity(itemReq.quantity())
                    .loose(isLoose)
                    .stockQuantity(stockQty)
                    .unitPrice(unitPrice)
                    .gstRate(product.getGstRate())
                    .gstAmount(gstAmt)
                    .lineTotal(lineTotal)
                    .build());

            movements.add(StockMovement.builder()
                    .shop(shop)
                    .batch(batch)
                    .type(StockMovementType.SALE)
                    .quantity(stockQty.negate())
                    .referenceType("SALE")
                    .referenceId(sale.getId())
                    .createdBy(user)
                    .build());
        }

        sale.setSubtotal(subtotal);
        sale.setGstTotal(gstTotal);
        sale.setGrandTotal(subtotal.add(gstTotal));
        sale.setBillNo("INV-" + sale.getId());

        List<SaleItem> savedItems = saleItemRepository.saveAll(items);
        stockMovementRepository.saveAll(movements);
        paymentRepository.save(Payment.builder()
                .shop(shop)
                .sale(sale)
                .customer(customer)
                .mode(request.paymentMode() != null ? request.paymentMode() : PaymentMode.CASH)
                .amount(sale.getGrandTotal())
                .createdBy(user)
                .build());

        return toResponse(sale, savedItems);
    }

    @Transactional
    @CacheEvict(value = "sales", key = "#shopId")
    public SaleResponse createDraftSale(Long shopId, Long userId, SaleRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.SALE_CREATE);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        Customer customer = null;
        if (request.customerId() != null) {
            customer = customerRepository.findByIdAndShopId(request.customerId(), shopId)
                    .orElseThrow(() -> new IllegalArgumentException("Customer not found"));
        }

        Sale sale = saleRepository.save(Sale.builder()
                .shop(shop)
                .customer(customer)
                .status(SaleStatus.DRAFT)
                .posReference(request.posReference())
                .createdBy(user)
                .build());

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal gstTotal = BigDecimal.ZERO;
        List<SaleItem> items = new ArrayList<>();

        List<Long> productIds = request.items().stream()
                .map(SaleRequest.SaleItemRequest::productId)
                .distinct()
                .toList();
        Map<Long, Product> productMap = productRepository.findAllById(productIds).stream()
                .filter(p -> p.getShop().getId().equals(shopId))
                .collect(Collectors.toMap(Product::getId, p -> p));
        Map<Long, List<Batch>> batchesByProduct = batchRepository.findAvailableByShopAndProductsFefo(shopId, productIds)
                .stream()
                .collect(Collectors.groupingBy(b -> b.getProduct().getId()));
        List<Long> explicitBatchIds = request.items().stream()
                .map(SaleRequest.SaleItemRequest::batchId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, Batch> selectedBatches = explicitBatchIds.isEmpty()
                ? Collections.emptyMap()
                : batchRepository.findByIdInForUpdate(explicitBatchIds).stream()
                        .collect(Collectors.toMap(Batch::getId, Function.identity()));

        for (SaleRequest.SaleItemRequest itemReq : request.items()) {
            Product product = productMap.get(itemReq.productId());
            if (product == null) {
                throw new IllegalArgumentException("Product not found");
            }

            boolean isLoose = Boolean.TRUE.equals(itemReq.loose());
            BigDecimal unitPrice = resolveUnitPrice(product, isLoose);
            BigDecimal stockQty = resolveStockQuantity(product, itemReq.quantity(), isLoose);

            Batch batch;
            if (itemReq.batchId() != null) {
                batch = selectedBatches.get(itemReq.batchId());
                if (batch == null) {
                    throw new IllegalArgumentException("Batch not found");
                }
                if (!batch.getShop().getId().equals(shopId) || !batch.getProduct().getId().equals(product.getId())) {
                    throw new IllegalArgumentException("Selected batch does not belong to this product");
                }
            } else {
                List<Batch> available = batchesByProduct.getOrDefault(product.getId(), Collections.emptyList());
                batch = available.stream()
                        .filter(b -> b.getQuantityLeft().compareTo(stockQty) >= 0)
                        .findFirst()
                        .orElseThrow(() -> {
                            BigDecimal totalAvail = available.stream()
                                    .map(Batch::getQuantityLeft)
                                    .reduce(BigDecimal.ZERO, BigDecimal::add);
                            return new IllegalArgumentException(
                                    "Insufficient stock for " + product.getName() + " (available: " + totalAvail.stripTrailingZeros().toPlainString() + ")");
                        });
            }

            BigDecimal lineSub = unitPrice.multiply(itemReq.quantity());
            BigDecimal gstAmt = lineSub.multiply(product.getGstRate())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = lineSub.add(gstAmt);

            subtotal = subtotal.add(lineSub);
            gstTotal = gstTotal.add(gstAmt);

            items.add(saleItemRepository.save(SaleItem.builder()
                    .sale(sale)
                    .product(product)
                    .batch(batch)
                    .quantity(itemReq.quantity())
                    .loose(isLoose)
                    .stockQuantity(stockQty)
                    .unitPrice(unitPrice)
                    .gstRate(product.getGstRate())
                    .gstAmount(gstAmt)
                    .lineTotal(lineTotal)
                    .build()));
        }

        sale.setSubtotal(subtotal);
        sale.setGstTotal(gstTotal);
        sale.setGrandTotal(subtotal.add(gstTotal));
        saleRepository.save(sale);

        return toResponse(sale, items);
    }

    @Transactional
    @CacheEvict(value = {"products", "dailySales", "sales"}, key = "#shopId")
    public SaleResponse confirmSale(Long shopId, Long userId, Long saleId, String idempotencyKey, PaymentMode paymentMode) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.SALE_CREATE);
        if (idempotencyKey != null) {
            var existing = saleRepository.findByIdempotencyKey(idempotencyKey);
            if (existing.isPresent()) {
                return toResponse(existing.get());
            }
        }

        Sale sale = saleRepository.findByIdAndShopId(saleId, shopId)
                .orElseThrow(() -> new IllegalArgumentException("Sale not found"));
        if (sale.getStatus() != SaleStatus.DRAFT) {
            throw new IllegalArgumentException("Only DRAFT sales can be confirmed");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        List<SaleItem> items = saleItemRepository.findBySaleId(saleId);
        for (SaleItem item : items) {
            Batch batch = item.getBatch();
            BigDecimal stockQty = item.getStockQuantity() != null ? item.getStockQuantity() : item.getQuantity();
            BigDecimal newQty = batch.getQuantityLeft().subtract(stockQty);
            if (newQty.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Insufficient stock for batch: " + batch.getBatchNo());
            }
            batch.setQuantityLeft(newQty);
            batchRepository.save(batch);

            stockMovementRepository.save(StockMovement.builder()
                    .shop(sale.getShop())
                    .batch(batch)
                    .type(StockMovementType.SALE)
                    .quantity(stockQty.negate())
                    .referenceType("SALE")
                    .referenceId(sale.getId())
                    .createdBy(user)
                    .build());
        }

        sale.setStatus(SaleStatus.CONFIRMED);
        sale.setBillNo("INV-" + sale.getId());
        sale.setConfirmedAt(LocalDateTime.now());
        sale.setIdempotencyKey(idempotencyKey);
        saleRepository.save(sale);

        paymentRepository.save(Payment.builder()
                .shop(sale.getShop())
                .sale(sale)
                .customer(sale.getCustomer())
                .mode(paymentMode != null ? paymentMode : PaymentMode.CASH)
                .amount(sale.getGrandTotal())
                .createdBy(user)
                .build());

        return toResponse(sale, items);
    }

    @Transactional
    @CacheEvict(value = {"products", "dailySales", "sales"}, key = "#shopId")
    public SaleResponse cancelSale(Long shopId, Long userId, Long saleId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.SALE_CANCEL);
        Sale sale = saleRepository.findByIdAndShopId(saleId, shopId)
                .orElseThrow(() -> new IllegalArgumentException("Sale not found"));
        if (sale.getStatus() != SaleStatus.CONFIRMED) {
            throw new IllegalArgumentException("Only CONFIRMED sales can be cancelled");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        List<SaleItem> items = saleItemRepository.findBySaleId(saleId);
        for (SaleItem item : items) {
            Batch batch = item.getBatch();
            BigDecimal stockQty = item.getStockQuantity() != null ? item.getStockQuantity() : item.getQuantity();
            batch.setQuantityLeft(batch.getQuantityLeft().add(stockQty));
            batchRepository.save(batch);

            stockMovementRepository.save(StockMovement.builder()
                    .shop(sale.getShop())
                    .batch(batch)
                    .type(StockMovementType.RETURN)
                    .quantity(stockQty)
                    .referenceType("SALE_CANCEL")
                    .referenceId(sale.getId())
                    .createdBy(user)
                    .build());
        }

        sale.setStatus(SaleStatus.CANCELLED);
        sale.setCancelledAt(LocalDateTime.now());
        return toResponse(saleRepository.save(sale), items);
    }

    private void verifyAccess(Long shopId, Long userId) {
        shopMemberRepository.findByShopIdAndUserIdAndStatus(shopId, userId, ShopMemberStatus.ACTIVE)
                .orElseThrow(() -> new IllegalArgumentException("Access denied to shop"));
    }

    private SaleResponse toResponse(Sale sale) {
        return toResponse(sale, saleItemRepository.findBySaleId(sale.getId()));
    }

    private BigDecimal resolveUnitPrice(Product product, boolean loose) {
        if (!loose) {
            return product.getSellingPrice();
        }
        if (!product.isAllowLoose() || product.getLoosePrice() == null) {
            throw new IllegalArgumentException("Loose selling is not enabled for " + product.getName());
        }
        return product.getLoosePrice();
    }

    private BigDecimal resolveStockQuantity(Product product, BigDecimal saleQty, boolean loose) {
        if (!loose) {
            return saleQty;
        }
        if (product.getPackQuantity() == null || product.getPackQuantity().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Pack quantity is not configured for loose sale of " + product.getName());
        }
        return saleQty.divide(product.getPackQuantity(), 3, RoundingMode.HALF_UP);
    }

    private SaleResponse toResponse(Sale sale, List<SaleItem> items) {
        List<SaleResponse.SaleItemResponse> itemDtos = items.stream()
                .map(i -> new SaleResponse.SaleItemResponse(
                        i.getId(),
                        i.getProduct().getId(),
                        i.getProduct().getName(),
                        i.getProduct().getCategory() != null ? i.getProduct().getCategory().getName() : null,
                        i.getBatch().getId(),
                        i.getBatch().getBatchNo(),
                        i.getQuantity(),
                        i.isLoose(),
                        i.getUnitPrice(),
                        i.getGstRate(),
                        i.getGstAmount(),
                        i.getLineTotal()
                ))
                .toList();

        return new SaleResponse(
                sale.getId(),
                sale.getShop().getId(),
                sale.getCustomer() != null ? sale.getCustomer().getId() : null,
                sale.getBillNo(),
                sale.getStatus(),
                sale.getSubtotal(),
                sale.getGstTotal(),
                sale.getGrandTotal(),
                sale.getPosReference(),
                sale.getConfirmedAt(),
                itemDtos
        );
    }
}
