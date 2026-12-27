package com.crm.backend.controller;

import com.crm.backend.service.FirebaseAuthService;
import com.crm.backend.service.FirebaseAuthService.FirebasePhoneAuthResponse;
import com.crm.backend.service.GoogleAuthService;
import com.crm.backend.service.GoogleAuthService.AuthResponse;
import com.crm.backend.service.OtpAuthService;
import com.crm.backend.service.OtpAuthService.OtpAuthResponse;
import com.crm.backend.service.RefreshTokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final FirebaseAuthService firebaseAuthService;
    private final GoogleAuthService googleAuthService;
    private final OtpAuthService otpAuthService;
    private final RefreshTokenService refreshTokenService;

    @PostMapping("/firebase/phone")
    public ResponseEntity<FirebasePhoneAuthResponse> authenticateWithFirebasePhone(
            @Valid @RequestBody FirebasePhoneAuthRequest request) {
        return ResponseEntity.ok(firebaseAuthService.authenticateWithPhoneToken(request.idToken()));
    }

    @PostMapping("/google")
    public ResponseEntity<AuthResponse> authenticateWithGoogle(@Valid @RequestBody GoogleAuthRequest request) {
        return ResponseEntity.ok(googleAuthService.authenticateWithGoogle(request.idToken()));
    }

    @PostMapping("/otp/send")
    public ResponseEntity<Void> sendOtp(@Valid @RequestBody OtpSendRequest request) {
        otpAuthService.sendOtp(request.phone());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/otp/verify")
    public ResponseEntity<OtpAuthResponse> verifyOtp(@Valid @RequestBody OtpVerifyRequest request) {
        return ResponseEntity.ok(otpAuthService.verifyOtp(request.phone(), request.otp()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<TokenResponse> refresh(@Valid @RequestBody RefreshRequest request) {
        return ResponseEntity.ok(new TokenResponse(refreshTokenService.refreshAccessToken(request.refreshToken())));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@Valid @RequestBody RefreshRequest request) {
        refreshTokenService.revokeRefreshToken(request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    public record RefreshRequest(@NotBlank(message = "refreshToken is required") String refreshToken) {}
    public record TokenResponse(String token) {}

    public record FirebasePhoneAuthRequest(@NotBlank(message = "idToken is required") String idToken) {}

    public record GoogleAuthRequest(@NotBlank(message = "idToken is required") String idToken) {}

    public record OtpSendRequest(
            @NotBlank(message = "Phone is required")
            @Pattern(regexp = "^\\+91\\d{10}$", message = "Phone must be in +91XXXXXXXXXX format")
            String phone
    ) {}

    public record OtpVerifyRequest(
            @NotBlank(message = "Phone is required")
            @Pattern(regexp = "^\\+91\\d{10}$", message = "Phone must be in +91XXXXXXXXXX format")
            String phone,
            @NotBlank(message = "OTP is required")
            String otp
    ) {}
}
