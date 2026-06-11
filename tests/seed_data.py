import os
import requests

URL = os.environ.get("VITE_SUPABASE_URL", "https://your-project.supabase.co") + "/rest/v1"
SK = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
H = {"apikey": SK, "Authorization": "Bearer " + SK, "Content-Type": "application/json", "Prefer": "return=representation"}
DID = "6ff84664-e770-483c-a1aa-91c75028f7e4"
UID = "be00435d-3847-4c59-9695-3bab48ceb77e"

C1 = "b912012e-1e2c-4704-bea6-db7febbd7cc0"
C2 = "f484b6b8-d85b-43b6-beb5-ca650f0719fa"
C3 = "0699b180-3f27-4c14-aa6d-0d12f03df40d"
C4 = "beb7bda8-e863-4fba-99f1-1970ab4e6cd9"
C5 = "3fa833c5-8645-453e-877c-5e9dafe6aff1"
C6 = "501cbf78-1a8a-4af3-8186-ff609765730e"
C7 = "b70ef189-45b4-46f3-96b9-0acf3f928554"
C8 = "c599b8c9-eb62-4f5b-98f6-6c9d0fefe40d"

def post(table, data):
    r = requests.post(URL + "/" + table, headers=H, json=data)
    if r.status_code in (200, 201):
        res = r.json()
        if isinstance(res, list) and len(res) > 0:
            return res[0]["id"]
        return "ok"
    else:
        print("  ERR " + table + ": " + r.text[:200])
        return None

# === CARS ===
print("=== Creating cars ===")
cars = [
    {"dealership_id": DID, "make": "BMW", "model": "320d", "year": 2024, "vin": "WBA1234567TEST001", "stock_number": "S001", "list_price": 35000, "vehicle_condition": "used", "status": "available", "itp_expiry_date": "2026-03-10", "rca_expiry_date": "2026-03-25"},
    {"dealership_id": DID, "make": "Mercedes-Benz", "model": "Clasa E", "year": 2023, "vin": "WDB1234567TEST002", "stock_number": "S002", "list_price": 48000, "vehicle_condition": "used", "status": "available"},
    {"dealership_id": DID, "make": "Audi", "model": "A4", "year": 2024, "vin": "WAU1234567TEST003", "stock_number": "S003", "list_price": 42000, "vehicle_condition": "used", "status": "reserved"},
    {"dealership_id": DID, "make": "Volkswagen", "model": "Tiguan", "year": 2025, "vin": "WVW1234567TEST004", "stock_number": "S004", "list_price": 38000, "vehicle_condition": "new", "status": "available"},
    {"dealership_id": DID, "make": "Toyota", "model": "RAV4", "year": 2024, "vin": "JTM1234567TEST005", "stock_number": "S005", "list_price": 36000, "vehicle_condition": "used", "status": "available"},
    {"dealership_id": DID, "make": "Skoda", "model": "Octavia", "year": 2024, "vin": "TMB1234567TEST006", "stock_number": "S006", "list_price": 28000, "vehicle_condition": "used", "status": "sold"},
    {"dealership_id": DID, "make": "Ford", "model": "Focus", "year": 2023, "vin": "WF01234567TEST007", "stock_number": "S007", "list_price": 22000, "vehicle_condition": "used", "status": "available", "itp_expiry_date": "2026-02-28", "rca_expiry_date": "2026-03-05"},
]
car_ids = []
for c in cars:
    cid = post("cars", [c])
    car_ids.append(cid)
    tag = cid[:12] if cid else "FAIL"
    print("  %s %s -> %s" % (c["make"], c["model"], tag))

CAR1, CAR2, CAR3, CAR4, CAR5, CAR6, CAR7 = car_ids

# === TEST DRIVES ===
print("\n=== Creating test drives ===")
tds = [
    {"dealership_id": DID, "customer_id": C3, "car_id": CAR2, "contract_number": "TD-001", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-02T10:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C1, "car_id": CAR1, "contract_number": "TD-002", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-03T09:30:00+02:00"},
    {"dealership_id": DID, "customer_id": C7, "car_id": CAR4, "contract_number": "TD-003", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-04T12:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C2, "car_id": CAR4, "contract_number": "TD-004", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-04T10:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C5, "car_id": CAR5, "contract_number": "TD-005", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-05T14:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C4, "car_id": CAR3, "contract_number": "TD-006", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-06T10:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C6, "car_id": CAR2, "contract_number": "TD-007", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-07T15:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C8, "car_id": CAR2, "contract_number": "TD-008", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-10T09:00:00+02:00"},
    {"dealership_id": DID, "customer_id": C1, "car_id": CAR5, "contract_number": "TD-009", "document_type": "test_drive", "sale_price": 0, "status": "draft", "test_drive_date": "2026-03-15T10:30:00+02:00"},
    {"dealership_id": DID, "customer_id": C2, "car_id": CAR2, "contract_number": "TD-010", "document_type": "test_drive", "sale_price": 0, "status": "signed", "test_drive_date": "2026-03-18T14:30:00+02:00"},
]
for td in tds:
    r = post("contracts", [td])
    tag = "OK" if r else "FAIL"
    print("  %s %s -> %s" % (td["contract_number"], td["test_drive_date"][:10], tag))

# === SIGNED SALES ===
print("\n=== Creating signed contracts ===")
sales = [
    {"dealership_id": DID, "customer_id": C3, "car_id": CAR6, "contract_number": "CVC-001", "document_type": "cvc_cadru", "sale_price": 27500, "status": "signed", "signed_date": "2026-03-01", "payment_method": "bank_transfer"},
    {"dealership_id": DID, "customer_id": C1, "car_id": CAR3, "contract_number": "CVC-002", "document_type": "cvc_cadru", "sale_price": 41000, "status": "signed", "signed_date": "2026-03-04", "payment_method": "financing"},
    {"dealership_id": DID, "customer_id": C5, "car_id": CAR7, "contract_number": "CVC-003", "document_type": "cvc_cadru", "sale_price": 21500, "status": "signed", "signed_date": "2026-03-08", "payment_method": "cash"},
]
for s in sales:
    r = post("contracts", [s])
    tag = "OK" if r else "FAIL"
    print("  %s %s -> %s" % (s["contract_number"], s["signed_date"], tag))

# === TASKS ===
print("\n=== Creating tasks ===")
tasks = [
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Verificare ITP BMW 320d", "due_date": "2026-03-05T09:00:00+02:00", "task_type": "inspection", "status": "pending", "priority": "high"},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Livrare Skoda Octavia", "due_date": "2026-03-03T14:00:00+02:00", "task_type": "delivery", "status": "in_progress", "priority": "high", "related_customer_id": C3, "related_car_id": CAR6},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Fotografiere VW Tiguan", "due_date": "2026-03-04T10:00:00+02:00", "task_type": "documentation", "status": "pending", "priority": "medium", "related_car_id": CAR4},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Reinnoire RCA Ford Focus", "due_date": "2026-03-04T11:00:00+02:00", "task_type": "other", "status": "pending", "priority": "high", "related_car_id": CAR7},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Follow-up Ion Popescu", "due_date": "2026-03-05T10:00:00+02:00", "task_type": "follow_up", "status": "pending", "priority": "medium", "related_customer_id": C1},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Follow-up Security Plus", "due_date": "2026-03-07T11:00:00+02:00", "task_type": "follow_up", "status": "pending", "priority": "medium", "related_customer_id": C5},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Pregatire contract Maria", "due_date": "2026-03-10T09:00:00+02:00", "task_type": "documentation", "status": "pending", "priority": "high", "related_customer_id": C2, "related_car_id": CAR4},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Follow-up Diana Florescu", "due_date": "2026-03-12T14:00:00+02:00", "task_type": "follow_up", "status": "pending", "priority": "low", "related_customer_id": C6, "related_car_id": CAR5},
    {"dealership_id": DID, "assigned_to": UID, "created_by": UID, "title": "Actualizare preturi site", "due_date": "2026-03-06T09:00:00+02:00", "task_type": "other", "status": "pending", "priority": "low"},
]
for t in tasks:
    r = post("tasks", [t])
    tag = "OK" if r else "FAIL"
    print("  %s -> %s" % (t["title"][:35], tag))

print("\n=== ALL TEST DATA CREATED ===")
