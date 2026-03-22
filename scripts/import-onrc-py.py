#!/usr/bin/env python3
"""
Import clean ONRC CSV into Supabase PostgreSQL using COPY command.
Much faster than REST API — handles 4M rows in minutes.

Usage:
  python scripts/import-onrc-py.py "postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres"

Or with env var:
  export SUPABASE_DB_URL="postgresql://..."
  python scripts/import-onrc-py.py
"""

import sys
import os
import psycopg2

def main():
    # Get connection string
    db_url = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('SUPABASE_DB_URL')
    if not db_url:
        print("Usage: python import-onrc-py.py <connection_string>")
        print("  Or set SUPABASE_DB_URL environment variable")
        sys.exit(1)

    csv_path = os.path.join(os.path.dirname(__file__), '..', 'tmp-onrc', 'onrc_clean.csv')
    csv_path = os.path.abspath(csv_path)

    if not os.path.exists(csv_path):
        print(f"Error: {csv_path} not found. Run process-onrc.py first.")
        sys.exit(1)

    print(f"Connecting to database...")
    # URL-encode password to handle special characters
    import urllib.parse
    conn = psycopg2.connect(db_url)
    cur = conn.cursor()

    try:
        # Truncate existing data
        print("Truncating onrc_companies...")
        cur.execute("TRUNCATE TABLE onrc_companies;")
        conn.commit()

        # Use COPY for fast bulk import
        print(f"Importing from {csv_path}...")
        with open(csv_path, 'r', encoding='utf-8') as f:
            # Skip header
            next(f)
            cur.copy_expert(
                "COPY onrc_companies (cui, denumire, cod_inmatriculare, judet, localitate, strada, numar, bloc, cod_postal, sector, completare) FROM STDIN WITH (FORMAT csv)",
                f
            )

        conn.commit()

        # Count rows
        cur.execute("SELECT COUNT(*) FROM onrc_companies;")
        count = cur.fetchone()[0]
        print(f"\nDone! Imported {count:,} rows into onrc_companies.")

    except Exception as e:
        conn.rollback()
        print(f"Error: {e}")
        sys.exit(1)
    finally:
        cur.close()
        conn.close()


if __name__ == '__main__':
    main()
