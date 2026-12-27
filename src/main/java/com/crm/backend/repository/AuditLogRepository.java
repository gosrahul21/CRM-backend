package com.crm.backend.repository;

import com.crm.backend.entity.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findByShopIdOrderByCreatedAtDesc(Long shopId);
}
