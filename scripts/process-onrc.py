#!/usr/bin/env python3
"""
Process ONRC dataset (od_firme.csv) for Supabase import.

Downloads from: https://data.gov.ro/dataset/firme-inregistrate-la-onrc
Input:  od_firme.csv (^ separator, ~646 MB, ~2M rows)
Output: onrc_clean.csv (comma separator, only rows with CUI > 0)

Usage:
  python scripts/process-onrc.py path/to/od_firme.csv
  python scripts/process-onrc.py path/to/od_firme.csv -o output.csv
"""

import csv
import sys
import argparse
from pathlib import Path

# Columns to keep from the ONRC dataset
KEEP_COLUMNS = [
    'CUI',
    'DENUMIRE',
    'COD_INMATRICULARE',
    'ADR_JUDET',
    'ADR_LOCALITATE',
    'ADR_DEN_STRADA',
    'ADR_NR_STRADA',
    'ADR_BLOC',
    'ADR_COD_POSTAL',
    'ADR_SECTOR',
    'ADR_COMPLETARE',
]

# Output column names (matching Supabase table)
OUTPUT_COLUMNS = [
    'cui',
    'denumire',
    'cod_inmatriculare',
    'judet',
    'localitate',
    'strada',
    'numar',
    'bloc',
    'cod_postal',
    'sector',
    'completare',
]


def process(input_path: str, output_path: str) -> None:
    input_file = Path(input_path)
    if not input_file.exists():
        print(f"Error: File not found: {input_file}")
        sys.exit(1)

    total = 0
    kept = 0
    skipped_zero = 0
    skipped_invalid = 0

    with open(input_file, 'r', encoding='utf-8-sig', errors='replace') as fin, \
         open(output_path, 'w', encoding='utf-8', newline='') as fout:

        reader = csv.DictReader(fin, delimiter='^')
        writer = csv.DictWriter(fout, fieldnames=OUTPUT_COLUMNS, quoting=csv.QUOTE_MINIMAL)
        writer.writeheader()

        for row in reader:
            total += 1

            # Skip rows without valid CUI
            cui_raw = row.get('CUI', '').strip()
            if not cui_raw:
                skipped_invalid += 1
                continue

            try:
                cui = int(cui_raw)
            except ValueError:
                skipped_invalid += 1
                continue

            if cui <= 0:
                skipped_zero += 1
                continue

            # Build output row
            out = {
                'cui': cui,
                'denumire': (row.get('DENUMIRE') or '').strip(),
                'cod_inmatriculare': (row.get('COD_INMATRICULARE') or '').strip(),
                'judet': (row.get('ADR_JUDET') or '').strip(),
                'localitate': (row.get('ADR_LOCALITATE') or '').strip(),
                'strada': (row.get('ADR_DEN_STRADA') or '').strip(),
                'numar': (row.get('ADR_NR_STRADA') or '').strip(),
                'bloc': (row.get('ADR_BLOC') or '').strip(),
                'cod_postal': (row.get('ADR_COD_POSTAL') or '').strip(),
                'sector': (row.get('ADR_SECTOR') or '').strip(),
                'completare': (row.get('ADR_COMPLETARE') or '').strip(),
            }

            # Skip if no company name
            if not out['denumire']:
                skipped_invalid += 1
                continue

            writer.writerow(out)
            kept += 1

            if kept % 500_000 == 0:
                print(f"  Processed {total:,} rows, kept {kept:,}...")

    print(f"\nDone!")
    print(f"  Total rows read: {total:,}")
    print(f"  Kept (valid CUI): {kept:,}")
    print(f"  Skipped (CUI=0): {skipped_zero:,}")
    print(f"  Skipped (invalid): {skipped_invalid:,}")
    print(f"  Output: {output_path}")


def main():
    parser = argparse.ArgumentParser(description='Process ONRC dataset for Supabase import')
    parser.add_argument('input', help='Path to od_firme.csv')
    parser.add_argument('-o', '--output', default='onrc_clean.csv', help='Output CSV path (default: onrc_clean.csv)')
    args = parser.parse_args()

    print(f"Processing ONRC dataset: {args.input}")
    print(f"Output: {args.output}")
    process(args.input, args.output)


if __name__ == '__main__':
    main()
