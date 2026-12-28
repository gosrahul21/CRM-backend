package com.crm.backend.service;

import com.crm.backend.entity.User;
import com.crm.backend.repository.UserRepository;
import com.crm.backend.security.JwtService;
import com.google.api.client.http.HttpHeaders;
import com.google.api.client.http.HttpTransport;
import com.google.api.client.http.LowLevelHttpRequest;
import com.google.api.client.http.LowLevelHttpResponse;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

@Slf4j
@Service
public class FirebaseAuthService {

    private final String credentialsPath;
    private final String credentialsJson;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private volatile boolean initialized = false;

    public FirebaseAuthService(
            @Value("${firebase.credentials-path:}") String credentialsPath,
            @Value("${firebase.credentials-json:}") String credentialsJson,
            UserRepository userRepository,
            JwtService jwtService) {
        this.credentialsPath = credentialsPath;
        this.credentialsJson = credentialsJson;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
    }

    public FirebasePhoneAuthResponse authenticateWithPhoneToken(String idTokenString) {
        ensureInitialized();

        FirebaseToken decodedToken;
        try {
            decodedToken = FirebaseAuth.getInstance().verifyIdToken(idTokenString);
        } catch (Exception e) {
            log.warn("Firebase ID token verification failed: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Firebase ID token: " + e.getMessage(), e);
        }

        Object phoneClaim = decodedToken.getClaims().get("phone_number");
        String phone = phoneClaim != null ? phoneClaim.toString() : null;
        if (phone == null || phone.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Firebase token does not contain a phone number");
        }

        User user = userRepository.findByPhoneNo(phone)
                .orElseGet(() -> userRepository.save(User.builder()
                        .name("User " + phone.substring(Math.max(0, phone.length() - 4)))
                        .phoneNo(phone)
                        .email(phone.replace("+", "") + "@otp.local")
                        .active(true)
                        .build()));

        if (!user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "User account is inactive");
        }

        String token = jwtService.generateToken(user);
        return new FirebasePhoneAuthResponse(token, user.getId(), user.getName(), user.getPhoneNo());
    }

    private void ensureInitialized() {
        if (initialized || !FirebaseApp.getApps().isEmpty()) {
            initialized = true;
            return;
        }
        synchronized (this) {
            if (initialized || !FirebaseApp.getApps().isEmpty()) {
                initialized = true;
                return;
            }
            boolean hasJson = credentialsJson != null && !credentialsJson.isBlank();
            boolean hasPath = credentialsPath != null && !credentialsPath.isBlank();
            if (!hasJson && !hasPath) {
                throw new ResponseStatusException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "Firebase is not configured. Set FIREBASE_CREDENTIALS_JSON or FIREBASE_CREDENTIALS_PATH."
                );
            }
            try (InputStream serviceAccount = hasJson
                    ? new ByteArrayInputStream(credentialsJson.getBytes(StandardCharsets.UTF_8))
                    : new FileInputStream(credentialsPath)) {
                HttpTransport plainTransport = new HttpTransport() {
                    private final NetHttpTransport delegate = new NetHttpTransport();

                    @Override
                    protected LowLevelHttpRequest buildRequest(String method, String url) throws IOException {
                        com.google.api.client.http.HttpRequest req = delegate.createRequestFactory()
                                .buildRequest(method, new com.google.api.client.http.GenericUrl(url), null)
                                .setHeaders(new HttpHeaders().setAcceptEncoding("identity"));
                        // Fallback: delegate directly and strip content-encoding header if already decompressed
                        return new LowLevelHttpRequest() {
                            @Override
                            public void addHeader(String name, String value) throws IOException {
                                if ("accept-encoding".equalsIgnoreCase(name)) return;
                                req.getHeaders().set(name, value);
                            }

                            @Override
                            public LowLevelHttpResponse execute() throws IOException {
                                com.google.api.client.http.HttpResponse resp = req.execute();
                                return new LowLevelHttpResponse() {
                                    @Override public java.io.InputStream getContent() throws IOException { return resp.getContent(); }
                                    @Override public String getContentEncoding() { return null; }
                                    @Override public long getContentLength() { return resp.getHeaders().getContentLength() != null ? resp.getHeaders().getContentLength() : -1; }
                                    @Override public String getContentType() { return resp.getContentType(); }
                                    @Override public String getStatusLine() { return resp.getStatusMessage(); }
                                    @Override public int getStatusCode() { return resp.getStatusCode(); }
                                    @Override public String getReasonPhrase() { return resp.getStatusMessage(); }
                                    @Override public int getHeaderCount() { return resp.getHeaders().size(); }
                                    @Override public String getHeaderName(int index) { return new java.util.ArrayList<>(resp.getHeaders().keySet()).get(index); }
                                    @Override public String getHeaderValue(int index) {
                                        String key = getHeaderName(index);
                                        if ("content-encoding".equalsIgnoreCase(key)) return null;
                                        Object val = resp.getHeaders().get(key);
                                        if (val instanceof java.util.List<?> list) {
                                            return list.isEmpty() ? null : String.valueOf(list.get(0));
                                        }
                                        return val != null ? val.toString() : null;
                                    }
                                    @Override public void disconnect() throws IOException { resp.disconnect(); }
                                };
                            }
                        };
                    }
                };
                FirebaseOptions options = FirebaseOptions.builder()
                        .setCredentials(GoogleCredentials.fromStream(serviceAccount))
                        .setHttpTransport(plainTransport)
                        .build();
                FirebaseApp.initializeApp(options);
                initialized = true;
                log.info("Firebase Admin SDK initialized successfully");
            } catch (IOException e) {
                throw new ResponseStatusException(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "Failed to initialize Firebase Admin SDK from credentials path", e
                );
            }
        }
    }

    public record FirebasePhoneAuthResponse(String token, Long userId, String name, String phoneNo) {}
}
