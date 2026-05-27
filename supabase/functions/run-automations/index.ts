import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
  };
}

interface AutomationRule {
  id: string;
  dealership_id: string;
  name: string;
  is_active: boolean;
  trigger_type: string;
  conditions: Record<string, unknown> | null;
  task_title_template: string;
  task_description_template: string | null;
  due_in_days: number;
  priority: string;
  assign_to_agent: boolean;
  created_by: string | null;
}

interface MatchedEntity {
  title: string;
  description: string | null;
  customer_id: string | null;
  car_id: string | null;
  agent_id: string | null;
}

function interpolate(template: string, vars: Record<string, string | null>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key) => vars[key] ?? '');
}

function addDays(date: Date, days: number): string {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result.toISOString();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Validate authorization — caller must be an authenticated user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Use service_role client for all data operations (bypasses RLS)
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Check if this is a pg_cron call (service_role key) or user call
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      // No body (GET request or empty body)
    }

    // Verify pg_cron calls by checking the bearer token matches service_role key
    const bearerToken = authHeader.replace('Bearer ', '');
    const isCronCall = body?.source === 'pg_cron' && bearerToken === supabaseServiceKey;

    let dealershipId: string;
    let callerId: string | null = null;

    if (isCronCall) {
      // pg_cron call — process ALL dealerships with active rules
      dealershipId = '__all__';
    } else {
      // User call — validate JWT and check role
      const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });

      const token = authHeader.replace('Bearer ', '');
      const { data: claimsData, error: claimsError } = await userClient.auth.getUser(token);

      if (claimsError || !claimsData?.user) {
        return new Response(JSON.stringify({ error: 'Token invalid' }), {
          status: 401,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }

      callerId = claimsData.user.id;

      // Check caller is owner or saas_admin
      const { data: callerRoles, error: roleError } = await admin
        .from('user_roles')
        .select('role')
        .eq('user_id', callerId);

      if (roleError || !callerRoles?.length) {
        return new Response(JSON.stringify({ error: 'Nu s-a putut verifica rolul' }), {
          status: 403,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }

      const roleNames = callerRoles.map((r: { role: string }) => r.role);
      if (!roleNames.includes('owner') && !roleNames.includes('saas_admin')) {
        return new Response(JSON.stringify({ error: 'Doar proprietarii pot rula automațiunile' }), {
          status: 403,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }

      // Get caller's dealership
      const { data: callerProfile } = await admin
        .from('profiles')
        .select('dealership_id')
        .eq('id', callerId)
        .single();

      if (!callerProfile?.dealership_id) {
        return new Response(JSON.stringify({ error: 'Nu s-a găsit dealership-ul' }), {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }

      dealershipId = callerProfile.dealership_id;

      // Plan tier gate (Slice 7 — defense-in-depth Layer 3 on top of RLS + RPC guards).
      // Automations is a Platinum-only module. Cron path (dealershipId === '__all__')
      // applies a per-rule feature check below before each rule's tasks are created.
      const { data: hasFeature, error: featErr } = await admin.rpc('dealership_has_feature', {
        p_dealership_id: dealershipId,
        p_feature_code: 'module.automations',
      });
      if (featErr || !hasFeature) {
        return new Response(
          JSON.stringify({ error: 'feature_not_in_plan', feature: 'module.automations' }),
          {
            status: 403,
            headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
          }
        );
      }
    }
    const now = new Date();

    // Fetch active automation rules
    let rulesQuery = admin.from('automation_rules').select('*').eq('is_active', true);

    if (dealershipId !== '__all__') {
      rulesQuery = rulesQuery.eq('dealership_id', dealershipId);
    }

    const { data: rules, error: rulesError } = await rulesQuery;

    if (rulesError) {
      console.error('Failed to fetch rules:', rulesError);
      return new Response(JSON.stringify({ error: 'Nu s-au putut citi regulile' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    if (!rules || rules.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          tasks_created: 0,
          message: 'Nicio regulă activă.',
        }),
        {
          status: 200,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

    let totalCreated = 0;
    const errors: string[] = [];

    // Track per-dealership counts for accurate reporting
    const perDealershipCounts = new Map<string, { created: number; errors: number }>();
    // Cache dealership owners for cron runs (tasks.created_by and assigned_to are NOT NULL)
    const dealershipOwnerCache = new Map<string, string>();

    async function getDealershipOwner(dId: string): Promise<string | null> {
      if (dealershipOwnerCache.has(dId)) return dealershipOwnerCache.get(dId)!;
      const { data } = await admin
        .from('user_roles')
        .select('user_id, profiles!inner(dealership_id)')
        .eq('role', 'owner')
        .eq('profiles.dealership_id', dId)
        .limit(1)
        .single();
      const ownerId = data?.user_id || null;
      if (ownerId) dealershipOwnerCache.set(dId, ownerId);
      return ownerId;
    }

    // Cache per-dealership feature lookup so the cron path doesn't fire one
    // RPC call per rule. (User path is already gated above; for the cron
    // case, dealershipId === '__all__' and rules can belong to any tenant.)
    const featureCache = new Map<string, boolean>();
    async function dealershipHasAutomations(dId: string): Promise<boolean> {
      if (featureCache.has(dId)) return featureCache.get(dId)!;
      const { data, error } = await admin.rpc('dealership_has_feature', {
        p_dealership_id: dId,
        p_feature_code: 'module.automations',
      });
      const ok = !error && data === true;
      featureCache.set(dId, ok);
      return ok;
    }

    for (const rule of rules as AutomationRule[]) {
      try {
        // Use rule's own dealership_id (critical for multi-dealership cron runs)
        const ruleDealershipId = rule.dealership_id;

        // Plan tier gate (Slice 7) — silently skip rules whose dealership
        // doesn't have module.automations. Happens post-downgrade when
        // legacy rules linger after the subscription drops to Silver/Gold.
        if (!(await dealershipHasAutomations(ruleDealershipId))) {
          continue;
        }

        const matches = await findMatches(admin, rule, ruleDealershipId, now);

        if (!perDealershipCounts.has(ruleDealershipId)) {
          perDealershipCounts.set(ruleDealershipId, { created: 0, errors: 0 });
        }

        // For cron runs, resolve dealership owner as fallback for created_by/assigned_to
        const ownerId = callerId || (await getDealershipOwner(ruleDealershipId));
        if (!ownerId) {
          errors.push(`${rule.name}: nu s-a găsit owner-ul dealership-ului`);
          perDealershipCounts.get(ruleDealershipId)!.errors++;
          continue;
        }

        for (const match of matches) {
          // Determine who to assign
          const assignTo = match.agent_id ?? ownerId;

          const dueDate = addDays(now, Math.abs(rule.due_in_days));

          const priorityMap: Record<string, string> = {
            low: 'low',
            normal: 'medium',
            high: 'high',
            urgent: 'high',
          };

          // Insert with conflict handling via idx_tasks_dedup_pending unique index
          // If a duplicate pending/overdue task exists, the DB constraint silently rejects it
          const { data: newTask, error: insertError } = await admin
            .from('tasks')
            .insert({
              dealership_id: ruleDealershipId,
              title: match.title,
              description: match.description,
              task_type: 'other',
              priority: priorityMap[rule.priority] ?? 'medium',
              status: 'pending',
              created_by: ownerId,
              assigned_to: assignTo,
              related_customer_id: match.customer_id,
              related_car_id: match.car_id,
              due_date: dueDate,
            })
            .select('id')
            .single();

          if (insertError) {
            // 23505 = unique_violation — expected for duplicates, skip silently
            if (insertError.code === '23505') {
              continue;
            }
            console.error(`Task insert error for rule ${rule.name}:`, insertError);
            errors.push(`${rule.name}: ${insertError.message}`);
            perDealershipCounts.get(ruleDealershipId)!.errors++;
          } else {
            if (newTask) {
              await admin.from('task_assignees').insert({ task_id: newTask.id, user_id: assignTo });
            }
            totalCreated++;
            perDealershipCounts.get(ruleDealershipId)!.created++;
          }
        }
      } catch (err) {
        console.error(`Error processing rule ${rule.name}:`, err);
        errors.push(`${rule.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Update last run tracking per dealership with per-dealership counts
    for (const [dId, counts] of perDealershipCounts.entries()) {
      await admin
        .from('dealership_settings')
        .update({
          automations_last_run_at: now.toISOString(),
          automations_last_run_result: { tasks_created: counts.created, errors: counts.errors },
        })
        .eq('dealership_id', dId);
    }

    return new Response(
      JSON.stringify({
        success: true,
        tasks_created: totalCreated,
        rules_processed: rules.length,
        errors: errors.length > 0 ? errors : undefined,
        message:
          totalCreated > 0
            ? `${totalCreated} task-uri create automat.`
            : 'Niciun task nou de creat.',
      }),
      {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(JSON.stringify({ error: 'Eroare internă a serverului' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});

// ---------------------------------------------------------------------------
// Trigger-specific query logic
// ---------------------------------------------------------------------------

async function findMatches(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rule: AutomationRule,
  dealershipId: string,
  now: Date
): Promise<MatchedEntity[]> {
  switch (rule.trigger_type) {
    case 'test_drive_missed':
      return findTestDriveMissed(admin, rule, dealershipId, now);
    case 'payment_overdue':
      return findPaymentOverdue(admin, rule, dealershipId, now);
    case 'itp_expiring':
      return findItpExpiring(admin, rule, dealershipId, now);
    case 'rca_expiring':
      return findRcaExpiring(admin, rule, dealershipId, now);
    case 'customer_birthday':
      return findCustomerBirthday(admin, rule, dealershipId, now);
    default:
      return [];
  }
}

// Test drive missed: test_drive_date in the past and status still 'draft'
async function findTestDriveMissed(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rule: AutomationRule,
  dealershipId: string,
  now: Date
): Promise<MatchedEntity[]> {
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();

  const { data, error } = await admin
    .from('contracts')
    .select(
      'id, customer_id, car_id, test_drive_date, customers(first_name, last_name, company_name, customer_type), cars(make, model, stock_number), created_by'
    )
    .eq('dealership_id', dealershipId)
    .eq('document_type', 'test_drive')
    .eq('status', 'draft')
    .lt('test_drive_date', oneHourAgo);

  if (error) {
    console.error('test_drive_missed query error:', error);
    return [];
  }

  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((row: any) => {
    const customerName = formatCustomerName(row.customers);
    const carLabel = formatCarLabel(row.cars);
    const vars = { customer_name: customerName, car_label: carLabel };

    return {
      title: interpolate(rule.task_title_template, vars),
      description: rule.task_description_template
        ? interpolate(rule.task_description_template, vars)
        : null,
      customer_id: row.customer_id,
      car_id: row.car_id,
      agent_id: rule.assign_to_agent ? row.created_by : null,
    };
  });
}

// Payment overdue: sales with remaining_amount > 0, not delivered/cancelled, older than 30 days
async function findPaymentOverdue(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rule: AutomationRule,
  dealershipId: string,
  now: Date
): Promise<MatchedEntity[]> {
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await admin
    .from('sales')
    .select(
      'id, customer_id, car_id, agent_id, remaining_amount, customers(first_name, last_name, company_name, customer_type), cars(make, model, stock_number)'
    )
    .eq('dealership_id', dealershipId)
    .gt('remaining_amount', 0)
    .not('status', 'in', '("delivered","cancelled")')
    .lt('created_at', thirtyDaysAgo);

  if (error) {
    console.error('payment_overdue query error:', error);
    return [];
  }

  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((row: any) => {
    const customerName = formatCustomerName(row.customers);
    const carLabel = formatCarLabel(row.cars);
    const vars = { customer_name: customerName, car_label: carLabel };

    return {
      title: interpolate(rule.task_title_template, vars),
      description: rule.task_description_template
        ? interpolate(rule.task_description_template, vars)
        : null,
      customer_id: row.customer_id,
      car_id: row.car_id,
      agent_id: rule.assign_to_agent ? row.agent_id : null,
    };
  });
}

// ITP expiring: cars with itp_expiry_date < now + 30 days, not sold
async function findItpExpiring(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rule: AutomationRule,
  dealershipId: string,
  now: Date
): Promise<MatchedEntity[]> {
  const threshold = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await admin
    .from('cars')
    .select('id, make, model, stock_number, itp_expiry_date')
    .eq('dealership_id', dealershipId)
    .neq('status', 'sold')
    .not('itp_expiry_date', 'is', null)
    .lt('itp_expiry_date', threshold);

  if (error) {
    console.error('itp_expiring query error:', error);
    return [];
  }

  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((row: any) => {
    const carLabel = formatCarLabel(row);
    const vars = { car_label: carLabel, customer_name: null };

    return {
      title: interpolate(rule.task_title_template, vars),
      description: rule.task_description_template
        ? interpolate(rule.task_description_template, vars)
        : null,
      customer_id: null,
      car_id: row.id,
      agent_id: null,
    };
  });
}

// RCA expiring: cars with rca_expiry_date < now + 14 days, not sold
async function findRcaExpiring(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rule: AutomationRule,
  dealershipId: string,
  now: Date
): Promise<MatchedEntity[]> {
  const threshold = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await admin
    .from('cars')
    .select('id, make, model, stock_number, rca_expiry_date')
    .eq('dealership_id', dealershipId)
    .neq('status', 'sold')
    .not('rca_expiry_date', 'is', null)
    .lt('rca_expiry_date', threshold);

  if (error) {
    console.error('rca_expiring query error:', error);
    return [];
  }

  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((row: any) => {
    const carLabel = formatCarLabel(row);
    const vars = { car_label: carLabel, customer_name: null };

    return {
      title: interpolate(rule.task_title_template, vars),
      description: rule.task_description_template
        ? interpolate(rule.task_description_template, vars)
        : null,
      customer_id: null,
      car_id: row.id,
      agent_id: null,
    };
  });
}

// Customer birthday: birth_date month/day = today + due_in_days
async function findCustomerBirthday(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rule: AutomationRule,
  dealershipId: string,
  now: Date
): Promise<MatchedEntity[]> {
  // Calculate the target date in Romania timezone (Europe/Bucharest)
  // Edge Functions run in UTC, so we must offset to local dealership time
  const roFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const offsetNow = new Date(roFormatter.format(now));
  offsetNow.setDate(offsetNow.getDate() + Math.abs(rule.due_in_days));
  const targetMonth = offsetNow.getMonth() + 1; // 1-based
  const targetDay = offsetNow.getDate();

  // We need to use an RPC or raw filter since supabase-js doesn't support
  // EXTRACT. Use a workaround: fetch all customers with birth_date set and
  // filter in memory. For large datasets this could be slow, but dealerships
  // typically have < 10k customers.
  const { data, error } = await admin
    .from('customers')
    .select('id, first_name, last_name, company_name, customer_type, birth_date')
    .eq('dealership_id', dealershipId)
    .not('birth_date', 'is', null);

  if (error) {
    console.error('customer_birthday query error:', error);
    return [];
  }

  // deno-lint-ignore no-explicit-any
  return (
    (data ?? [])
      .filter((row: any) => {
        // Parse date string directly to avoid timezone shifts from new Date()
        const parts = String(row.birth_date).split('-');
        const bdMonth = Number(parts[1]);
        const bdDay = Number(parts[2]);
        return bdMonth === targetMonth && bdDay === targetDay;
      })
      // deno-lint-ignore no-explicit-any
      .map((row: any) => {
        const customerName = formatCustomerName(row);
        const vars = { customer_name: customerName, car_label: null };

        return {
          title: interpolate(rule.task_title_template, vars),
          description: rule.task_description_template
            ? interpolate(rule.task_description_template, vars)
            : null,
          customer_id: row.id,
          car_id: null,
          agent_id: null,
        };
      })
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCustomerName(
  customer: {
    first_name?: string | null;
    last_name?: string | null;
    company_name?: string | null;
    customer_type?: string;
  } | null
): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business' && customer.company_name) {
    return customer.company_name;
  }
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || 'Client necunoscut';
}

function formatCarLabel(
  car: {
    make?: string | null;
    model?: string | null;
    stock_number?: string | null;
  } | null
): string {
  if (!car) return 'Mașină necunoscută';
  const parts = [car.make, car.model].filter(Boolean);
  if (car.stock_number) parts.push(`(${car.stock_number})`);
  return parts.join(' ') || 'Mașină necunoscută';
}
