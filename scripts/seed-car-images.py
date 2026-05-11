#!/usr/bin/env python3
"""
seed-car-images.py — Fetch car photos from Wikimedia Commons (via Wikipedia REST
summary API) for any car in `public.cars` that doesn't have a `primary_image_url`,
upload to Supabase Storage `car_images` bucket, insert `car_images` row + set
`cars.primary_image_url`.

WHEN TO USE: bulk seeding with realistic photos for QA/demo accounts where you'd
otherwise stare at empty placeholders. Pictures are CC-licensed from Commons.
DO NOT use for production listings — manufacturer press photos are preferred there.

USAGE:
  # Default: all cars in your dealership without an image
  python3 scripts/seed-car-images.py

  # Limit to specific stock-number prefix (e.g. only the SEED-* test data)
  python3 scripts/seed-car-images.py --stock-prefix SEED-

  # Override dealership (defaults to value from --dealership flag or env)
  python3 scripts/seed-car-images.py --dealership 9232710b-4085-4ded-bae7-b5c77d4c4dff

REQUIRED ENV (sourced from .env.local):
  VITE_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

OPTIONAL: extend WIKI_MAP below with stock_number → [article candidates] entries
when auto-mapping (`Make_Model`) doesn't resolve to the right Wikipedia article.

WIKIMEDIA RULES (don't break them, you'll get 429'd hard):
  1. User-Agent must include a real contact (email/URL). Bare scripts get blocked.
  2. Rate-limit: keep ≥2-3 seconds between requests. We default to 3s.
  3. Prefer `thumbnail` (800px upgrade) over `originalimage` (multi-MB) — saves
     bandwidth on both sides + your storage bill.
  4. Set a static cache header if you re-run this often (we don't bother — the
     script skips cars that already have `primary_image_url`).
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

# Per-stock article overrides — extend when a car's make+model doesn't map to
# the Wikipedia article title. Format: stock_number → list of candidate titles
# (tried in order; first hit with thumbnail wins).
WIKI_MAP = {
    # SEED-* fixtures (May 2026 seed):
    'SEED-AVL-001': ['Audi_A6'],
    'SEED-AVL-002': ['BMW_5_Series_(G60)', 'BMW_5_Series'],
    'SEED-AVL-003': ['Mercedes-Benz_GLE-Class'],
    'SEED-AVL-004': ['Renault_Mégane_E-Tech', 'Renault_Mégane'],
    'SEED-AVL-005': ['Nissan_Qashqai'],
    'SEED-RSV-001': ['Tesla_Model_S'],
    'SEED-RSV-002': ['Porsche_Macan'],
    'SEED-RSV-003': ['Volkswagen_ID.4'],
    'SEED-SLD-001': ['Lexus_NX'],
    'SEED-SLD-002': ['Hyundai_Ioniq_6'],
    'SEED-SLD-003': ['Kia_EV6'],
    'SEED-SLD-004': ['Škoda_Kodiaq', 'Skoda_Kodiaq'],
    'SEED-SLD-005': ['Ford_Kuga'],
    'SEED-SLD-006': ['Subaru_Outback'],
    'SEED-SLD-007': ['Smart_1', 'Smart_#1'],
    'SEED-SLD-008': ['Alfa_Romeo_Tonale'],
    'SEED-TRA-001': ['Peugeot_408'],
    'SEED-TRA-002': ['Citroën_C5_Aircross', 'Citroen_C5_Aircross'],
    'SEED-CMP-001': ['Mazda_CX-60'],
    'SEED-CMP-002': ['Mini_Cooper_SE', 'Mini_Hatch'],
}

# Wikimedia requires a UA with a real contact (email or URL). Update if you
# fork this project — keep the format `<App>/<version> (<URL>; <email>) <client>`.
UA = 'PrimkronCRM-seed/1.0 (https://primkron.ro; stanoiloren20@gmail.com) python-urllib'

# Seconds between Wikipedia API + image download calls. Wikimedia's robot
# policy (https://w.wiki/4wJS) cooks bulk fetchers below this threshold.
RATE_DELAY = 3.0

# Skip uploading anything larger than this (Wikimedia originals can hit 10+ MB).
# 800px thumbnails are typically 80-200KB.
MAX_BYTES = 2 * 1024 * 1024


# ─── HTTP helpers (stdlib only — no extra deps to install) ───────────────────

def _http_json(url, method='GET', data=None, headers=None):
    h = {'User-Agent': UA}
    if headers:
        h.update(headers)
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        h.setdefault('Content-Type', 'application/json')
    req = urllib.request.Request(url, data=body, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def _http_get_bytes(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


# ─── Wikipedia ────────────────────────────────────────────────────────────────

def _slugify_make_model(make, model):
    """Build a guessed Wikipedia article title from `Make` + `Model`.

    Strips the trim/variant tail (e.g. "A6 50 TDI" → "A6") because Wikipedia
    articles are usually generation-level, not trim-level. Returns one candidate.
    """
    first_model_word = model.split()[0] if model else ''
    title = f'{make.strip()}_{first_model_word.strip()}'.replace(' ', '_')
    return title


def fetch_wiki_image(candidates):
    """Try each candidate article title; return (800px_url, mime) of first hit
    with a thumbnail or originalimage. Returns (None, None) on full miss."""
    for title in candidates:
        api = f'https://en.wikipedia.org/api/rest_v1/page/summary/{urllib.parse.quote(title, safe="")}'
        code, data = _http_json(api)
        if code != 200 or not isinstance(data, dict):
            print(f'    miss [{code}] {title}')
            continue
        # Prefer thumbnail; upgrade to 800px width when possible.
        for key in ('thumbnail', 'originalimage'):
            img = data.get(key)
            if img and img.get('source'):
                url = img['source']
                # Wikimedia thumbs use /<width>px-<filename>. Bump to 800px for
                # sharper card thumbnails without going full-original (multi-MB).
                upgraded = url
                for w in ('220', '330', '440', '500', '640'):
                    upgraded = upgraded.replace(f'/{w}px-', '/800px-')
                low = upgraded.lower()
                mime = ('image/jpeg' if low.endswith(('.jpg', '.jpeg'))
                        else 'image/png' if low.endswith('.png')
                        else 'image/webp' if low.endswith('.webp')
                        else 'image/jpeg')
                print(f'    hit  [{title}] ({key}, 800px)')
                return upgraded, mime
    return None, None


# ─── Supabase (REST API + Storage; service_role bypasses RLS) ─────────────────

def _supabase_headers(service_key):
    return {'apikey': service_key, 'Authorization': f'Bearer {service_key}'}


def list_cars_needing_images(base_url, service_key, dealership_id, stock_prefix=None, limit=None):
    params = {
        'select': 'id,stock_number,make,model,primary_image_url',
        'dealership_id': f'eq.{dealership_id}',
        'primary_image_url': 'is.null',
        'deleted_at': 'is.null',
        'order': 'stock_number.asc',
    }
    if stock_prefix:
        params['stock_number'] = f'like.{stock_prefix}%'
    if limit:
        params['limit'] = str(limit)
    url = f'{base_url}/rest/v1/cars?{urllib.parse.urlencode(params)}'
    code, data = _http_json(url, headers=_supabase_headers(service_key))
    if code != 200:
        raise RuntimeError(f'cars select failed: {code} {data}')
    return data


def upload_to_storage(base_url, service_key, path, body, mime):
    url = f'{base_url}/storage/v1/object/car_images/{path}'
    req = urllib.request.Request(url, data=body, method='POST', headers={
        **_supabase_headers(service_key),
        'Content-Type': mime,
        'x-upsert': 'true',
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def insert_car_image_row(base_url, service_key, dealership_id, car_id, public_url):
    url = f'{base_url}/rest/v1/car_images'
    code, data = _http_json(
        url, method='POST',
        data={'dealership_id': dealership_id, 'car_id': car_id, 'image_url': public_url,
              'display_order': 0, 'is_primary': True},
        headers={**_supabase_headers(service_key), 'Prefer': 'return=minimal'},
    )
    return code, data


def update_car_primary_image(base_url, service_key, dealership_id, car_id, public_url):
    url = f'{base_url}/rest/v1/cars?id=eq.{car_id}&dealership_id=eq.{dealership_id}'
    code, data = _http_json(
        url, method='PATCH', data={'primary_image_url': public_url},
        headers={**_supabase_headers(service_key), 'Prefer': 'return=minimal'},
    )
    return code, data


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description='Seed car images from Wikimedia Commons.')
    parser.add_argument('--dealership', help='Dealership UUID (required unless DEALERSHIP_ID env set)')
    parser.add_argument('--stock-prefix', help='Only fetch cars whose stock_number starts with this prefix (e.g. SEED-)')
    parser.add_argument('--limit', type=int, help='Max number of cars to process this run')
    parser.add_argument('--dry-run', action='store_true', help='Resolve Wikipedia URLs but skip download + upload')
    args = parser.parse_args()

    base_url = os.environ.get('VITE_SUPABASE_URL', '').rstrip('/')
    service_key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
    dealership_id = args.dealership or os.environ.get('DEALERSHIP_ID')
    if not base_url or not service_key:
        sys.exit('Missing env: source .env.local first (need VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)')
    if not dealership_id:
        sys.exit('Missing dealership UUID: pass --dealership or set DEALERSHIP_ID env')

    cars = list_cars_needing_images(base_url, service_key, dealership_id,
                                    stock_prefix=args.stock_prefix, limit=args.limit)
    print(f'Cars to process: {len(cars)} (dealership {dealership_id})')

    ok = fail = 0
    for idx, car in enumerate(cars):
        if idx > 0:
            time.sleep(RATE_DELAY)
        stock = car['stock_number']
        print(f"\n[{stock}] {car['make']} {car['model']}")

        # Priority: explicit override map, then auto-derived "Make_Model".
        candidates = WIKI_MAP.get(stock) or [_slugify_make_model(car['make'], car['model'])]
        wiki_url, mime = fetch_wiki_image(candidates)
        if not wiki_url:
            print('    no wiki image found, skip')
            fail += 1
            continue

        if args.dry_run:
            print(f'    [dry-run] would upload: {wiki_url}')
            ok += 1
            continue

        try:
            time.sleep(0.5)  # gentle gap between summary call + download
            body = _http_get_bytes(wiki_url)
        except Exception as e:
            print(f'    download fail: {e}')
            fail += 1
            continue
        if len(body) > MAX_BYTES:
            print(f'    too big ({len(body)//1024} KB > {MAX_BYTES//1024} KB), skip')
            fail += 1
            continue

        ext = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'}.get(mime, '.jpg')
        path = f"{dealership_id}/{car['id']}/{uuid.uuid4()}{ext}"

        code, msg = upload_to_storage(base_url, service_key, path, body, mime)
        if code >= 300:
            print(f'    upload fail [{code}]: {msg}')
            fail += 1
            continue
        public_url = f'{base_url}/storage/v1/object/public/car_images/{path}'

        code, msg = insert_car_image_row(base_url, service_key, dealership_id, car['id'], public_url)
        if code >= 300:
            print(f'    car_images insert fail [{code}]: {msg}')
            fail += 1
            continue

        code, msg = update_car_primary_image(base_url, service_key, dealership_id, car['id'], public_url)
        if code >= 300:
            print(f'    cars update fail [{code}]: {msg}')
            fail += 1
            continue

        print(f'    ✓ uploaded ({len(body)//1024} KB)')
        ok += 1

    print(f'\nDone. OK: {ok}  Fail: {fail}')
    sys.exit(0 if fail == 0 else 1)


if __name__ == '__main__':
    main()
