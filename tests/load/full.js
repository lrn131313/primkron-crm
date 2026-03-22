import { check, group, sleep } from 'k6';
import http from 'k6/http';
import { Counter, Rate, Trend } from 'k6/metrics';
import {
  DEALERSHIP_ID,
  restUrl,
  rpcUrl,
  SUPABASE_KEY,
  SUPABASE_URL,
  supabaseHeaders,
  TEST_EMAIL,
  TEST_PASSWORD,
} from './config.js';

// ─── Custom metrics ──────────────────────────────────────────────────────────
const errorRate = new Rate('errors');
const createdEntities = new Counter('created_entities');

const authDuration = new Trend('auth_duration', true);
const carsListDuration = new Trend('cars_list_duration', true);
const customersListDuration = new Trend('customers_list_duration', true);
const pipelineDuration = new Trend('pipeline_duration', true);
const contractsDuration = new Trend('contracts_duration', true);
const serviceOrdersDuration = new Trend('service_orders_duration', true);
const tasksDuration = new Trend('tasks_duration', true);
const reportsDuration = new Trend('reports_duration', true);
const notificationsDuration = new Trend('notifications_duration', true);

// ─── Options ─────────────────────────────────────────────────────────────────
export const options = {
  stages: [
    { duration: '1m', target: 10 },
    { duration: '2m', target: 50 },
    { duration: '1m', target: 50 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<2000'],
    http_req_failed: ['rate<0.01'],
    errors: ['rate<0.05'],
    auth_duration: ['p(95)<1500'],
    reports_duration: ['p(95)<2000'],
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function dealerFilter() {
  return DEALERSHIP_ID ? `dealership_id=eq.${DEALERSHIP_ID}&` : '';
}

function randomId() {
  // k6 doesn't have crypto.randomUUID — build a simple pseudo UUID
  const s = () => Math.random().toString(36).substring(2, 10);
  return `${s()}-${s()}-${s()}`;
}

function timed(metricTrend, fn) {
  const start = Date.now();
  const res = fn();
  metricTrend.add(Date.now() - start);
  return res;
}

function expectOk(res, label) {
  const ok = check(res, { [`${label} ok`]: (r) => r.status >= 200 && r.status < 300 });
  errorRate.add(!ok);
  return ok;
}

// ─── Setup ───────────────────────────────────────────────────────────────────
export function setup() {
  if (!SUPABASE_KEY || !TEST_EMAIL || !TEST_PASSWORD || !DEALERSHIP_ID) {
    console.error('Required env vars: SUPABASE_KEY, TEST_EMAIL, TEST_PASSWORD, DEALERSHIP_ID');
    return {};
  }

  const loginRes = http.post(
    `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' } }
  );

  const body = JSON.parse(loginRes.body);
  if (loginRes.status !== 200 || !body.access_token) {
    console.error(`Setup login failed: ${loginRes.status}`);
    return {};
  }

  // Fetch a valid user profile id for assigned_to / created_by fields
  const profileRes = http.get(
    restUrl('profiles', `dealership_id=eq.${DEALERSHIP_ID}&select=id&limit=1`),
    { headers: supabaseHeaders(body.access_token) }
  );
  const profiles = JSON.parse(profileRes.body);
  const userId = profiles.length > 0 ? profiles[0].id : body.user.id;

  // Fetch a valid car ID for relational inserts
  const carRes = http.get(
    restUrl('cars', `dealership_id=eq.${DEALERSHIP_ID}&deleted_at=is.null&select=id&limit=1`),
    { headers: supabaseHeaders(body.access_token) }
  );
  const cars = JSON.parse(carRes.body);
  const carId = cars.length > 0 ? cars[0].id : null;

  // Fetch a valid customer ID
  const custRes = http.get(
    restUrl('customers', `dealership_id=eq.${DEALERSHIP_ID}&deleted_at=is.null&select=id&limit=1`),
    { headers: supabaseHeaders(body.access_token) }
  );
  const customers = JSON.parse(custRes.body);
  const customerId = customers.length > 0 ? customers[0].id : null;

  console.log(`Setup complete: user=${userId}, car=${carId}, customer=${customerId}`);
  return {
    token: body.access_token,
    userId,
    carId,
    customerId,
  };
}

// ─── Default: full user journey ──────────────────────────────────────────────
export default function (data) {
  if (!data.token) {
    errorRate.add(true);
    sleep(1);
    return;
  }

  const headers = supabaseHeaders(data.token);
  const df = dealerFilter();

  // ── Auth: re-login ────────────────────────────────────────────────────────
  group('Auth', () => {
    const res = timed(authDuration, () =>
      http.post(
        `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
        JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
        { headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' } }
      )
    );
    expectOk(res, 'login');
  });

  sleep(0.3);

  // ── Customers: list, search, create, update ───────────────────────────────
  group('Customers', () => {
    // List
    const listRes = timed(customersListDuration, () =>
      http.get(
        restUrl(
          'customers',
          `${df}deleted_at=is.null&select=id,first_name,last_name,email,phone,customer_type,lead_status,company_name,city&order=created_at.desc&limit=50`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'customers.list');

    // Search (ilike on last_name)
    const searchRes = http.get(
      restUrl(
        'customers',
        `${df}deleted_at=is.null&or=(first_name.ilike.%test%,last_name.ilike.%test%,email.ilike.%test%)&select=id,first_name,last_name&limit=10`
      ),
      { headers }
    );
    expectOk(searchRes, 'customers.search');

    // Create
    const newCust = {
      dealership_id: DEALERSHIP_ID,
      first_name: 'K6',
      last_name: `LoadTest-${randomId().substring(0, 8)}`,
      email: `k6-${randomId().substring(0, 8)}@loadtest.local`,
      phone: `07${Math.floor(10000000 + Math.random() * 89999999)}`,
      city: 'Bucuresti',
      customer_type: 'individual',
      gdpr_consent: true,
      lead_status: 'prospect',
    };
    const createRes = http.post(restUrl('customers'), JSON.stringify(newCust), { headers });
    if (expectOk(createRes, 'customers.create')) {
      createdEntities.add(1);
      const created = JSON.parse(createRes.body);
      const custId = created[0]?.id;

      // Update
      if (custId) {
        const updateRes = http.patch(
          restUrl('customers', `id=eq.${custId}`),
          JSON.stringify({ lead_status: 'contacted', city: 'Cluj-Napoca' }),
          { headers }
        );
        expectOk(updateRes, 'customers.update');

        // Soft-delete (cleanup)
        http.patch(
          restUrl('customers', `id=eq.${custId}`),
          JSON.stringify({ deleted_at: new Date().toISOString() }),
          { headers }
        );
      }
    }
  });

  sleep(0.3);

  // ── Cars: list, search, create ────────────────────────────────────────────
  group('Cars', () => {
    const listRes = timed(carsListDuration, () =>
      http.get(
        restUrl(
          'cars',
          `${df}deleted_at=is.null&select=id,make,model,year,status,list_price,mileage,fuel_type,primary_image_url,stock_number&order=created_at.desc&limit=50`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'cars.list');

    // Search by make
    const searchRes = http.get(
      restUrl(
        'cars',
        `${df}deleted_at=is.null&or=(make.ilike.%BMW%,model.ilike.%BMW%)&select=id,make,model&limit=10`
      ),
      { headers }
    );
    expectOk(searchRes, 'cars.search');

    // Create
    const newCar = {
      dealership_id: DEALERSHIP_ID,
      make: 'K6Test',
      model: 'LoadRunner',
      year: 2024,
      status: 'available',
      vin: `K6${randomId().replace(/-/g, '').substring(0, 15).toUpperCase()}`,
      stock_number: `K6-${Math.floor(Math.random() * 99999)}`,
      fuel_type: 'benzina',
      mileage: 15000,
      list_price: 25000,
      added_by: data.userId,
    };
    const createRes = http.post(restUrl('cars'), JSON.stringify(newCar), { headers });
    if (expectOk(createRes, 'cars.create')) {
      createdEntities.add(1);
      const created = JSON.parse(createRes.body);
      const carId = created[0]?.id;
      // Soft-delete (cleanup)
      if (carId) {
        http.patch(
          restUrl('cars', `id=eq.${carId}`),
          JSON.stringify({ deleted_at: new Date().toISOString() }),
          { headers }
        );
      }
    }
  });

  sleep(0.3);

  // ── Pipeline: list, create deal, update stage ─────────────────────────────
  group('Pipeline', () => {
    const listRes = timed(pipelineDuration, () =>
      http.get(
        restUrl(
          'sales_pipeline',
          `${df}select=id,deal_name,stage,priority,expected_price,customer_id,car_id,assigned_to,created_at&order=created_at.desc&limit=50`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'pipeline.list');

    if (data.customerId) {
      const newDeal = {
        dealership_id: DEALERSHIP_ID,
        deal_name: `K6-Deal-${randomId().substring(0, 8)}`,
        customer_id: data.customerId,
        assigned_to: data.userId,
        stage: 'contact_initial',
        priority: 'medium',
        expected_price: 20000,
        source: 'website',
      };
      const createRes = http.post(restUrl('sales_pipeline'), JSON.stringify(newDeal), { headers });
      if (expectOk(createRes, 'pipeline.create')) {
        createdEntities.add(1);
        const created = JSON.parse(createRes.body);
        const dealId = created[0]?.id;

        // Update stage
        if (dealId) {
          const updateRes = http.patch(
            restUrl('sales_pipeline', `id=eq.${dealId}`),
            JSON.stringify({ stage: 'evaluare', stage_changed_at: new Date().toISOString() }),
            { headers }
          );
          expectOk(updateRes, 'pipeline.updateStage');

          // Cleanup
          http.delete(restUrl('sales_pipeline', `id=eq.${dealId}`), { headers });
        }
      }
    }
  });

  sleep(0.3);

  // ── Test Drives: list (via RPC), create ───────────────────────────────────
  group('TestDrives', () => {
    // List via search RPC
    const searchRes = http.post(
      rpcUrl('search_test_drives'),
      JSON.stringify({
        p_dealership_id: DEALERSHIP_ID,
        p_limit: 20,
        p_offset: 0,
      }),
      { headers }
    );
    expectOk(searchRes, 'testDrives.search');

    // KPIs
    const kpiRes = http.post(
      rpcUrl('get_test_drive_kpis'),
      JSON.stringify({ p_dealership_id: DEALERSHIP_ID }),
      { headers }
    );
    expectOk(kpiRes, 'testDrives.kpis');
  });

  sleep(0.3);

  // ── Contracts: list ───────────────────────────────────────────────────────
  group('Contracts', () => {
    const listRes = timed(contractsDuration, () =>
      http.get(
        restUrl(
          'contracts',
          `${df}select=id,contract_number,document_type,status,sale_price,signed_date,customer_id,car_id,created_at&order=created_at.desc&limit=50`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'contracts.list');
  });

  sleep(0.3);

  // ── Service Orders: list, create ──────────────────────────────────────────
  group('ServiceOrders', () => {
    const listRes = timed(serviceOrdersDuration, () =>
      http.get(
        restUrl(
          'service_orders',
          `${df}select=id,order_number,status,priority,reception_date,total_amount,car_id,mechanic_text&order=created_at.desc&limit=50`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'service.list');

    // Service stats RPC
    const statsRes = http.post(
      rpcUrl('get_service_stats'),
      JSON.stringify({ p_dealership_id: DEALERSHIP_ID }),
      { headers }
    );
    expectOk(statsRes, 'service.stats');

    // Create (only if we have a car)
    if (data.carId) {
      const newOrder = {
        dealership_id: DEALERSHIP_ID,
        car_id: data.carId,
        created_by: data.userId,
        order_number: `K6-SRV-${Math.floor(Math.random() * 99999)}`,
        status: 'receptie',
        priority: 'normal',
        reception_date: new Date().toISOString().split('T')[0],
        client_request: 'K6 load test — revizie generala',
        currency: 'RON',
        labor_total: 0,
        parts_total: 0,
        total_amount: 0,
      };
      const createRes = http.post(restUrl('service_orders'), JSON.stringify(newOrder), { headers });
      if (expectOk(createRes, 'service.create')) {
        createdEntities.add(1);
        const created = JSON.parse(createRes.body);
        const orderId = created[0]?.id;
        // Cleanup
        if (orderId) {
          http.delete(restUrl('service_orders', `id=eq.${orderId}`), { headers });
        }
      }
    }
  });

  sleep(0.3);

  // ── Tasks: list, create, complete ─────────────────────────────────────────
  group('Tasks', () => {
    const listRes = timed(tasksDuration, () =>
      http.get(
        restUrl(
          'tasks',
          `${df}select=id,title,status,priority,task_type,due_date,assigned_to,created_at&order=created_at.desc&limit=50`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'tasks.list');

    // Overdue tasks RPC
    const overdueRes = http.post(
      rpcUrl('get_overdue_tasks'),
      JSON.stringify({ p_dealership_id: DEALERSHIP_ID }),
      { headers }
    );
    expectOk(overdueRes, 'tasks.overdue');

    // Create
    const newTask = {
      dealership_id: DEALERSHIP_ID,
      title: `K6-Task-${randomId().substring(0, 8)}`,
      assigned_to: data.userId,
      created_by: data.userId,
      status: 'nou',
      priority: 'normal',
      task_type: 'administrativ',
      due_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    };
    const createRes = http.post(restUrl('tasks'), JSON.stringify(newTask), { headers });
    if (expectOk(createRes, 'tasks.create')) {
      createdEntities.add(1);
      const created = JSON.parse(createRes.body);
      const taskId = created[0]?.id;

      if (taskId) {
        // Complete
        const completeRes = http.patch(
          restUrl('tasks', `id=eq.${taskId}`),
          JSON.stringify({ status: 'finalizat', completed_at: new Date().toISOString() }),
          { headers }
        );
        expectOk(completeRes, 'tasks.complete');

        // Cleanup
        http.delete(restUrl('tasks', `id=eq.${taskId}`), { headers });
      }
    }
  });

  sleep(0.3);

  // ── Calendar events (contracts with test_drive_date) ──────────────────────
  group('Calendar', () => {
    const calRes = http.get(
      restUrl(
        'contracts',
        `${df}document_type=eq.test_drive&test_drive_date=not.is.null&select=id,contract_number,test_drive_date,status,customer_id,car_id&order=test_drive_date.desc&limit=30`
      ),
      { headers }
    );
    expectOk(calRes, 'calendar.testDrives');

    // Also fetch tasks with due_date (calendar events)
    const taskCalRes = http.get(
      restUrl(
        'tasks',
        `${df}due_date=not.is.null&select=id,title,due_date,status,task_type&order=due_date.asc&limit=30`
      ),
      { headers }
    );
    expectOk(taskCalRes, 'calendar.tasks');
  });

  sleep(0.3);

  // ── Reports (heavy queries) ───────────────────────────────────────────────
  group('Reports', () => {
    // Dashboard stats
    const statsRes = timed(reportsDuration, () =>
      http.post(
        rpcUrl('get_dealership_stats'),
        JSON.stringify({ p_dealership_id: DEALERSHIP_ID }),
        { headers }
      )
    );
    expectOk(statsRes, 'reports.dashboardStats');

    // Monthly sales
    const salesRes = timed(reportsDuration, () =>
      http.post(rpcUrl('get_monthly_sales'), JSON.stringify({ p_dealership_id: DEALERSHIP_ID }), {
        headers,
      })
    );
    expectOk(salesRes, 'reports.monthlySales');

    // Top brands sold
    const brandsRes = timed(reportsDuration, () =>
      http.post(rpcUrl('get_top_brands_sold'), JSON.stringify({ p_dealership_id: DEALERSHIP_ID }), {
        headers,
      })
    );
    expectOk(brandsRes, 'reports.topBrands');

    // Stale inventory
    const staleRes = timed(reportsDuration, () =>
      http.post(
        rpcUrl('get_stale_inventory'),
        JSON.stringify({ p_dealership_id: DEALERSHIP_ID, p_days: 60 }),
        { headers }
      )
    );
    expectOk(staleRes, 'reports.staleInventory');

    // ITP/RCA expiring
    const itpRes = timed(reportsDuration, () =>
      http.post(rpcUrl('check_itp_rca_expiring'), '{}', { headers })
    );
    expectOk(itpRes, 'reports.itpRcaExpiring');
  });

  sleep(0.3);

  // ── Notifications: fetch, mark read ───────────────────────────────────────
  group('Notifications', () => {
    const listRes = timed(notificationsDuration, () =>
      http.get(
        restUrl(
          'notifications',
          `${df}select=id,type,title,message,read,created_at&order=created_at.desc&limit=20`
        ),
        { headers }
      )
    );
    expectOk(listRes, 'notifications.list');

    // Mark first unread as read (if any)
    if (listRes.status === 200) {
      try {
        const notifs = JSON.parse(listRes.body);
        const unread = notifs.find((n) => !n.read);
        if (unread) {
          const markRes = http.patch(
            restUrl('notifications', `id=eq.${unread.id}`),
            JSON.stringify({ read: true }),
            { headers }
          );
          expectOk(markRes, 'notifications.markRead');
        }
      } catch (_) {
        // ignore parse errors
      }
    }
  });

  sleep(0.3);

  // ── Settings: read dealership + profiles ──────────────────────────────────
  group('Settings', () => {
    const dealershipRes = http.get(
      restUrl(
        'dealerships',
        `id=eq.${DEALERSHIP_ID}&select=id,name,address,phone,email,logo_url,cui,reg_com`
      ),
      { headers }
    );
    expectOk(dealershipRes, 'settings.dealership');

    const profilesRes = http.get(
      restUrl(
        'profiles',
        `dealership_id=eq.${DEALERSHIP_ID}&select=id,first_name,last_name,email,role,avatar_url&order=created_at.asc`
      ),
      { headers }
    );
    expectOk(profilesRes, 'settings.profiles');

    const seriesRes = http.get(
      restUrl(
        'document_series',
        `dealership_id=eq.${DEALERSHIP_ID}&select=id,series_type,prefix,current_number`
      ),
      { headers }
    );
    expectOk(seriesRes, 'settings.documentSeries');
  });

  sleep(0.5);
}

// ─── Teardown ────────────────────────────────────────────────────────────────
export function teardown(data) {
  if (!data.token) return;

  // Clean up any remaining K6 test entities (belt and suspenders)
  const headers = supabaseHeaders(data.token);
  const df = dealerFilter();

  // Soft-delete K6 customers
  http.patch(
    restUrl('customers', `${df}last_name=like.K6LoadTest*&deleted_at=is.null`),
    JSON.stringify({ deleted_at: new Date().toISOString() }),
    { headers }
  );

  // Soft-delete K6 cars
  http.patch(
    restUrl('cars', `${df}make=eq.K6Test&deleted_at=is.null`),
    JSON.stringify({ deleted_at: new Date().toISOString() }),
    { headers }
  );

  // Delete K6 tasks
  http.delete(restUrl('tasks', `${df}title=like.K6-Task*`), { headers });

  // Delete K6 pipeline deals
  http.delete(restUrl('sales_pipeline', `${df}deal_name=like.K6-Deal*`), { headers });

  // Delete K6 service orders
  http.delete(restUrl('service_orders', `${df}order_number=like.K6-SRV*`), { headers });

  console.log('Teardown: cleaned up K6 test data');
}
