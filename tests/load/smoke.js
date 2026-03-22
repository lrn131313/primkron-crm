import { check, sleep } from 'k6';
import http from 'k6/http';
import { Rate, Trend } from 'k6/metrics';
import {
  DEALERSHIP_ID,
  restUrl,
  rpcUrl,
  SUPABASE_KEY,
  SUPABASE_URL,
  supabaseHeaders,
  TEST_EMAIL,
  TEST_PASSWORD,
  THRESHOLDS,
} from './config.js';

// Custom metrics
const loginDuration = new Trend('login_duration', true);
const dashboardDuration = new Trend('dashboard_stats_duration', true);
const carsListDuration = new Trend('cars_list_duration', true);
const customersListDuration = new Trend('customers_list_duration', true);
const errorRate = new Rate('errors');

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    ...THRESHOLDS,
    login_duration: ['p(95)<1000'],
    cars_list_duration: ['p(95)<500'],
    customers_list_duration: ['p(95)<500'],
    errors: ['rate<0.01'],
  },
};

// ─── Setup: authenticate once and share the token ────────────────────────────
export function setup() {
  if (!SUPABASE_KEY) {
    console.error('SUPABASE_KEY is required. Pass --env SUPABASE_KEY=...');
    return { token: null };
  }
  if (!TEST_EMAIL || !TEST_PASSWORD) {
    console.error('TEST_EMAIL and TEST_PASSWORD are required.');
    return { token: null };
  }

  const loginRes = http.post(
    `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' } }
  );

  const body = JSON.parse(loginRes.body);
  if (loginRes.status !== 200 || !body.access_token) {
    console.error(`Login failed: ${loginRes.status} — ${loginRes.body}`);
    return { token: null };
  }

  console.log(`Setup: logged in as ${TEST_EMAIL}`);
  return { token: body.access_token };
}

// ─── Default function: each VU iteration ─────────────────────────────────────
export default function (data) {
  if (!data.token) {
    errorRate.add(true);
    sleep(1);
    return;
  }

  const headers = supabaseHeaders(data.token);
  const dealershipFilter = DEALERSHIP_ID ? `dealership_id=eq.${DEALERSHIP_ID}&` : '';

  // 1. Login (re-auth to measure endpoint latency under load)
  const loginStart = Date.now();
  const loginRes = http.post(
    `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' } }
  );
  loginDuration.add(Date.now() - loginStart);
  check(loginRes, { 'login status 200': (r) => r.status === 200 });
  errorRate.add(loginRes.status !== 200);

  sleep(0.5);

  // 2. Dashboard stats (RPC)
  const statsStart = Date.now();
  const statsRes = http.post(
    rpcUrl('get_dealership_stats'),
    JSON.stringify({ p_dealership_id: DEALERSHIP_ID }),
    { headers }
  );
  dashboardDuration.add(Date.now() - statsStart);
  check(statsRes, { 'dashboard stats 200': (r) => r.status === 200 });
  errorRate.add(statsRes.status !== 200);

  sleep(0.3);

  // 3. Cars list
  const carsStart = Date.now();
  const carsRes = http.get(
    restUrl(
      'cars',
      `${dealershipFilter}deleted_at=is.null&select=id,make,model,year,status,list_price,mileage,fuel_type,primary_image_url&order=created_at.desc&limit=50`
    ),
    { headers }
  );
  carsListDuration.add(Date.now() - carsStart);
  check(carsRes, {
    'cars list 200': (r) => r.status === 200,
    'cars returns array': (r) => {
      try {
        return Array.isArray(JSON.parse(r.body));
      } catch {
        return false;
      }
    },
  });
  errorRate.add(carsRes.status !== 200);

  sleep(0.3);

  // 4. Customers list
  const custStart = Date.now();
  const custRes = http.get(
    restUrl(
      'customers',
      `${dealershipFilter}deleted_at=is.null&select=id,first_name,last_name,email,phone,customer_type,lead_status&order=created_at.desc&limit=50`
    ),
    { headers }
  );
  customersListDuration.add(Date.now() - custStart);
  check(custRes, {
    'customers list 200': (r) => r.status === 200,
    'customers returns array': (r) => {
      try {
        return Array.isArray(JSON.parse(r.body));
      } catch {
        return false;
      }
    },
  });
  errorRate.add(custRes.status !== 200);

  sleep(0.5);
}
