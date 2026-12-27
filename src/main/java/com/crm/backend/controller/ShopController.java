package com.crm.backend.controller;

import com.crm.backend.dto.ShopRequest;
import com.crm.backend.dto.ShopResponse;
import com.crm.backend.service.ShopService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/shops")
@RequiredArgsConstructor
public class ShopController {

    private final ShopService shopService;

    @PostMapping
    public ResponseEntity<ShopResponse> createShop(Authentication auth, @Valid @RequestBody ShopRequest request) {
        return ResponseEntity.ok(shopService.createShop(Long.parseLong(auth.getName()), request));
    }

    @GetMapping("/mine")
    public ResponseEntity<List<ShopResponse>> getMyShops(Authentication auth) {
        return ResponseEntity.ok(shopService.getMyShops(Long.parseLong(auth.getName())));
    }

    @PatchMapping("/{shopId}")
    public ResponseEntity<ShopResponse> updateShop(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody ShopRequest request) {
        return ResponseEntity.ok(shopService.updateShop(shopId, Long.parseLong(auth.getName()), request));
    }
}
