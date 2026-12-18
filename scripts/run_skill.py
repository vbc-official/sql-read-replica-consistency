#!/usr/bin/env python3
"""Python runner and input validator for sql-read-replica-consistency."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

SKILL_SPEC: Dict[str, Any] = json.loads(r"""{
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
}""")


def build_template() -> Dict[str, str]:
    """Create starter JSON keyed by every required field."""
    return {item["field"]: "" for item in SKILL_SPEC["inputsRequired"]}


def validate_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate input JSON against required fields."""
    missing: List[str] = []
    present: List[str] = []
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        val = payload.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)
        else:
            present.append(field)
    total = len(SKILL_SPEC["inputsRequired"])
    score = round((len(present) / total) * 100, 1) if total else 100.0
    return {
        "skill": SKILL_SPEC["slug"],
        "ready": len(missing) == 0,
        "readinessPercent": score,
        "presentFields": present,
        "missingFields": missing,
    }


def render_runbook(payload: Dict[str, Any]) -> str:
    """Render structured Markdown runbook from supplied inputs."""
    lines = [
        f"# Runbook: [{SKILL_SPEC['id']}] {SKILL_SPEC['title']}",
        f"- Category: {SKILL_SPEC['category']}",
        "",
        "## Provided Inputs",
    ]
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        lines.append(f"- **{field}**: {payload.get(field, '<missing>')}")
    lines.append("")
    lines.append("## Workflow Steps")
    for idx, step in enumerate(SKILL_SPEC["workflowSteps"], start=1):
        lines.append(f"{idx}. **{step['stepTitle']}**")
        for act in step["actions"]:
            lines.append(f"   - {act}")
    lines.append("")
    lines.append("## Checklist")
    for chk in SKILL_SPEC["checklist"]:
        lines.append(f"- [ ] {chk}")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=f"Runner for {SKILL_SPEC['slug']}")
    parser.add_argument("--info", action="store_true")
    parser.add_argument("--checklist", action="store_true")
    parser.add_argument("--template", metavar="FILE")
    parser.add_argument("--validate", metavar="FILE")
    parser.add_argument("--runbook", metavar="FILE")
    args = parser.parse_args()

    if args.template:
        out_path = Path(args.template)
        out_path.write_text(json.dumps(build_template(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote starter input template to {out_path}")
        return 0
    if args.validate:
        data = json.loads(Path(args.validate).read_text(encoding="utf-8"))
        report = validate_payload(data)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["ready"] else 2
    if args.runbook:
        data = json.loads(Path(args.runbook).read_text(encoding="utf-8"))
        print(render_runbook(data))
        return 0
    if args.checklist:
        for idx, chk in enumerate(SKILL_SPEC["checklist"], start=1):
            print(f"{idx}. [ ] {chk}")
        return 0

    print(json.dumps({
        "id": SKILL_SPEC["id"],
        "slug": SKILL_SPEC["slug"],
        "title": SKILL_SPEC["title"],
        "category": SKILL_SPEC["category"],
        "requiredInputCount": len(SKILL_SPEC["inputsRequired"]),
        "workflowStepCount": len(SKILL_SPEC["workflowSteps"]),
    }, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
