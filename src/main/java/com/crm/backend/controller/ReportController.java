package com.crm.backend.controller;

import com.crm.backend.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/shops/{shopId}/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;

    @GetMapping("/daily-sales")
    public ResponseEntity<Map<String, Object>> getDailySales(
            Authentication auth,
            @PathVariable Long shopId) {
        return ResponseEntity.ok(reportService.getDailySales(shopId, Long.parseLong(auth.getName())));
    }
}
