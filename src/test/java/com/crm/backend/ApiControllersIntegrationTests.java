package com.crm.backend;

import com.crm.backend.entity.*;
import com.crm.backend.repository.*;
import com.crm.backend.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ApiControllersIntegrationTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;
    @Autowired private UserRepository userRepository;
    @Autowired private PermissionRepository permissionRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private ShopMemberRepository shopMemberRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private SupplierRepository supplierRepository;
    @Autowired private CustomerRepository customerRepository;

    private User owner;
    private User staff;
    private String ownerToken;
    private String staffToken;
    private Shop shop;
    private Category category;
    private Product product;
    private Batch batch;
    private Supplier supplier;
    private Customer customer;

    @BeforeEach
    void setUp() {
        owner = userRepository.save(User.builder().name("Owner").phoneNo("+919800000001").email("owner@test.in").build());
        staff = userRepository.save(User.builder().name("Staff").phoneNo("+919800000002").email("staff@test.in").build());
        ownerToken = "Bearer " + jwtService.generateToken(owner);
        staffToken = "Bearer " + jwtService.generateToken(staff);

        Set<Permission> allPerms = new HashSet<>();
        for (ShopPermission sp : ShopPermission.values()) {
            allPerms.add(permissionRepository.findByName(sp.name())
                    .orElseGet(() -> permissionRepository.save(Permission.builder().name(sp.name()).build())));
        }

        Set<Permission> staffPerms = Set.of(
                permissionRepository.findByName(ShopPermission.STOCK_VIEW.name()).orElseThrow(),
                permissionRepository.findByName(ShopPermission.SALE_CREATE.name()).orElseThrow()
        );

        shop = shopRepository.save(Shop.builder().name("Ranchi Agro").address("Ranchi").gstin("20ABCDE1234F1Z5").createdBy(owner).build());

        shopMemberRepository.save(ShopMember.builder()
                .shop(shop).user(owner).invitedName(owner.getName()).phone(owner.getPhoneNo())
                .status(ShopMemberStatus.ACTIVE).permissions(allPerms).build());

        shopMemberRepository.save(ShopMember.builder()
                .shop(shop).user(staff).invitedName(staff.getName()).phone(staff.getPhoneNo())
                .status(ShopMemberStatus.ACTIVE).permissions(staffPerms).build());

        category = categoryRepository.save(Category.builder().name("Fertilizers").build());
        product = productRepository.save(Product.builder()
                .shop(shop).category(category).name("Urea").brand("IFFCO").unit("BAG").packSize("45 kg")
                .sellingPrice(new BigDecimal("266.50")).gstRate(new BigDecimal("5.00")).build());
        batch = batchRepository.save(Batch.builder()
                .shop(shop).product(product).batchNo("B-01").expiryDate(LocalDate.now().plusMonths(6))
                .costPrice(new BigDecimal("240.00")).quantityLeft(new BigDecimal("20.000")).build());
        supplier = supplierRepository.save(Supplier.builder().shop(shop).name("IFFCO Depot").phone("+919800000099").build());
        customer = customerRepository.save(Customer.builder().shop(shop).name("Kisan").phone("+919800000088").aadhaarNo("123456789012").build());
    }

    @Test
    void healthController_returnsOk() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("CRM Backend is running"));
    }

    @Test
    void authController_otpSendAndVerify() throws Exception {
        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543210\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543210\",\"otp\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void shopController_createListAndUpdate() throws Exception {
        mockMvc.perform(get("/api/v1/shops/mine").header("Authorization", ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Ranchi Agro"));

        mockMvc.perform(post("/api/v1/shops").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"New Shop\",\"address\":\"Dhanbad\",\"gstin\":\"20XYZ1234F1Z5\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("New Shop"));

        mockMvc.perform(patch("/api/v1/shops/" + shop.getId()).header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Hacked\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void shopMemberController_listAndInvite() throws Exception {
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/members").header("Authorization", ownerToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/members").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Raju\",\"phone\":\"+919900112233\",\"role\":\"STAFF\",\"permissions\":[\"SALE_CREATE\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INVITED"));

        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/members").header("Authorization", staffToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void productController_listCreateAndPermissionCheck() throws Exception {
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/products").header("Authorization", staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Urea"));

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/products").header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":" + category.getId() + ",\"name\":\"DAP\",\"unit\":\"BAG\",\"sellingPrice\":1350,\"gstRate\":5,\"subsidised\":false}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/products").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":" + category.getId() + ",\"name\":\"DAP\",\"unit\":\"BAG\",\"sellingPrice\":1350,\"gstRate\":5,\"subsidised\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("DAP"));
    }

    @Test
    void stockController_purchaseAndAdjustment() throws Exception {
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/purchases").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"supplierId\":" + supplier.getId() + ",\"invoiceNo\":\"INV-100\",\"purchaseDate\":\"2026-12-26\",\"items\":[{\"productId\":" + product.getId() + ",\"batchNo\":\"B-01\",\"quantity\":10,\"costPrice\":240}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purchaseId").isNumber());

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/stock-adjustments").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"batchId\":" + batch.getId() + ",\"type\":\"DAMAGE\",\"quantity\":-2,\"note\":\"Torn bag\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void saleController_draftConfirmAndCancel() throws Exception {
        String draftJson = mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales").header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerId\":" + customer.getId() + ",\"paymentMode\":\"CASH\",\"items\":[{\"productId\":" + product.getId() + ",\"batchId\":" + batch.getId() + ",\"quantity\":2}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();

        long saleId = Long.parseLong(draftJson.replaceAll(".*\"id\":(\\d+).*", "$1"));

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/confirm")
                        .header("Authorization", staffToken)
                        .header("Idempotency-Key", "idem-key-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));

        // Staff cannot cancel confirmed sale
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/cancel")
                        .header("Authorization", staffToken))
                .andExpect(status().isForbidden());

        // Owner can cancel confirmed sale
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/cancel")
                        .header("Authorization", ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void customerAndReportControllers() throws Exception {
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/customers").header("Authorization", ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Kisan"));

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/customers/" + customer.getId() + "/payments")
                        .header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mode\":\"UPI\",\"amount\":500}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/reports/daily-sales").header("Authorization", ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").isNotEmpty());

        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/reports/daily-sales").header("Authorization", staffToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void negative_invalidAndMissingJwtRejected() throws Exception {
        mockMvc.perform(get("/api/v1/shops/mine"))
                .andExpect(status().is4xxClientError());

        mockMvc.perform(get("/api/v1/shops/mine").header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void negative_invalidDtoValidationReturns400() throws Exception {
        // Blank shop name
        mockMvc.perform(post("/api/v1/shops").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"address\":\"Ranchi\"}"))
                .andExpect(status().isBadRequest());

        // Invalid phone format on OTP send
        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"12345\"}"))
                .andExpect(status().isBadRequest());

        // Negative product sellingPrice
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/products").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":" + category.getId() + ",\"name\":\"Bad\",\"unit\":\"BAG\",\"sellingPrice\":-10,\"gstRate\":5,\"subsidised\":false}"))
                .andExpect(status().isBadRequest());

        // Invalid Aadhaar (not 12 digits)
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/customers").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Test\",\"aadhaarNo\":\"123\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void negative_wrongOtpReturns400() throws Exception {
        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543211\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543211\",\"otp\":\"999999\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void negative_nonMemberUserGets403() throws Exception {
        User outsider = userRepository.save(User.builder().name("Outsider").phoneNo("+919800000077").email("out@test.in").build());
        String outsiderToken = "Bearer " + jwtService.generateToken(outsider);

        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/products").header("Authorization", outsiderToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void negative_insufficientStockRejectedOnConfirm() throws Exception {
        String draftJson = mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales").header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerId\":" + customer.getId() + ",\"paymentMode\":\"CASH\",\"items\":[{\"productId\":" + product.getId() + ",\"batchId\":" + batch.getId() + ",\"quantity\":999}]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        long saleId = Long.parseLong(draftJson.replaceAll(".*\"id\":(\\d+).*", "$1"));

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/confirm")
                        .header("Authorization", staffToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void negative_otpCooldownAndMaxAttemptsAndRevokedRefreshToken() throws Exception {
        // 60s resend cooldown
        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543222\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543222\"}"))
                .andExpect(status().isBadRequest());

        // >5 failed OTP attempts
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/auth/otp/verify")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"phone\":\"+919876543222\",\"otp\":\"000000\"}"))
                    .andExpect(status().isBadRequest());
        }
        // 6th attempt even with right OTP should fail
        mockMvc.perform(post("/api/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543222\",\"otp\":\"123456\"}"))
                .andExpect(status().isBadRequest());

        // Invalid refresh token
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"non-existent-token\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void negative_removedMemberAndCrossShopIdor() throws Exception {
        // Remove staff member
        ShopMember staffMember = shopMemberRepository.findByShopIdAndUserIdAndStatus(shop.getId(), staff.getId(), ShopMemberStatus.ACTIVE).orElseThrow();
        mockMvc.perform(delete("/api/v1/shops/" + shop.getId() + "/members/" + staffMember.getId())
                        .header("Authorization", ownerToken))
                .andExpect(status().isNoContent());

        // Removed staff cannot access shop
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/products").header("Authorization", staffToken))
                .andExpect(status().isForbidden());

        // Cross-shop IDOR: create another shop and try to access first shop's product
        Shop otherShop = shopRepository.save(Shop.builder().name("Other Shop").createdBy(owner).build());
        shopMemberRepository.save(ShopMember.builder()
                .shop(otherShop).user(owner).invitedName(owner.getName()).phone(owner.getPhoneNo())
                .status(ShopMemberStatus.ACTIVE).permissions(new HashSet<>(shopMemberRepository.findByShopIdAndUserIdAndStatus(shop.getId(), owner.getId(), ShopMemberStatus.ACTIVE).orElseThrow().getPermissions())).build());

        mockMvc.perform(patch("/api/v1/shops/" + otherShop.getId() + "/products/" + product.getId())
                        .header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":" + category.getId() + ",\"name\":\"X\",\"unit\":\"BAG\",\"sellingPrice\":100,\"gstRate\":5,\"subsidised\":false}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void negative_stockAdjustmentBelowZeroAndInvalidSaleTransitionsAndInvalidPayment() throws Exception {
        // Stock adjustment below zero
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/stock-adjustments")
                        .header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"batchId\":" + batch.getId() + ",\"type\":\"DAMAGE\",\"quantity\":-999}"))
                .andExpect(status().isBadRequest());

        // Cancel a DRAFT sale -> 400
        String draftJson = mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales").header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerId\":" + customer.getId() + ",\"paymentMode\":\"CASH\",\"items\":[{\"productId\":" + product.getId() + ",\"batchId\":" + batch.getId() + ",\"quantity\":1}]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        long saleId = Long.parseLong(draftJson.replaceAll(".*\"id\":(\\d+).*", "$1"));

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/cancel")
                        .header("Authorization", ownerToken))
                .andExpect(status().isBadRequest());

        // Zero payment amount -> 400
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/customers/" + customer.getId() + "/payments")
                        .header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mode\":\"CASH\",\"amount\":0}"))
                .andExpect(status().isBadRequest());
    }

    @Autowired private OtpRequestRepository otpRequestRepository;
    @Autowired private com.crm.backend.service.RefreshTokenService refreshTokenService;

    @Test
    void auth_expiredOtpAndHourlyLimitAndRefreshLogout() throws Exception {
        // Blank google idToken -> 400
        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"\"}"))
                .andExpect(status().isBadRequest());

        // Expired OTP -> 400
        otpRequestRepository.save(OtpRequest.builder()
                .phone("+919876543233")
                .otpHash("8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92") // sha256("123456")
                .expiresAt(java.time.LocalDateTime.now().minusMinutes(1))
                .build());
        mockMvc.perform(post("/api/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+919876543233\",\"otp\":\"123456\"}"))
                .andExpect(status().isBadRequest());

        // Valid refresh -> 200, then logout -> 204, then refresh -> 400
        String rt = refreshTokenService.createRefreshToken(owner);
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + rt + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(post("/api/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + rt + "\"}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + rt + "\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shopAndMember_updateAndCrossShopDelete() throws Exception {
        // Owner can update shop
        mockMvc.perform(patch("/api/v1/shops/" + shop.getId()).header("Authorization", ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Updated Agro\",\"address\":\"Ranchi\",\"gstin\":\"20ABCDE1234F1Z5\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Updated Agro"));

        // Cross-shop member delete -> 400
        Shop otherShop = shopRepository.save(Shop.builder().name("Other").createdBy(owner).build());
        shopMemberRepository.save(ShopMember.builder()
                .shop(otherShop).user(owner).invitedName(owner.getName()).phone(owner.getPhoneNo())
                .status(ShopMemberStatus.ACTIVE)
                .permissions(new HashSet<>(shopMemberRepository.findByShopIdAndUserIdAndStatus(shop.getId(), owner.getId(), ShopMemberStatus.ACTIVE).orElseThrow().getPermissions()))
                .build());
        ShopMember staffMember = shopMemberRepository.findByShopIdAndUserIdAndStatus(shop.getId(), staff.getId(), ShopMemberStatus.ACTIVE).orElseThrow();

        mockMvc.perform(delete("/api/v1/shops/" + otherShop.getId() + "/members/" + staffMember.getId())
                        .header("Authorization", ownerToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void stockAndCustomer_permissionAndValidationCases() throws Exception {
        // Staff without PURCHASE_RECORD / STOCK_ADJUST -> 403
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/purchases").header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"supplierId\":" + supplier.getId() + ",\"invoiceNo\":\"INV-1\",\"purchaseDate\":\"2026-12-26\",\"items\":[{\"productId\":" + product.getId() + ",\"batchNo\":\"B-01\",\"quantity\":5,\"costPrice\":200}]}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/stock-adjustments").header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"batchId\":" + batch.getId() + ",\"type\":\"CORRECTION\",\"quantity\":1}"))
                .andExpect(status().isForbidden());

        // Staff without CUSTOMER_MANAGE / PAYMENT_RECORD -> 403
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/customers").header("Authorization", staffToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/customers/" + customer.getId() + "/payments")
                        .header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mode\":\"CASH\",\"amount\":100}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void sale_idempotencyAndInvalidStateTransitions() throws Exception {
        // Staff without ORDER_VIEW -> 403 on list
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/sales").header("Authorization", staffToken))
                .andExpect(status().isForbidden());

        // Owner -> 200 on list
        mockMvc.perform(get("/api/v1/shops/" + shop.getId() + "/sales").header("Authorization", ownerToken))
                .andExpect(status().isOk());

        // Create & confirm with idempotency key
        String draftJson = mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales").header("Authorization", staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerId\":" + customer.getId() + ",\"paymentMode\":\"CASH\",\"items\":[{\"productId\":" + product.getId() + ",\"batchId\":" + batch.getId() + ",\"quantity\":1}]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        long saleId = Long.parseLong(draftJson.replaceAll(".*\"id\":(\\d+).*", "$1"));

        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/confirm")
                        .header("Authorization", staffToken)
                        .header("Idempotency-Key", "idem-dup-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));

        // Duplicate confirm with same Idempotency-Key -> 200 (idempotent)
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/confirm")
                        .header("Authorization", staffToken)
                        .header("Idempotency-Key", "idem-dup-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));

        // Confirming already CONFIRMED sale without idempotency key -> 400
        mockMvc.perform(post("/api/v1/shops/" + shop.getId() + "/sales/" + saleId + "/confirm")
                        .header("Authorization", staffToken))
                .andExpect(status().isBadRequest());
    }
}
