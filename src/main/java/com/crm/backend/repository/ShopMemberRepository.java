package com.crm.backend.repository;

import com.crm.backend.entity.ShopMember;
import com.crm.backend.entity.ShopMemberStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ShopMemberRepository extends JpaRepository<ShopMember, Long> {
    List<ShopMember> findByShopIdAndStatusNot(Long shopId, ShopMemberStatus status);
    List<ShopMember> findByUserIdAndStatus(Long userId, ShopMemberStatus status);
    Optional<ShopMember> findByShopIdAndUserIdAndStatus(Long shopId, Long userId, ShopMemberStatus status);
    List<ShopMember> findByPhoneAndStatus(String phone, ShopMemberStatus status);
}
