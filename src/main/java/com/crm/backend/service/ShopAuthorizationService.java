package com.crm.backend.service;

import com.crm.backend.entity.ShopMember;
import com.crm.backend.entity.ShopMemberStatus;
import com.crm.backend.entity.ShopPermission;
import com.crm.backend.repository.ShopMemberRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ShopAuthorizationService {

    private final ShopMemberRepository shopMemberRepository;

    public ShopMember requireMember(Long shopId, Long userId) {
        return shopMemberRepository.findByShopIdAndUserIdAndStatus(shopId, userId, ShopMemberStatus.ACTIVE)
                .orElseThrow(() -> new AccessDeniedException("Access denied to shop"));
    }

    /**
     * Checks per-shop permissions from the JWT claim first (0 DB queries).
     * Falls back to the database if the shop is missing from the token
     * (e.g. newly created shop before token refresh, or older token).
     */
    @SuppressWarnings("unchecked")
    public void requirePermission(Long shopId, Long userId, ShopPermission permission) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        
        if (auth != null && auth.getDetails() instanceof Map<?, ?> shopsMap) {
            Object rawPerms = shopsMap.get(String.valueOf(shopId));
            if (rawPerms instanceof Collection<?> perms) {
                if (perms.contains("*") || perms.contains(permission.name())) {
                    return;
                }
                throw new AccessDeniedException("Missing permission: " + permission.name());
            }
        }

        ShopMember member = requireMember(shopId, userId);
        if (member.getShop().getCreatedBy().getId().equals(userId)) {
            return;
        }
        boolean hasPermission = member.getPermissions().stream()
                .anyMatch(p -> p.getName().equals(permission.name()));
        if (!hasPermission) {
            throw new AccessDeniedException("Missing permission: " + permission.name());
        }
    }
}
