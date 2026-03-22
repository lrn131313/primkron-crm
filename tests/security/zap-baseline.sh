#!/bin/bash
# =============================================================================
# OWASP ZAP Baseline Scan
# =============================================================================
# Runs ZAP spider + passive scan (no active attacks).
# Safe to run against dev/staging — it only observes, never modifies data.
#
# Requirements:
#   - Docker running
#   - Target app running on TARGET_URL
#
# Usage:
#   ./zap-baseline.sh                        # default: http://localhost:8080
#   ./zap-baseline.sh http://localhost:5173   # custom URL
#   TARGET_URL=http://staging.example.com ./zap-baseline.sh
# =============================================================================

set -euo pipefail

TARGET_URL="${1:-${TARGET_URL:-http://localhost:8080}}"
REPORT_DIR="$(cd "$(dirname "$0")/../../tests/reports" && pwd)"
REPORT_FILE="zap-baseline-$(date +%Y%m%d-%H%M%S).html"

mkdir -p "$REPORT_DIR"

echo "============================================="
echo " OWASP ZAP — Baseline Scan (passive only)"
echo "============================================="
echo " Target:  $TARGET_URL"
echo " Report:  $REPORT_DIR/$REPORT_FILE"
echo "============================================="
echo ""

# Check Docker is available
if ! command -v docker &> /dev/null; then
  echo "ERROR: Docker is not installed or not in PATH."
  exit 1
fi

if ! docker info &> /dev/null 2>&1; then
  echo "ERROR: Docker daemon is not running."
  exit 1
fi

# Run ZAP baseline scan
# -t  target URL
# -r  HTML report filename (written inside container, copied via volume)
# -l  minimum alert level to report (WARN = medium+)
# -I  don't return failure codes for warnings (informational exit)
# -d  show debug messages
docker run --rm -t \
  -v "$REPORT_DIR":/zap/wrk/:rw \
  zaproxy/zap-stable zap-baseline.py \
  -t "$TARGET_URL" \
  -r "$REPORT_FILE" \
  -l WARN \
  -I

EXIT_CODE=$?

echo ""
echo "============================================="
if [ $EXIT_CODE -eq 0 ]; then
  echo " Scan PASSED — no warnings above threshold"
else
  echo " Scan completed with warnings (exit code: $EXIT_CODE)"
fi
echo " Report saved: $REPORT_DIR/$REPORT_FILE"
echo "============================================="

exit $EXIT_CODE
