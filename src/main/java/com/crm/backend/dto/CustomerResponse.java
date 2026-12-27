package com.crm.backend.dto;

import java.io.Serializable;
import java.time.LocalDateTime;

public record CustomerResponse(
        Long id,
        Long shopId,
        String name,
        String phone,
        String village,
        String aadhaarNo,
        LocalDateTime createdAt
) implements Serializable {}
