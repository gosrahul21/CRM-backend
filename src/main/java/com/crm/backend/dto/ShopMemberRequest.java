package com.crm.backend.dto;

import com.crm.backend.entity.ShopUserType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.util.Set;

public record ShopMemberRequest(
        @NotBlank(message = "Name is required")
        String name,
        @NotBlank(message = "Phone number is required")
        @Pattern(regexp = "^\\+91\\d{10}$", message = "Phone must be in +91XXXXXXXXXX format")
        String phone,
        @NotNull(message = "Role is required")
        ShopUserType role,
        Set<String> permissions
) {}
