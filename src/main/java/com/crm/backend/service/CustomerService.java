package com.crm.backend.service;

import com.crm.backend.dto.CustomerRequest;
import com.crm.backend.dto.CustomerResponse;
import com.crm.backend.dto.PaymentRequest;
import com.crm.backend.entity.*;
import com.crm.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CustomerService {

    private final CustomerRepository customerRepository;
    private final ShopRepository shopRepository;
    private final ShopMemberRepository shopMemberRepository;
    private final PaymentRepository paymentRepository;
    private final SaleRepository saleRepository;
    private final UserRepository userRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Cacheable(value = "customers", key = "#shopId")
    public List<CustomerResponse> listCustomers(Long shopId, Long userId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.CUSTOMER_MANAGE);
        return customerRepository.findByShopId(shopId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    public CustomerResponse findByPhone(Long shopId, Long userId, String phone) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.CUSTOMER_MANAGE);
        Customer c = customerRepository.findByShopIdAndPhone(shopId, phone)
                .orElseThrow(() -> new IllegalArgumentException("Customer not found"));
        return toResponse(c);
    }

    @Transactional
    @CacheEvict(value = "customers", key = "#shopId")
    public CustomerResponse createCustomer(Long shopId, Long userId, CustomerRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.CUSTOMER_MANAGE);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));

        Customer customer = customerRepository.save(Customer.builder()
                .shop(shop)
                .name(request.name())
                .phone(request.phone())
                .village(request.village())
                .aadhaarNo(request.aadhaarNo())
                .build());

        return toResponse(customer);
    }

    @Transactional
    public void recordPayment(Long shopId, Long userId, Long customerId, PaymentRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.PAYMENT_RECORD);
        Customer customer = customerRepository.findByIdAndShopId(customerId, shopId)
                .orElseThrow(() -> new IllegalArgumentException("Customer not found"));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        Sale sale = null;
        if (request.saleId() != null) {
            sale = saleRepository.findByIdAndShopId(request.saleId(), shopId)
                    .orElseThrow(() -> new IllegalArgumentException("Sale not found"));
        }

        paymentRepository.save(Payment.builder()
                .shop(customer.getShop())
                .customer(customer)
                .sale(sale)
                .mode(request.mode())
                .amount(request.amount())
                .createdBy(user)
                .build());
    }

    private void verifyAccess(Long shopId, Long userId) {
        shopMemberRepository.findByShopIdAndUserIdAndStatus(shopId, userId, ShopMemberStatus.ACTIVE)
                .orElseThrow(() -> new IllegalArgumentException("Access denied to shop"));
    }

    private CustomerResponse toResponse(Customer c) {
        return new CustomerResponse(
                c.getId(),
                c.getShop().getId(),
                c.getName(),
                c.getPhone(),
                c.getVillage(),
                c.getAadhaarNo(),
                c.getCreatedAt()
        );
    }
}
