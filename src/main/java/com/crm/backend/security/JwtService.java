package com.crm.backend.security;

import com.crm.backend.entity.Permission;
import com.crm.backend.entity.ShopMember;
import com.crm.backend.entity.ShopMemberStatus;
import com.crm.backend.entity.User;
import com.crm.backend.repository.ShopMemberRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class JwtService {

    private final SecretKey secretKey;
    private final long expirationMs;
    private final ShopMemberRepository shopMemberRepository;

    public JwtService(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.expiration-ms}") long expirationMs,
            ShopMemberRepository shopMemberRepository) {
        this.secretKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
        this.shopMemberRepository = shopMemberRepository;
    }

    public String generateToken(User user) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        Map<String, List<String>> shopPermissions = loadShopPermissions(user.getId());

        return Jwts.builder()
                .subject(String.valueOf(user.getId()))
                .claim("email", user.getEmail())
                .claim("shops", shopPermissions)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(secretKey)
                .compact();
    }

    private Map<String, List<String>> loadShopPermissions(Long userId) {
        Map<String, List<String>> result = new HashMap<>();
        List<ShopMember> memberships = shopMemberRepository.findByUserIdAndStatus(userId, ShopMemberStatus.ACTIVE);
        for (ShopMember member : memberships) {
            Long shopId = member.getShop().getId();
            boolean isOwner = member.getShop().getCreatedBy().getId().equals(userId);
            if (isOwner) {
                result.put(String.valueOf(shopId), List.of("*"));
            } else {
                List<String> perms = member.getPermissions().stream()
                        .map(Permission::getName)
                        .toList();
                result.put(String.valueOf(shopId), perms);
            }
        }
        return result;
    }

    public Claims parseToken(String token) {
        return Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public boolean isTokenValid(String token) {
        try {
            Claims claims = parseToken(token);
            return claims.getExpiration().after(new Date());
        } catch (Exception e) {
            return false;
        }
    }
}
