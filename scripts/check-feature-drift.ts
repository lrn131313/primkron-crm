/**
 * Plan tier gating — drift checker.
 *
 * Compares src/lib/featurePlans.ts PLAN_FEATURES (the TypeScript source
 * of truth) against subscription_plans.features in the live DB. Fails
 * with exit code 1 on any divergence so CI catches mismatches before
 * deploy.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     npx tsx scripts/check-feature-drift.ts
 *
 * (or `npm run check:feature-drift` once .env.local is sourced)
 *
 * Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 10)
 */
import { createClient } from '@supabase/supabase-js';
import { type FeatureKey, PLAN_FEATURES, type PlanCode } from '../src/lib/featurePlans';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error(
    'Missing env vars. Need SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (see .env.local).'
  );
  process.exit(2);
}

const supabase = createClient(url, key);

interface SubscriptionPlanRow {
  code: string;
  features: string[] | null;
}

async function main() {
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('code, features')
    .order('code');

  if (error) throw error;
  if (!data || data.length === 0) {
    console.error('No subscription_plans rows found.');
    process.exit(2);
  }

  let drift = false;
  const codes = Object.keys(PLAN_FEATURES) as PlanCode[];
  const seenCodes = new Set<string>();

  for (const row of data as SubscriptionPlanRow[]) {
    seenCodes.add(row.code);
    if (!(codes as string[]).includes(row.code)) {
      // Plans in DB that aren't in PLAN_FEATURES are non-fatal but
      // worth surfacing — they might be legacy or marketing-only tiers.
      console.warn(`⚠ DB has plan "${row.code}" but PLAN_FEATURES doesn't.`);
      continue;
    }
    const code = row.code as PlanCode;
    const expected = [...PLAN_FEATURES[code]].sort() as FeatureKey[];
    const actual = ([...(row.features ?? [])] as FeatureKey[]).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      console.error(`✗ DRIFT on plan "${code}":`);
      console.error('    code expects:', expected);
      console.error('    db has:      ', actual);
      drift = true;
    } else {
      console.log(`✓ ${code} (${expected.length} features)`);
    }
  }

  for (const code of codes) {
    if (!seenCodes.has(code)) {
      console.error(`✗ PLAN_FEATURES has "${code}" but DB has no matching row.`);
      drift = true;
    }
  }

  if (drift) {
    console.error('\nDrift detected. Sync DB to code or vice versa before deploying.');
    process.exit(1);
  }
  console.log('\nNo drift between PLAN_FEATURES and subscription_plans.features.');
}

main().catch((e) => {
  console.error('Unexpected error:', e);
  process.exit(2);
});
