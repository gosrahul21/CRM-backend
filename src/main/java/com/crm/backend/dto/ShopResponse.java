package com.crm.backend.dto;

import com.crm.backend.entity.ShopType;
import com.crm.backend.entity.ShopUserType;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

public record ShopResponse(
        Long id,
        String name,
        String address,
        String gstin,
        ShopType shopType,
        LocalDateTime createdAt,
        ShopUserType role,
        Set<String> permissions,
        List<CategoryNode> categories
) {
    public record CategoryNode(Long id, String name, List<CategoryNode> subcategories) {}
}
