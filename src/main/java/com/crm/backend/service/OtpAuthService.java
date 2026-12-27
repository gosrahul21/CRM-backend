package com.crm.backend.service;

import com.crm.backend.entity.OtpRequest;
import com.crm.backend.entity.User;
import com.crm.backend.repository.OtpRequestRepository;
import com.crm.backend.repository.UserRepository;
import com.crm.backend.security.JwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;

@Slf4j
@Service
@RequiredArgsConstructor
public class OtpAuthService {

    private static final String DUMMY_OTP = "123456";

    private final OtpRequestRepository otpRequestRepository;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @Transactional
    public void sendOtp(String phone) {
        long recentCount = otpRequestRepository.countByPhoneAndCreatedAtAfter(phone, LocalDateTime.now().minusHours(1));
        if (recentCount >= 5) {
            throw new IllegalArgumentException("Too many OTP requests. Try again later.");
        }
        otpRequestRepository.findTopByPhoneAndUsedFalseOrderByCreatedAtDesc(phone)
                .ifPresent(latest -> {
                    if (latest.getCreatedAt().isAfter(LocalDateTime.now().minusSeconds(60))) {
                        throw new IllegalArgumentException("Please wait 60 seconds before requesting another OTP.");
                    }
                });

        OtpRequest otpRequest = OtpRequest.builder()
                .phone(phone)
                .otpHash(hashOtp(DUMMY_OTP))
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .build();
        otpRequestRepository.save(otpRequest);
        log.info("[DEV OTP] Phone: {} -> OTP: {}", phone, DUMMY_OTP);
    }

    @Transactional
    public OtpAuthResponse verifyOtp(String phone, String otp) {
        OtpRequest latest = otpRequestRepository
                .findTopByPhoneAndUsedFalseOrderByCreatedAtDesc(phone)
                .orElseThrow(() -> new IllegalArgumentException("No active OTP found for this phone"));

        if (latest.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("OTP has expired");
        }
        if (latest.getAttempts() >= 5) {
            throw new IllegalArgumentException("Too many failed attempts");
        }

        latest.setAttempts(latest.getAttempts() + 1);
        if (!latest.getOtpHash().equals(hashOtp(otp))) {
            otpRequestRepository.save(latest);
            throw new IllegalArgumentException("Invalid OTP");
        }

        latest.setUsed(true);
        otpRequestRepository.save(latest);

        User user = userRepository.findByPhoneNo(phone)
                .orElseGet(() -> userRepository.save(User.builder()
                        .name("User " + phone.substring(Math.max(0, phone.length() - 4)))
                        .phoneNo(phone)
                        .email(phone.replace("+", "") + "@otp.local")
                        .build()));

        String token = jwtService.generateToken(user);
        return new OtpAuthResponse(token, user.getId(), user.getName(), user.getPhoneNo());
    }

    private String hashOtp(String otp) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(otp.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to hash OTP", e);
        }
    }

    public record OtpAuthResponse(String token, Long userId, String name, String phoneNo) {}
}
