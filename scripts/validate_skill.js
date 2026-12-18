#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const SKILL_SPEC = {
  "id": "072",
  "slug": "sql-read-replica-consistency",
  "title": "Handling Read-Replica Lag and Read-Your-Own-Writes Consistency",
  "description": "Routes read traffic to database replicas safely while preventing stale-read bugs via read-your-own-writes pinning, LSN checks, and lag-aware circuit breakers.",
  "category": "Database & SQL Engineering",
  "language": "en",
  "nd30Compliant": false,
  "inputsRequired": [
    {
      "field": "Replication Topology",
      "detail": "PostgreSQL streaming/logical replicas, Aurora/RDS readers, or MySQL async replicas."
    },
    {
      "field": "Consistency SLA",
      "detail": "Acceptable staleness window per endpoint (0 ms for auth/checkout, 5s for feeds, 5m for reports)."
    },
    {
      "field": "App Routing Layer",
      "detail": "ORM/framework middleware, PgBouncer/ProxySQL, or custom read/write splitter."
    },
    {
      "field": "Analytics Impact",
      "detail": "Whether heavy BI queries run on the same replica as user-facing reads."
    }
  ],
  "workflowSteps": [
    {
      "stepTitle": "Classify Endpoints by Consistency Tier",
      "actions": [
        "Tag mutations, auth/session checks, billing, and post-redirect reads as Primary-Only (Strong Consistency).",
        "Tag public feeds, catalog browsing, and async reports as Replica-Eligible (Eventual Consistency)."
      ]
    },
    {
      "stepTitle": "Implement Read-Your-Own-Writes Pinning",
      "actions": [
        "Option A (Sticky Session/Cookie): After any write mutation, set a short-lived cookie/token (e.g., 3-5 seconds) pinning that user's reads to the primary.",
        "Option B (LSN/GTID Causal Consistency): Capture pg_current_wal_lsn() on write and verify pg_last_wal_replay_lsn() >= target_lsn on the replica (with fallback to primary on timeout)."
      ]
    },
    {
      "stepTitle": "Prevent Hot-Standby Query Conflicts in PostgreSQL",
      "actions": [
        "Enable hot_standby_feedback = on on replicas (or tune max_standby_streaming_delay) so long replica SELECTs do not get cancelled or stall WAL replay.",
        "Separate heavy BI/export queries onto a dedicated analytics replica distinct from user-facing read replicas."
      ]
    },
    {
      "stepTitle": "Add Lag-Aware Health Checks and Circuit Breakers",
      "actions": [
        "Poll replay lag via EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp())) or LSN byte delta.",
        "Remove a lagging replica from the read pool automatically if lag exceeds threshold (e.g., > 2 seconds for user-facing reads)."
      ]
    },
    {
      "stepTitle": "Verify Failover and Connection Draining",
      "actions": [
        "Test that the read/write router handles replica promotion or unavailability without crashing write paths.",
        "Ensure long-lived client connections respect DNS TTLs or proxy health checks during failover."
      ]
    }
  ],
  "rules": [
    "Causal LSN Check: Replica is caught up if pg_last_wal_replay_lsn() >= write_lsn.",
    "Primary Pinning Window: Set post-write primary-pinning TTL >= 2 * p99_replication_lag (typically 2-5 seconds).",
    "Replica Isolation: Never mix 30-minute BI exports with 20 ms user-facing reads on the same PostgreSQL standby."
  ],
  "pitfalls": [
    "Splitting all SELECTs to a replica indiscriminately, causing 'record not found' 404s right after a user creates a resource and redirects.",
    "Using pg_last_xact_replay_timestamp() on an idle primary without checking LSNs, which makes lag appear large simply because no writes occurred.",
    "Letting a 1-hour analytical query on a hot standby block WAL replay or trigger repeated query cancellations."
  ],
  "checklist": [
    "Endpoint consistency classification table (Primary-Only vs Replica-Eligible).",
    "Read-your-own-writes middleware (sticky window or LSN check) with primary fallback.",
    "PostgreSQL replica config (hot_standby_feedback, max_standby_streaming_delay).",
    "Lag monitoring query and automatic pool-removal threshold."
  ]
};

function buildTemplate() {
  const tpl = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    tpl[item.field] = "";
  }
  return tpl;
}

function validateInput(payload) {
  const present = [];
  const missing = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const val = payload[item.field];
    if (val === undefined || val === null || String(val).trim() === "") missing.push(item.field);
    else present.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const score = total > 0 ? Math.round((present.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missing.length === 0, readinessPercent: score, presentFields: present, missingFields: missing };
}

function main() {
  const args = process.argv.slice(2);
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const target = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(target, JSON.stringify(buildTemplate(), null, 2) + "\n", "utf8");
    console.log("Created template:", target);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const result = validateInput(JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  if (args.includes("--checklist")) {
    SKILL_SPEC.checklist.forEach((item, i) => console.log(`${i + 1}. [ ] ${item}`));
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    requiredFields: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { SKILL_SPEC, buildTemplate, validateInput };
