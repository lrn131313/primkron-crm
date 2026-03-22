#!/bin/bash
# =============================================================================
# OWASP ZAP Full Scan (Active Attacks)
# =============================================================================
# Runs ZAP full scan including active attack plugins.
# WARNING: This WILL send malicious payloads. Run on STAGING ONLY.
#
# Requirements:
#   - Docker running
#   - Target app running on TARGET_URL (staging environment)
#
# Usage:
#   ./zap-full.sh                        # default: http://localhost:8080
#   ./zap-full.sh http://staging.app.com  # custom URL
#   TARGET_URL=http://staging.app.com ./zap-full.sh
# =============================================================================

set -euo pipefail

TARGET_URL="${1:-${TARGET_URL:-http://localhost:8080}}"
REPORT_DIR="$(cd "$(dirname "$0")/../../tests/reports" && pwd)"
REPORT_FILE="zap-full-$(date +%Y%m%d-%H%M%S).html"

mkdir -p "$REPORT_DIR"

echo "============================================="
echo " OWASP ZAP — Full Scan (ACTIVE ATTACKS)"
echo "============================================="
echo " Target:  $TARGET_URL"
echo " Report:  $REPORT_DIR/$REPORT_FILE"
echo ""
echo " WARNING: This scan sends attack payloads!"
echo " Only run against staging/test environments."
echo "============================================="
echo ""

# Safety check — refuse to scan production-like URLs
if echo "$TARGET_URL" | grep -qiE '(prod|primkron\.ro|primkron\.com)'; then
  echo "ERROR: Refusing to run active scan against production URL."
  echo "       Use zap-baseline.sh for production scanning."
  exit 1
fi

# Check Docker is available
if ! command -v docker &> /dev/null; then
  echo "ERROR: Docker is not installed or not in PATH."
  exit 1
fi

if ! docker info &> /dev/null 2>&1; then
  echo "ERROR: Docker daemon is not running."
  exit 1
fi

# Confirm before proceeding
read -p "Run active scan against $TARGET_URL? (y/N): " -r CONFIRM
if [[ ! "$CONFIRM" =~ ^[Yy]$ ]]; then
  echo "Aborted."
  exit 0
fi

echo "Starting full scan — this may take 30-60 minutes..."
echo ""

# Run ZAP full scan
# -t  target URL
# -r  HTML report filename
# -l  minimum alert level (WARN = medium+)
# -m  scan duration in minutes (max 60)
docker run --rm -t \
  -v "$REPORT_DIR":/zap/wrk/:rw \
  zaproxy/zap-stable zap-full-scan.py \
  -t "$TARGET_URL" \
  -r "$REPORT_FILE" \
  -l WARN \
  -m 60

EXIT_CODE=$?

echo ""
echo "============================================="
if [ $EXIT_CODE -eq 0 ]; then
  echo " Full scan PASSED — no critical findings"
elif [ $EXIT_CODE -eq 1 ]; then
  echo " Full scan completed — WARNINGS found"
elif [ $EXIT_CODE -eq 2 ]; then
  echo " Full scan completed — FAILURES found (review report!)"
else
  echo " Full scan completed (exit code: $EXIT_CODE)"
fi
echo " Report saved: $REPORT_DIR/$REPORT_FILE"
echo "============================================="

exit $EXIT_CODE
