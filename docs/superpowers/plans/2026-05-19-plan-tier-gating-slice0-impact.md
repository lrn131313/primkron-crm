# Slice 0 — Pre-flight Impact Analysis

**Date:** 2026-05-19
**Target:** `useFeature` hook (`src/hooks/useFeature.ts`)
**Question:** Extend in place or create a new `useFeatureGate` hook?

## GitNexus result

```
mcp__gitnexus__impact({ target: "useFeature", direction: "upstream" })
  → impactedCount: 0, risk: LOW, byDepth: {}
```

Zero indexed callers.

## Independent grep verification

```bash
grep -rn "useFeature\b" src/ | grep -v "useFeature.ts\|useFeatures"
```

Two references, both **non-callers**:

1. `src/test/query-cache.test.ts:137-140` — only asserts the literal `5 * 60 * 1000` equals `300_000`. Does NOT import or invoke `useFeature`. Pure documentation test.
2. `src/pages/admin/AdminFeatures.tsx:153` — JSX literal `<p>Folosit în cod: useFeature('{code}')</p>` shown to admins as code-usage documentation when they create a feature. NOT a real call.

**Conclusion:** `useFeature` has zero production callers. The hook exists in anticipation of admin-defined feature codes but nothing in the app actually consumes it today (consistent with the `dealership_features` table being empty).

## Decision: option B — create `useFeatureGate` as a separate hook

Rather than extending `useFeature` to add plan-baseline awareness, create a new typed hook `useFeatureGate` and leave `useFeature` with its current contract.

### Reasoning

1. **Type safety.** `useFeatureGate(key: FeatureKey)` enforces compile-time correctness on the 9 module keys. `useFeature(code: string)` accepts any string — correct for admin-defined ad-hoc features but wrong for typed module gates.
2. **Single responsibility.** `useFeature` = admin-defined arbitrary features via the `dealership_features` table only. `useFeatureGate` = typed module-tier gates (`PLAN_FEATURES` baseline + same override table layered on top).
3. **Conceptual cleanliness.** The drift checker in Slice 10 compares `PLAN_FEATURES` (code) vs `subscription_plans.features` (DB jsonb) — that's the new typed system. The old `dealership_features` table is for arbitrary feature flags that admins manually create. Different surface, different API.
4. **No semantic surprise.** `useFeature` keeps its override-only behavior. The hour someone writes a real caller for `useFeature`, the contract is exactly what they read.

### Implementation note (Slice 2 task 2.2)

The plan as written already assumes option B (`Create: src/hooks/useFeatureGate.ts`). No revision to the plan is needed — proceed as drafted.

`useFeatureGate` internally calls `useSubscriptionStatus` for plan + a small `dealership_features` query for override. It does NOT delegate to `useFeature` — separate query keys, separate caches.

## Risk register

| Risk | Severity | Mitigation |
|---|---|---|
| Two hooks named similarly causes developer confusion | Low | JSDoc on each clearly states scope. `useFeature` gets a one-line comment: "For admin-defined arbitrary feature codes. For typed module-tier gates, use useFeatureGate." |
| Future divergence between override semantics | Low | Both hooks read the same `dealership_features` table. The override layer in `useFeatureGate` is a superset behavior (override + plan); `useFeature` is a subset (override only). |
| Drift checker fails to catch arbitrary feature codes | N/A | Out of scope — drift checker explicitly compares PLAN_FEATURES against the 9 typed keys, not admin-defined ad-hoc codes. |

## Approval

Proceed to Slice 1 (backend foundation: helper function + indexes + seed) — no plan changes needed.
