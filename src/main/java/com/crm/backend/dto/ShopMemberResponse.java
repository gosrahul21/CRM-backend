package com.crm.backend.dto;

import com.crm.backend.entity.ShopMemberStatus;
import com.crm.backend.entity.ShopUserType;

import java.io.Serializable;
import java.util.Set;

public record ShopMemberResponse(
        Long id,
        Long shopId,
        Long userId,
        String name,
        String phone,
        ShopUserType role,
        ShopMemberStatus status,
        Set<String> permissions
) implements Serializable {}
