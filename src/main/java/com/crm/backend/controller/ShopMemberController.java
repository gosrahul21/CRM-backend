package com.crm.backend.controller;

import com.crm.backend.dto.ShopMemberRequest;
import com.crm.backend.dto.ShopMemberResponse;
import com.crm.backend.service.ShopMemberService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/shops/{shopId}/members")
@RequiredArgsConstructor
public class ShopMemberController {

    private final ShopMemberService shopMemberService;

    @GetMapping
    public ResponseEntity<List<ShopMemberResponse>> listMembers(
            Authentication auth,
            @PathVariable Long shopId) {
        return ResponseEntity.ok(shopMemberService.listMembers(shopId, Long.parseLong(auth.getName())));
    }

    @PostMapping
    public ResponseEntity<ShopMemberResponse> inviteMember(
            Authentication auth,
            @PathVariable Long shopId,
            @Valid @RequestBody ShopMemberRequest request) {
        return ResponseEntity.ok(shopMemberService.inviteMember(shopId, Long.parseLong(auth.getName()), request));
    }

    @DeleteMapping("/{memberId}")
    public ResponseEntity<Void> removeMember(
            Authentication auth,
            @PathVariable Long shopId,
            @PathVariable Long memberId) {
        shopMemberService.removeMember(shopId, Long.parseLong(auth.getName()), memberId);
        return ResponseEntity.noContent().build();
    }
}
