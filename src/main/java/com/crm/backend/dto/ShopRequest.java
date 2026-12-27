package com.crm.backend.dto;

import com.crm.backend.entity.ShopType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ShopRequest(
        @NotBlank(message = "Shop name is required")
        @Size(max = 150)
        String name,
        String address,
        @Size(max = 15)
        String gstin,
        ShopType shopType
) {}
