import fs from "node:fs";
import path from "node:path";

export interface SkillInputSpec {
  field: string;
  detail: string;
}

export interface WorkflowStepSpec {
  stepTitle: string;
  actions: string[];
}

export interface SkillSpecification {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  language: string;
  inputsRequired: SkillInputSpec[];
  workflowSteps: WorkflowStepSpec[];
  rules: string[];
  pitfalls: string[];
  checklist: string[];
}

export interface ValidationSummary {
  slug: string;
  ready: boolean;
  readinessPercent: number;
  presentFields: string[];
  missingFields: string[];
}

export const SKILL_SPEC: SkillSpecification = {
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

export function createInputTemplate(): Record<string, string> {
  const template: Record<string, string> = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    template[item.field] = "";
  }
  return template;
}

export function validateSkillInput(payload: Record<string, unknown>): ValidationSummary {
  const presentFields: string[] = [];
  const missingFields: string[] = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const raw = payload[item.field];
    const hasValue = raw !== undefined && raw !== null && String(raw).trim().length > 0;
    if (hasValue) presentFields.push(item.field);
    else missingFields.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const readinessPercent = total > 0 ? Math.round((presentFields.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missingFields.length === 0, readinessPercent, presentFields, missingFields };
}

export function buildDetailedAuditReport(payload: Record<string, unknown>): string {
  const summary = validateSkillInput(payload);
  const lines: string[] = [
    `# Audit Report: [${SKILL_SPEC.id}] ${SKILL_SPEC.title}`,
    `- Ready: ${summary.ready}`,
    `- Readiness: ${summary.readinessPercent}%`,
    `- Missing: ${summary.missingFields.join(", ") || "None"}`,
    "",
    "## Workflow Steps",
  ];
  SKILL_SPEC.workflowSteps.forEach((step, idx) => {
    lines.push(`${idx + 1}. **${step.stepTitle}**`);
    step.actions.forEach((a) => lines.push(`   - ${a}`));
  });
  lines.push("", "## Guardrails");
  SKILL_SPEC.rules.forEach((r) => lines.push(`- ${r}`));
  return lines.join("\n");
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (args.includes("--checklist")) {
    console.log(SKILL_SPEC.checklist.map((item, idx) => `${idx + 1}. [ ] ${item}`).join("\n"));
    return;
  }
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const outPath = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(outPath, JSON.stringify(createInputTemplate(), null, 2) + "\n", "utf8");
    console.log("Wrote template:", outPath);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")) as Record<string, unknown>;
    const result = validateSkillInput(parsed);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    inputs: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (process.argv[1] && process.argv[1].endsWith("skill_runner.ts")) {
  runCli();
}
