# Handling Read-Replica Lag and Read-Your-Own-Writes Consistency (Xử lý Độ trễ Read-Replica và Tính nhất quán Read-Your-Own-Writes)

> **Category / Danh mục:** Database & SQL Engineering | **Repository:** `vbc-official/sql-read-replica-consistency` | **License:** MIT

- **EN:** Routes read traffic to database replicas safely while preventing stale-read bugs via read-your-own-writes pinning, LSN checks, and lag-aware circuit breakers.
- **VI:** **Xử lý Độ trễ Read-Replica và Tính nhất quán Read-Your-Own-Writes** - Điều hướng truy vấn đọc sang replica an toàn đồng thời ngăn lỗi đọc dữ liệu cũ bằng ghim read-your-own-writes, kiểm tra LSN và circuit breaker theo độ trễ.

---

## 1. Overview & Core Capabilities / Tổng quan & Chức năng

This bilingual SEO skill equips AI agents and practitioners with a complete, repeatable execution workflow for **Handling Read-Replica Lag and Read-Your-Own-Writes Consistency** (**Xử lý Độ trễ Read-Replica và Tính nhất quán Read-Your-Own-Writes**):
1. **Input Schema Enforcement / Kiểm tra đầu vào:** Validates 4 required input fields before execution begins.
2. **Structured 5-Step Workflow / Quy trình 5 bước chuẩn:** Guides execution from discovery and standards checks through final deliverable generation.
3. **Guardrails & Quality Gate / Kiểm soát chất lượng:** Enforces domain rules, highlights common failure modes, and provides a 4-item verification checklist.

## 2. When to Use & Sample Prompts / Khi nào sử dụng & Câu lệnh mẫu

- Offloading read-heavy traffic (dashboards, search, public feeds) from the primary database to read replicas.
- Users experience missing records or stale UI state immediately after creating or updating an entity (replication lag bug).
- Preventing replica lag spikes caused by long-running analytical queries on hot-standby replicas.

**Sample Prompts (EN / VI):**
- *"Use `sql-read-replica-consistency` to execute Handling Read-Replica Lag and Read-Your-Own-Writes Consistency for my current project."*
- *"Áp dụng skill `sql-read-replica-consistency` (Xử lý Độ trễ Read-Replica và Tính nhất quán Read-Your-Own-Writes) cho dự án hiện tại và xuất checklist nghiệm thu."*
- *"Generate the required input template and verification checklist for Handling Read-Replica Lag and Read-Your-Own-Writes Consistency."*

## 3. Core Principles & Standards / Nguyên tắc & Tiêu chuẩn

- Asynchronous replication always has non-zero lag; never assume a read replica reflects a commit that happened milliseconds ago on the primary.
- Route writes and immediate post-write reads (read-your-own-writes) to the primary, or wait for the replica's LSN/GTID to catch up.
- Monitor replication lag continuously and automatically shed replica reads back to the primary (or degrade gracefully) if lag exceeds SLA.

## 4. Required Inputs / Dữ liệu đầu vào

| Input Field | Requirement & Format |
| :--- | :--- |
| **Replication Topology** | PostgreSQL streaming/logical replicas, Aurora/RDS readers, or MySQL async replicas. |
| **Consistency SLA** | Acceptable staleness window per endpoint (0 ms for auth/checkout, 5s for feeds, 5m for reports). |
| **App Routing Layer** | ORM/framework middleware, PgBouncer/ProxySQL, or custom read/write splitter. |
| **Analytics Impact** | Whether heavy BI queries run on the same replica as user-facing reads. |

**Sample JSON Payload (`input.json`):**
```json
{
  "Replication Topology": "<PostgreSQL streaming/logical replicas, Aurora/RD>",
  "Consistency SLA": "<Acceptable staleness window per endpoint (0 ms f>",
  "App Routing Layer": "<ORM/framework middleware, PgBouncer/ProxySQL, or>",
  "Analytics Impact": "<Whether heavy BI queries run on the same replica>"
}
```

## 5. Step-by-Step Workflow / Quy trình thực hiện từng bước

### Step 1: Classify Endpoints by Consistency Tier
  - Tag mutations, auth/session checks, billing, and post-redirect reads as Primary-Only (Strong Consistency).
  - Tag public feeds, catalog browsing, and async reports as Replica-Eligible (Eventual Consistency).

### Step 2: Implement Read-Your-Own-Writes Pinning
  - Option A (Sticky Session/Cookie): After any write mutation, set a short-lived cookie/token (e.g., 3-5 seconds) pinning that user's reads to the primary.
  - Option B (LSN/GTID Causal Consistency): Capture pg_current_wal_lsn() on write and verify pg_last_wal_replay_lsn() >= target_lsn on the replica (with fallback to primary on timeout).

### Step 3: Prevent Hot-Standby Query Conflicts in PostgreSQL
  - Enable hot_standby_feedback = on on replicas (or tune max_standby_streaming_delay) so long replica SELECTs do not get cancelled or stall WAL replay.
  - Separate heavy BI/export queries onto a dedicated analytics replica distinct from user-facing read replicas.

### Step 4: Add Lag-Aware Health Checks and Circuit Breakers
  - Poll replay lag via EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp())) or LSN byte delta.
  - Remove a lagging replica from the read pool automatically if lag exceeds threshold (e.g., > 2 seconds for user-facing reads).

### Step 5: Verify Failover and Connection Draining
  - Test that the read/write router handles replica promotion or unavailability without crashing write paths.
  - Ensure long-lived client connections respect DNS TTLs or proxy health checks during failover.

## 6. Rules, Formulas & Guardrails / Quy tắc & Định mức kiểm soát

- Causal LSN Check: Replica is caught up if pg_last_wal_replay_lsn() >= write_lsn.
- Primary Pinning Window: Set post-write primary-pinning TTL >= 2 * p99_replication_lag (typically 2-5 seconds).
- Replica Isolation: Never mix 30-minute BI exports with 20 ms user-facing reads on the same PostgreSQL standby.

## 7. Common Pitfalls & Verification Checklist / Lỗi thường gặp & Checklist nghiệm thu

### Common Pitfalls to Avoid
- [!] Splitting all SELECTs to a replica indiscriminately, causing 'record not found' 404s right after a user creates a resource and redirects.
- [!] Using pg_last_xact_replay_timestamp() on an idle primary without checking LSNs, which makes lag appear large simply because no writes occurred.
- [!] Letting a 1-hour analytical query on a hot standby block WAL replay or trigger repeated query cancellations.

### Verification Checklist
- [ ] Endpoint consistency classification table (Primary-Only vs Replica-Eligible).
- [ ] Read-your-own-writes middleware (sticky window or LSN check) with primary fallback.
- [ ] PostgreSQL replica config (hot_standby_feedback, max_standby_streaming_delay).
- [ ] Lag monitoring query and automatic pool-removal threshold.

## 8. Installation & Repository Layout / Hướng dẫn Cài đặt & Cấu trúc Kho

### Quick Install / Cài đặt nhanh
```bash
git clone https://github.com/vbc-official/sql-read-replica-consistency.git
```

- **Antigravity Plugin:** Copy this repository into `%USERPROFILE%\.gemini\config\plugins\sql-read-replica-consistency` (Windows) or `~/.gemini/config/plugins/sql-read-replica-consistency` (macOS/Linux).
- **Standalone Skill (Antigravity / Claude Code / Codex / Cursor / Gemini CLI):** Copy `skills/sql-read-replica-consistency/` into `.agents/skills/sql-read-replica-consistency` or `.claude/skills/sql-read-replica-consistency`.

### Repository Layout / Cấu trúc tệp
```text
sql-read-replica-consistency/
├── SKILL.md                              # Bilingual EN/VI agent instruction specification
├── skills/sql-read-replica-consistency/SKILL.md         # Plugin-compatible skill path
├── plugin.json                           # Antigravity plugin manifest
├── README.md                             # Bilingual EN/VI user & SEO guide
└── assets/icon.svg
```

## License / Giấy phép

MIT License - Copyright (c) 2026 Vietnam Enterprise Community Development Co., Ltd. (VBC).
