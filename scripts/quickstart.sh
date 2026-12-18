#!/usr/bin/env bash
set -euo pipefail

SKILL_ID="072"
SKILL_SLUG="sql-read-replica-consistency"
REPO_URL="https://github.com/vbc-official/sql-read-replica-consistency.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

show_help() {
  cat <<EOF
Usage: bash scripts/quickstart.sh [--info | --inputs | --checklist | --template FILE | --validate FILE | --install DIR]
Skill: [${SKILL_ID}] ${SKILL_SLUG}
EOF
}

show_info() {
  printf 'Skill ID: %s\n' "${SKILL_ID}"
  printf 'Slug:     %s\n' "${SKILL_SLUG}"
  printf 'Repo:     %s\n' "${REPO_URL}"
}

show_inputs() {
  printf 'Required inputs for %s:\n' "${SKILL_SLUG}"
  printf '  - %s: %s\n' "Replication Topology" "PostgreSQL streaming/logical replicas, Aurora/RDS readers, or MySQL async replicas."
  printf '  - %s: %s\n' "Consistency SLA" "Acceptable staleness window per endpoint (0 ms for auth/checkout, 5s for feeds, 5m for reports)."
  printf '  - %s: %s\n' "App Routing Layer" "ORM/framework middleware, PgBouncer/ProxySQL, or custom read/write splitter."
  printf '  - %s: %s\n' "Analytics Impact" "Whether heavy BI queries run on the same replica as user-facing reads."
}

show_checklist() {
  printf 'Verification checklist for %s:\n' "${SKILL_SLUG}"
  printf '%s\n' "1. [ ] Endpoint consistency classification table (Primary-Only vs Replica-Eligible)."
  printf '%s\n' "2. [ ] Read-your-own-writes middleware (sticky window or LSN check) with primary fallback."
  printf '%s\n' "3. [ ] PostgreSQL replica config (hot_standby_feedback, max_standby_streaming_delay)."
  printf '%s\n' "4. [ ] Lag monitoring query and automatic pool-removal threshold."
}

MODE="${1:---info}"
case "${MODE}" in
  --help|-h) show_help ;;
  --info) show_info ;;
  --inputs) show_inputs ;;
  --checklist) show_checklist ;;
  --template)
    OUT_FILE="${2:-input-template.json}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --template "${OUT_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --template "${OUT_FILE}"; fi
    ;;
  --validate)
    IN_FILE="${2:?Missing input JSON file path}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --validate "${IN_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --validate "${IN_FILE}"; fi
    ;;
  --install)
    TARGET_DIR="${2:-.agents/skills/${SKILL_SLUG}}"
    git clone "${REPO_URL}" "${TARGET_DIR}"
    ;;
  *)
    show_help
    exit 1
    ;;
esac
