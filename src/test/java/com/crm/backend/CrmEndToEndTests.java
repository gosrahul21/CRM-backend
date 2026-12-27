package com.crm.backend;

import com.crm.backend.entity.*;
import com.crm.backend.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CrmEndToEndTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private ShopMemberRepository shopMemberRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private BatchRepository batchRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private SaleRepository saleRepository;

    @Autowired
    private SaleItemRepository saleItemRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private StockMovementRepository stockMovementRepository;

    @Test
    void healthEndpointReturnsRunningStatus() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("CRM Backend is running"))
                .andExpect(jsonPath("$.time").isNotEmpty());
    }

    @Test
    void protectedEndpointRejectsUnauthenticatedRequests() throws Exception {
        mockMvc.perform(get("/api/v1/shops/mine"))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void fullCrmShopProductBatchCustomerSaleFlow() {
        // 1. Create owner user & shop
        User owner = userRepository.save(User.builder()
                .name("Ramesh Kumar")
                .phoneNo("+919876543210")
                .email("ramesh@jharkhandfertilizers.in")
                .build());

        Shop shop = shopRepository.save(Shop.builder()
                .name("Jharkhand Fertilizers")
                .address("Ranchi, Jharkhand")
                .gstin("20ABCDE1234F1Z5")
                .createdBy(owner)
                .build());

        ShopMember member = shopMemberRepository.save(ShopMember.builder()
                .shop(shop)
                .user(owner)
                .invitedName(owner.getName())
                .phone(owner.getPhoneNo())
                .status(ShopMemberStatus.ACTIVE)
                .build());

        assertThat(shopMemberRepository.findByUserIdAndStatus(owner.getId(), ShopMemberStatus.ACTIVE))
                .hasSize(1);

        // 2. Create category, product, and batch
        Category fertilizers = categoryRepository.save(Category.builder()
                .name("Fertilizers")
                .build());

        Product urea = productRepository.save(Product.builder()
                .shop(shop)
                .category(fertilizers)
                .name("Neem Coated Urea")
                .brand("IFFCO")
                .unit("BAG")
                .packSize("45 kg")
                .sellingPrice(new BigDecimal("266.50"))
                .gstRate(new BigDecimal("5.00"))
                .lowStockLevel(new BigDecimal("10.000"))
                .subsidised(true)
                .build());

        Batch batch = batchRepository.save(Batch.builder()
                .shop(shop)
                .product(urea)
                .batchNo("UREA-2026-01")
                .expiryDate(LocalDate.now().plusMonths(12))
                .costPrice(new BigDecimal("240.00"))
                .quantityLeft(new BigDecimal("50.000"))
                .build());

        stockMovementRepository.save(StockMovement.builder()
                .shop(shop)
                .batch(batch)
                .type(StockMovementType.PURCHASE)
                .quantity(new BigDecimal("50.000"))
                .referenceType("PURCHASE")
                .createdBy(owner)
                .build());

        // 3. Create customer with Aadhaar
        Customer customer = customerRepository.save(Customer.builder()
                .shop(shop)
                .name("Suresh Mahto")
                .phone("+919123456789")
                .village("Ormanjhi")
                .aadhaarNo("123456789012")
                .build());

        // 4. Create & confirm sale
        Sale sale = saleRepository.save(Sale.builder()
                .shop(shop)
                .customer(customer)
                .billNo("INV-2026-0001")
                .status(SaleStatus.CONFIRMED)
                .subtotal(new BigDecimal("533.00"))
                .gstTotal(new BigDecimal("26.65"))
                .grandTotal(new BigDecimal("559.65"))
                .posReference("DBT-POS-998877")
                .idempotencyKey("idem-001")
                .createdBy(owner)
                .build());

        saleItemRepository.save(SaleItem.builder()
                .sale(sale)
                .product(urea)
                .batch(batch)
                .quantity(new BigDecimal("2.000"))
                .unitPrice(urea.getSellingPrice())
                .gstRate(urea.getGstRate())
                .gstAmount(new BigDecimal("26.65"))
                .lineTotal(new BigDecimal("559.65"))
                .build());

        paymentRepository.save(Payment.builder()
                .shop(shop)
                .sale(sale)
                .customer(customer)
                .mode(PaymentMode.CASH)
                .amount(new BigDecimal("559.65"))
                .createdBy(owner)
                .build());

        // Verify persisted state
        List<Sale> shopSales = saleRepository.findByShopIdOrderByCreatedAtDesc(shop.getId());
        assertThat(shopSales).hasSize(1);
        assertThat(shopSales.get(0).getBillNo()).isEqualTo("INV-2026-0001");
        assertThat(saleItemRepository.findBySaleId(sale.getId())).hasSize(1);
        assertThat(paymentRepository.findByShopIdAndCustomerIdOrderByCreatedAtDesc(shop.getId(), customer.getId()))
                .hasSize(1);
    }
}
