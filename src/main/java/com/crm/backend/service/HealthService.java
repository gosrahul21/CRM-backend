package com.crm.backend.service;

import java.time.Instant;
import java.util.Map;

import org.springframework.stereotype.Service;

@Service
public class HealthService {

	public Map<String, String> getStatus() {
		return Map.of(
				"message", "CRM Backend is running",
				"time", Instant.now().toString()
		);
	}
}
