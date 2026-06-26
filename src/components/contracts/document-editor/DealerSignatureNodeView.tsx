import type { ReactNodeViewProps } from '@tiptap/react';
import { lazy, Suspense } from 'react';

/**
 * Suspense wrapper that LAZILY loads the dealer-signature NodeView (#5).
 *
 * The real view (`DealerSignatureView`) imports the Supabase client (via the
 * dealership-settings hooks), which reads `import.meta.env` at module-eval —
 * fine in the browser/Vite, but it crashes the `tsx` seed script
 * (`scripts/seed-default-templates.ts`) that imports `buildEditorExtensions`
 * for `generateHTML`. Keeping the import dynamic means the browser-only module
 * is pulled ONLY when the editor actually mounts the node view, never under
 * tsx / server-side `generateHTML`. `addNodeView` is itself browser-only, so
 * the schema/serialization path (renderHTML) stays free of browser deps.
 */
const LazyDealerSignatureView = lazy(() =>
  import('./DealerSignatureView').then((m) => ({ default: m.DealerSignatureView }))
);

export function DealerSignatureNodeView(props: ReactNodeViewProps) {
  return (
    <Suspense fallback={null}>
      <LazyDealerSignatureView {...props} />
    </Suspense>
  );
}
