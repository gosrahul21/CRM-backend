package com.crm.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "products")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "shop_id", nullable = false)
    private Shop shop;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 100)
    private String brand;

    @Column(nullable = false, length = 30)
    private String unit;

    @Column(name = "pack_size", length = 50)
    private String packSize;

    @Column(name = "pack_quantity", precision = 12, scale = 3)
    private BigDecimal packQuantity;

    @Column(name = "pack_unit", length = 20)
    private String packUnit;

    @Column(name = "allow_loose", nullable = false, columnDefinition = "boolean default false")
    @Builder.Default
    private boolean allowLoose = false;

    @Column(name = "loose_price", precision = 12, scale = 2)
    private BigDecimal loosePrice;

    @Column(name = "selling_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal sellingPrice;

    @Column(name = "gst_rate", nullable = false, precision = 5, scale = 2)
    @Builder.Default
    private BigDecimal gstRate = BigDecimal.ZERO;

    @Column(name = "low_stock_level", nullable = false, precision = 12, scale = 3)
    @Builder.Default
    private BigDecimal lowStockLevel = BigDecimal.ZERO;

    @Column(nullable = false)
    @Builder.Default
    private boolean subsidised = false;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
