package com.crm.backend.service;

import com.crm.backend.dto.ShopRequest;
import com.crm.backend.dto.ShopResponse;
import com.crm.backend.entity.*;
import com.crm.backend.repository.CategoryRepository;
import com.crm.backend.repository.PermissionRepository;
import com.crm.backend.repository.ShopMemberRepository;
import com.crm.backend.repository.ShopRepository;
import com.crm.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ShopService {

    private final ShopRepository shopRepository;
    private final ShopMemberRepository shopMemberRepository;
    private final UserRepository userRepository;
    private final PermissionRepository permissionRepository;
    private final CategoryRepository categoryRepository;
    private final ShopAuthorizationService shopAuthorizationService;

    @Transactional
    public ShopResponse createShop(Long userId, ShopRequest request) {
        User owner = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        Shop shop = shopRepository.save(Shop.builder()
                .name(request.name())
                .address(request.address())
                .gstin(request.gstin())
                .shopType(request.shopType() != null ? request.shopType() : ShopType.FERTILIZER)
                .createdBy(owner)
                .build());

        Set<Permission> ownerPermissions = new HashSet<>();
        for (ShopPermission sp : ShopPermission.values()) {
            ownerPermissions.add(permissionRepository.findByName(sp.name())
                    .orElseGet(() -> permissionRepository.save(Permission.builder().name(sp.name()).build())));
        }

        ShopMember member = shopMemberRepository.save(ShopMember.builder()
                .shop(shop)
                .user(owner)
                .invitedName(owner.getName())
                .phone(owner.getPhoneNo() != null ? owner.getPhoneNo() : "")
                .status(ShopMemberStatus.ACTIVE)
                .permissions(ownerPermissions)
                .build());

        return toResponse(shop, member);
    }

    @Transactional
    public List<ShopResponse> getMyShops(Long userId) {
        userRepository.findById(userId).ifPresent(user -> {
            if (user.getPhoneNo() != null && !user.getPhoneNo().isBlank()) {
                List<ShopMember> invited = shopMemberRepository.findByPhoneAndStatus(user.getPhoneNo(), ShopMemberStatus.INVITED);
                if (!invited.isEmpty()) {
                    for (ShopMember member : invited) {
                        member.setUser(user);
                        member.setStatus(ShopMemberStatus.ACTIVE);
                    }
                    shopMemberRepository.saveAll(invited);
                }
            }
        });
        return shopMemberRepository.findByUserIdAndStatus(userId, ShopMemberStatus.ACTIVE)
                .stream()
                .map(m -> toResponse(m.getShop(), m))
                .toList();
    }

    @Transactional
    public ShopResponse updateShop(Long shopId, Long userId, ShopRequest request) {
        shopAuthorizationService.requirePermission(shopId, userId, ShopPermission.SHOP_EDIT);
        ShopMember member = shopAuthorizationService.requireMember(shopId, userId);

        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new IllegalArgumentException("Shop not found"));

        shop.setName(request.name());
        shop.setAddress(request.address());
        shop.setGstin(request.gstin());
        if (request.shopType() != null) {
            shop.setShopType(request.shopType());
        }
        return toResponse(shopRepository.save(shop), member);
    }

    private ShopResponse toResponse(Shop shop, ShopMember member) {
        boolean isOwner = shop.getCreatedBy().getId().equals(member.getUser() != null ? member.getUser().getId() : null);
        ShopUserType role = isOwner ? ShopUserType.OWNER : ShopUserType.STAFF;
        Set<String> perms = isOwner
                ? java.util.Arrays.stream(ShopPermission.values()).map(Enum::name).collect(Collectors.toSet())
                : member.getPermissions().stream().map(Permission::getName).collect(Collectors.toSet());
        List<Category> available = categoryRepository.findAvailableForShop(shop.getShopType(), shop.getId());
        List<ShopResponse.CategoryNode> categoryTree = available.stream()
                .filter(c -> c.getParent() == null)
                .map(parent -> new ShopResponse.CategoryNode(
                        parent.getId(),
                        parent.getName(),
                        available.stream()
                                .filter(c -> c.getParent() != null && c.getParent().getId().equals(parent.getId()))
                                .map(sub -> new ShopResponse.CategoryNode(sub.getId(), sub.getName(), List.of()))
                                .toList()
                ))
                .toList();
        return new ShopResponse(shop.getId(), shop.getName(), shop.getAddress(), shop.getGstin(), shop.getShopType(), shop.getCreatedAt(), role, perms, categoryTree);
    }
}
