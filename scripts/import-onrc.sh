#!/bin/bash
#
# Monthly ONRC dataset re-import script
# Downloads latest od_firme.csv from data.gov.ro, processes it, and imports into Supabase
#
# Usage:
#   bash scripts/import-onrc.sh
#
# Requirements:
#   - Python 3
#   - psql (PostgreSQL client)
#   - SUPABASE_DB_URL env var (direct connection string, not pooler)
#     Format: postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres
#     Get it from: Supabase Dashboard > Settings > Database > Connection string > URI (Session mode)
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$PROJECT_DIR/tmp-onrc"
DOWNLOAD_URL="https://data.gov.ro/dataset/81a37e10-951b-4858-a6e3-53dfe1e1b08f/resource/86a2f640-8412-4a39-9173-3b0919b94a4e/download/od_firme.csv"

# Check requirements
if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "Error: SUPABASE_DB_URL environment variable is not set."
  echo "Get it from: Supabase Dashboard > Settings > Database > Connection string > URI"
  exit 1
fi

command -v python3 >/dev/null 2>&1 || { echo "Error: python3 is required"; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "Error: psql is required"; exit 1; }

# Create working directory
mkdir -p "$WORK_DIR"
echo "Working directory: $WORK_DIR"

# Step 1: Download
echo ""
echo "=== Step 1: Downloading ONRC dataset ==="
if [ -f "$WORK_DIR/od_firme.csv" ]; then
  echo "File already exists, skipping download. Delete $WORK_DIR/od_firme.csv to re-download."
else
  echo "Downloading od_firme.csv (~646 MB, this may take a while)..."
  curl -L -o "$WORK_DIR/od_firme.csv" "$DOWNLOAD_URL"
  echo "Download complete."
fi

# Step 2: Process
echo ""
echo "=== Step 2: Processing CSV ==="
python3 "$SCRIPT_DIR/process-onrc.py" "$WORK_DIR/od_firme.csv" -o "$WORK_DIR/onrc_clean.csv"

# Step 3: Import into Supabase
echo ""
echo "=== Step 3: Importing into Supabase ==="
echo "Truncating existing data..."
psql "$SUPABASE_DB_URL" -c "TRUNCATE TABLE onrc_companies;"

echo "Importing clean CSV..."
psql "$SUPABASE_DB_URL" -c "\copy onrc_companies FROM '$WORK_DIR/onrc_clean.csv' WITH (FORMAT csv, HEADER true)"

echo "Counting rows..."
ROW_COUNT=$(psql "$SUPABASE_DB_URL" -t -c "SELECT COUNT(*) FROM onrc_companies;")
echo "Imported ${ROW_COUNT} rows into onrc_companies."

# Step 4: Cleanup
echo ""
echo "=== Done ==="
echo "You can delete $WORK_DIR to free disk space."
echo "Next update: run this script again next month when ONRC publishes new data."
