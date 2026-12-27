package com.crm.backend.service;

import com.crm.backend.dto.ShopMemberRequest;
import com.crm.backend.dto.ShopMemberResponse;
import com.crm.backend.entity.*;
import com.crm.backend.repository.PermissionRepository;
import com.crm.backend.repository.ShopMemberRepository;
import com.crm.backend.repository.ShopRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ShopMemberService {

    private final ShopMemberRepository shopMemberRepository;
    private final ShopRepository shopRepository;
    private final PermissionRepository permissionRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Cacheable(value = "staff", key = "#shopId")
    public List<ShopMemberResponse> listMembers(Long shopId, Long userId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.STAFF_MANAGE);
        return shopMemberRepository.findByShopIdAndStatusNot(shopId, ShopMemberStatus.REMOVED)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    @CacheEvict(value = "staff", key = "#shopId")
    public ShopMemberResponse inviteMember(Long shopId, Long userId, ShopMemberRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.STAFF_MANAGE);
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));

        Set<Permission> permissions = new HashSet<>();
        if (request.permissions() != null) {
            for (String permName : request.permissions()) {
                permissionRepository.findByName(permName).ifPresent(permissions::add);
            }
        }

        ShopMember member = shopMemberRepository.save(ShopMember.builder()
                .shop(shop)
                .invitedName(request.name())
                .phone(request.phone())
                .status(ShopMemberStatus.INVITED)
                .permissions(permissions)
                .build());

        return toResponse(member);
    }

    @Transactional
    @CacheEvict(value = "staff", key = "#shopId")
    public void removeMember(Long shopId, Long userId, Long memberId) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.STAFF_MANAGE);
        ShopMember member = shopMemberRepository.findById(memberId)
                .orElseThrow(() -> new IllegalArgumentException("Member not found"));
        if (!member.getShop().getId().equals(shopId)) {
            throw new IllegalArgumentException("Member does not belong to this shop");
        }
        member.setStatus(ShopMemberStatus.REMOVED);
        shopMemberRepository.save(member);
    }

    private void verifyAccess(Long shopId, Long userId) {
        shopMemberRepository.findByShopIdAndUserIdAndStatus(shopId, userId, ShopMemberStatus.ACTIVE)
                .orElseThrow(() -> new IllegalArgumentException("Access denied to shop"));
    }

    private ShopMemberResponse toResponse(ShopMember m) {
        Set<String> perms = m.getPermissions().stream().map(Permission::getName).collect(Collectors.toSet());
        return new ShopMemberResponse(
                m.getId(),
                m.getShop().getId(),
                m.getUser() != null ? m.getUser().getId() : null,
                m.getInvitedName(),
                m.getPhone(),
                ShopUserType.STAFF,
                m.getStatus(),
                perms
        );
    }
}
