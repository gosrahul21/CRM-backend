package com.crm.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record CustomerRequest(
        @NotBlank(message = "Customer name is required")
        String name,
        String phone,
        String village,
        @Pattern(regexp = "^\\d{12}$", message = "Aadhaar number must be 12 digits")
        String aadhaarNo
) {}
