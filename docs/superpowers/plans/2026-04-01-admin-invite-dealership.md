# Admin Invite Dealership Owner — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow SaaS admin to invite dealership owners by email from Admin Dashboard, with invite tracking and standard onboarding flow.

**Architecture:** Edge Function calls `auth.admin.inviteUserByEmail()`. `admin_invites` table tracks status. Triggers auto-update on profile creation and onboarding completion. Frontend adds invite dialog + invites tab to AdminDealers page. New `/invite-accept` and `/set-password` routes handle the accept flow. AuthProvider updated to allow invited users past the 5-min check.

**Tech Stack:** Supabase Edge Functions (Deno), Supabase Auth Admin API, React, TanStack Query, shadcn/ui

---

## File Structure

| File | Responsibility |
|------|---------------|
| `supabase/migrations/20260401200000_admin_invites.sql` | Create table, indexes, RLS, triggers |
| `supabase/functions/invite-dealership-owner/index.ts` | Edge function: send invite + track |
| `src/hooks/useAdminInvites.ts` | Query + mutation hooks for invites |
| `src/pages/admin/AdminInvitesTab.tsx` | Invites tab content (table + actions) |
| `src/pages/admin/InviteDealershipDialog.tsx` | Invite dialog (email + notes) |
| `src/pages/admin/AdminDealers.tsx` | Modify: add tabs (Dealerships / Invitații) + invite button |
| `src/pages/auth/InviteAcceptPage.tsx` | Route: parse auth params, set session, redirect |
| `src/pages/auth/SetPasswordPage.tsx` | Route: password form → updateUser → redirect |
| `src/components/auth/AuthProvider.tsx` | Modify: allow invited users past 5-min check |
| `src/App.tsx` | Modify: add new routes |

---

### Task 1: Database Migration — `admin_invites` table + triggers

**Files:**
- Create: `supabase/migrations/20260401200000_admin_invites.sql`

- [ ] **Step 1: Write the migration**

```sql
-- ============================================================
-- Admin Invites: table, indexes, RLS, triggers
-- ============================================================

-- 1. Table
CREATE TABLE IF NOT EXISTS admin_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  invited_by UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled')),
  notes TEXT,
  user_id UUID REFERENCES auth.users(id),
  dealership_id UUID REFERENCES dealerships(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '7 days'
);

-- Only one pending invite per email (case-insensitive)
CREATE UNIQUE INDEX idx_admin_invites_one_pending
  ON admin_invites(LOWER(email)) WHERE status = 'pending';

CREATE INDEX idx_admin_invites_status ON admin_invites(status);

-- 2. RLS
ALTER TABLE admin_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "saas_admin_all" ON admin_invites
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'saas_admin'
    )
  );

-- 3. Trigger: mark invite accepted when profile is created
CREATE OR REPLACE FUNCTION mark_invite_accepted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE admin_invites
  SET status = 'accepted',
      user_id = NEW.id,
      accepted_at = NOW()
  WHERE LOWER(email) = LOWER(NEW.email)
    AND status = 'pending';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_mark_invite_accepted
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION mark_invite_accepted();

-- 4. Trigger: link dealership when onboarding completes
CREATE OR REPLACE FUNCTION link_invite_dealership() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_complete = true AND (OLD.is_complete IS NULL OR OLD.is_complete = false) THEN
    UPDATE admin_invites
    SET dealership_id = NEW.dealership_id
    WHERE user_id IN (
      SELECT id FROM profiles WHERE dealership_id = NEW.dealership_id LIMIT 1
    )
    AND status = 'accepted'
    AND dealership_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_link_invite_dealership
  AFTER UPDATE ON onboarding_progress
  FOR EACH ROW EXECUTE FUNCTION link_invite_dealership();

-- 5. Grants
GRANT SELECT, INSERT, UPDATE ON admin_invites TO authenticated;
```

- [ ] **Step 2: Push migration**

```bash
npx supabase db push
```

- [ ] **Step 3: Regenerate types**

```bash
npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts
```

- [ ] **Step 4: Verify tsc**

```bash
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260401200000_admin_invites.sql src/integrations/supabase/types.ts
git commit -m "feat: admin_invites table + triggers for invite tracking"
```

---

### Task 2: Edge Function — `invite-dealership-owner`

**Files:**
- Create: `supabase/functions/invite-dealership-owner/index.ts`

- [ ] **Step 1: Write the edge function**

Follow the exact pattern from `supabase/functions/create-agent/index.ts` for auth validation, CORS, and error handling. Key differences: only `saas_admin` can call (not `owner`), no profile/dealership creation (just invite + tracking row).

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

interface InviteRequest {
  email: string;
  notes?: string;
  resend?: boolean; // true = resend existing invite
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };

  try {
    // 1. Validate authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), { status: 401, headers });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Validate JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: claims, error: claimsErr } = await userClient.auth.getUser(token);
    if (claimsErr || !claims?.user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), { status: 401, headers });
    }
    const callerId = claims.user.id;

    // Admin client for privileged operations
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 2. Check caller is saas_admin
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', callerId);
    if (!roles?.some((r) => r.role === 'saas_admin')) {
      return new Response(JSON.stringify({ error: 'Acces interzis' }), { status: 403, headers });
    }

    // 3. Parse & validate
    const body: InviteRequest = await req.json();
    const email = body.email?.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return new Response(JSON.stringify({ error: 'Email invalid' }), { status: 400, headers });
    }

    const isResend = body.resend === true;

    if (isResend) {
      // --- RESEND FLOW ---
      // Delete old pending invite
      await admin.from('admin_invites').delete().eq('email', email).eq('status', 'pending');

      // Generate new invite link (user already exists in auth.users)
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: 'invite',
        email,
        options: { redirectTo: `${supabaseUrl.replace('.supabase.co', '')}.primkron.ro/invite-accept` },
      });

      if (linkErr) {
        // If user doesn't exist yet, use inviteUserByEmail instead
        const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
          redirectTo: `${req.headers.get('Origin') || 'https://primkron.ro'}/invite-accept`,
          data: { invited: true },
        });
        if (inviteErr) {
          return new Response(JSON.stringify({ error: 'Eroare la retrimitere' }), { status: 500, headers });
        }
      }

      // Insert fresh invite row
      const { data: invite, error: insertErr } = await admin.from('admin_invites').insert({
        email,
        invited_by: callerId,
        notes: body.notes || null,
        status: 'pending',
      }).select('id').single();

      if (insertErr) {
        return new Response(JSON.stringify({ error: 'Eroare la salvare' }), { status: 500, headers });
      }

      // Audit log
      await admin.from('admin_audit_log').insert({
        admin_id: callerId,
        action: 'invite_dealership_resend',
        entity_type: 'invite',
        entity_id: invite?.id,
        entity_name: email,
        details: { notes: body.notes },
      });

      return new Response(JSON.stringify({ success: true, invite_id: invite?.id, resent: true }), { headers });
    }

    // --- NEW INVITE FLOW ---

    // 4. Check for existing pending invite
    const { data: existing } = await admin
      .from('admin_invites')
      .select('id')
      .eq('email', email)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ error: 'Invitație deja trimisă pentru acest email' }), { status: 409, headers });
    }

    // 5. Insert invite row FIRST (rollback if inviteUserByEmail fails)
    const { data: invite, error: insertErr } = await admin.from('admin_invites').insert({
      email,
      invited_by: callerId,
      notes: body.notes || null,
      status: 'pending',
    }).select('id').single();

    if (insertErr) {
      return new Response(JSON.stringify({ error: 'Eroare la salvarea invitației' }), { status: 500, headers });
    }

    // 6. Send invite via Supabase Auth
    const origin = req.headers.get('Origin') || 'https://primkron.ro';
    const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/invite-accept`,
      data: { invited: true },
    });

    if (inviteErr) {
      // Rollback: delete the invite row
      await admin.from('admin_invites').delete().eq('id', invite.id);

      if (inviteErr.message?.includes('already registered') || inviteErr.message?.includes('already been registered')) {
        return new Response(JSON.stringify({ error: 'Acest email este deja înregistrat' }), { status: 409, headers });
      }
      return new Response(JSON.stringify({ error: `Eroare: ${inviteErr.message}` }), { status: 500, headers });
    }

    // 7. Audit log
    await admin.from('admin_audit_log').insert({
      admin_id: callerId,
      action: 'invite_dealership',
      entity_type: 'invite',
      entity_id: invite.id,
      entity_name: email,
      details: { notes: body.notes },
    });

    return new Response(JSON.stringify({ success: true, invite_id: invite.id }), { headers });

  } catch (err) {
    console.error('Invite error:', err);
    return new Response(JSON.stringify({ error: 'Eroare internă' }), { status: 500, headers });
  }
});
```

- [ ] **Step 2: Deploy edge function**

```bash
npx supabase functions deploy invite-dealership-owner --no-verify-jwt
```

Note: `--no-verify-jwt` because we validate JWT manually inside the function.

- [ ] **Step 3: Commit**

```bash
git add supabase/functions/invite-dealership-owner/index.ts
git commit -m "feat: invite-dealership-owner edge function"
```

---

### Task 3: Frontend Hooks — `useAdminInvites`

**Files:**
- Create: `src/hooks/useAdminInvites.ts`

- [ ] **Step 1: Write the hooks**

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

export interface AdminInvite {
  id: string;
  email: string;
  invited_by: string;
  status: 'pending' | 'accepted' | 'expired' | 'cancelled';
  notes: string | null;
  user_id: string | null;
  dealership_id: string | null;
  created_at: string;
  accepted_at: string | null;
  expires_at: string;
}

export function useAdminInvites() {
  return useQuery({
    queryKey: ['admin-invites'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('admin_invites')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as AdminInvite[];
    },
  });
}

export function useSendInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ email, notes, resend }: { email: string; notes?: string; resend?: boolean }) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const res = await supabase.functions.invoke('invite-dealership-owner', {
        body: { email, notes, resend },
      });

      if (res.error) throw new Error(res.error.message || 'Eroare la trimiterea invitației');
      const body = res.data as { success?: boolean; error?: string; invite_id?: string };
      if (body.error) throw new Error(body.error);
      return body;
    },
    onSuccess: (data, variables) => {
      toast.success(variables.resend ? 'Invitație retrimisă' : 'Invitație trimisă cu succes');
      queryClient.invalidateQueries({ queryKey: ['admin-invites'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useCancelInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      const { error } = await supabase
        .from('admin_invites')
        .update({ status: 'cancelled' })
        .eq('id', inviteId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Invitație anulată');
      queryClient.invalidateQueries({ queryKey: ['admin-invites'] });
    },
    onError: () => {
      toast.error('Eroare la anulare');
    },
  });
}
```

- [ ] **Step 2: Verify tsc**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useAdminInvites.ts
git commit -m "feat: useAdminInvites hooks (query + send + cancel)"
```

---

### Task 4: Invite Dialog Component

**Files:**
- Create: `src/pages/admin/InviteDealershipDialog.tsx`

- [ ] **Step 1: Write the dialog**

```typescript
import { Loader2, Mail } from 'lucide-react';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useSendInvite } from '@/hooks/useAdminInvites';

interface InviteDealershipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InviteDealershipDialog({ open, onOpenChange }: InviteDealershipDialogProps) {
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const sendInvite = useSendInvite();

  const isDirty = email.trim() !== '' || notes.trim() !== '';

  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    setEmail('');
    setNotes('');
    onOpenChange(false);
  };

  const handleSubmit = async () => {
    await sendInvite.mutateAsync({ email: email.trim(), notes: notes.trim() || undefined });
    setEmail('');
    setNotes('');
    onOpenChange(false);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) handleClose();
          else onOpenChange(v);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Invită Dealership
            </DialogTitle>
            <DialogDescription>
              Trimite o invitație pe email. Destinatarul își va crea contul și va parcurge onboarding-ul.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm">Email *</Label>
              <Input
                type="email"
                className="h-8 text-sm"
                placeholder="owner@dealership.ro"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Notă internă</Label>
              <Textarea
                className="text-sm"
                rows={2}
                placeholder="ex: Partener strategic, Demo platform vânzări"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" size="sm" className="h-8" onClick={handleClose}>
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8"
              disabled={!email.trim() || !email.includes('@') || sendInvite.isPending}
              onClick={handleSubmit}
            >
              {sendInvite.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Trimite Invitație
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmClose();
              }}
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/admin/InviteDealershipDialog.tsx
git commit -m "feat: InviteDealershipDialog component"
```

---

### Task 5: Invites Tab Component

**Files:**
- Create: `src/pages/admin/AdminInvitesTab.tsx`

- [ ] **Step 1: Write the invites tab**

Table with: Email, Status badge (Pending/Accepted/Expirat/Anulat), Trimisă pe, Acceptată pe, Note, Acțiuni (Retrimite/Anulează).

Status logic: if `status === 'pending' && expires_at < now` → show as "Expirat" even though DB says "pending".

Uses `useAdminInvites()`, `useSendInvite()` (for resend), `useCancelInvite()`.

Badge colors: Pending = amber, Accepted = green, Expirat = red, Anulat = gray.

Follow the exact same table pattern as `AdminDealers.tsx` (Card + table rows).

- [ ] **Step 2: Commit**

```bash
git add src/pages/admin/AdminInvitesTab.tsx
git commit -m "feat: AdminInvitesTab — invite tracking table"
```

---

### Task 6: Modify AdminDealers — Add Tabs + Invite Button

**Files:**
- Modify: `src/pages/admin/AdminDealers.tsx`

- [ ] **Step 1: Add imports and tabs**

Add to imports:
```typescript
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InviteDealershipDialog } from './InviteDealershipDialog';
import { AdminInvitesTab } from './AdminInvitesTab';
```

Add state:
```typescript
const [showInviteDialog, setShowInviteDialog] = useState(false);
```

Modify page header (around line 415-431): add "Invită Dealership" button next to search.

Wrap existing dealer list content in `<Tabs>`:
```tsx
<Tabs defaultValue="dealers" className="space-y-4">
  <TabsList>
    <TabsTrigger value="dealers">Dealerships</TabsTrigger>
    <TabsTrigger value="invites">Invitații</TabsTrigger>
  </TabsList>
  <TabsContent value="dealers">
    {/* existing dealer cards/tables */}
  </TabsContent>
  <TabsContent value="invites">
    <AdminInvitesTab />
  </TabsContent>
</Tabs>
```

Add at bottom:
```tsx
<InviteDealershipDialog open={showInviteDialog} onOpenChange={setShowInviteDialog} />
```

- [ ] **Step 2: Verify in browser**

Navigate to `/admin/dealers` → verify tabs show, invite button works, invites tab loads.

- [ ] **Step 3: Commit**

```bash
git add src/pages/admin/AdminDealers.tsx
git commit -m "feat: AdminDealers tabs (Dealerships + Invitații) + invite button"
```

---

### Task 7: Auth Flow — InviteAcceptPage + SetPasswordPage

**Files:**
- Create: `src/pages/auth/InviteAcceptPage.tsx`
- Create: `src/pages/auth/SetPasswordPage.tsx`

- [ ] **Step 1: Write InviteAcceptPage**

Reads auth params from URL hash (`access_token`, `refresh_token`), sets session, redirects to `/set-password`.

```typescript
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

export default function InviteAcceptPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.substring(1);
    const params = new URLSearchParams(hash);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');

    if (accessToken && refreshToken) {
      supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error }) => {
          if (error) {
            setError('Link invalid sau expirat. Solicită o nouă invitație.');
          } else {
            navigate('/set-password', { replace: true });
          }
        });
    } else {
      setError('Link invalid. Solicită o nouă invitație.');
    }
  }, [navigate]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-xl font-bold">Invitație invalidă</h1>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-muted-foreground">Se procesează invitația...</p>
    </div>
  );
}
```

- [ ] **Step 2: Write SetPasswordPage**

Simple form: password + confirm → `updateUser({ password })` → redirect to `/`.

```typescript
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

export default function SetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  const isValid = password.length >= 8 && password === confirm;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success('Parolă setată cu succes!');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error('Eroare la setarea parolei');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-xl font-bold">Setează parola</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Alege o parolă pentru contul tău PrimKron CRM
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm">Parolă nouă</Label>
            <Input
              type="password"
              className="h-9"
              placeholder="Minim 8 caractere"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Confirmă parola</Label>
            <Input
              type="password"
              className="h-9"
              placeholder="Repetă parola"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {confirm && password !== confirm && (
              <p className="text-xs text-destructive">Parolele nu coincid</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={!isValid || loading}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvează parola
          </Button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/pages/auth/InviteAcceptPage.tsx src/pages/auth/SetPasswordPage.tsx
git commit -m "feat: InviteAcceptPage + SetPasswordPage for invite flow"
```

---

### Task 8: Add Routes + Fix AuthProvider

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/auth/AuthProvider.tsx`

- [ ] **Step 1: Add routes to App.tsx**

Add lazy imports at top (around line 27):
```typescript
const InviteAcceptPage = lazy(() => import('./pages/auth/InviteAcceptPage'));
const SetPasswordPage = lazy(() => import('./pages/auth/SetPasswordPage'));
```

Add routes after `/reset-password` (around line 106):
```tsx
<Route path="/invite-accept" element={<InviteAcceptPage />} />
<Route path="/set-password" element={<SetPasswordPage />} />
```

- [ ] **Step 2: Fix AuthProvider 5-minute check**

In `src/components/auth/AuthProvider.tsx`, around lines 111-121, change:

```typescript
// BEFORE:
if (userCreatedAt) {
  const createdAt = new Date(userCreatedAt).getTime();
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
  if (createdAt < fiveMinutesAgo) {
    console.error('Existing user has no profile — signing out for safety');
    await supabase.auth.signOut();
    return false;
  }
}

// AFTER:
if (userCreatedAt) {
  const isInvitedUser = user.user_metadata?.invited === true;
  const createdAt = new Date(userCreatedAt).getTime();
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
  if (createdAt < fiveMinutesAgo && !isInvitedUser) {
    console.error('Existing user has no profile — signing out for safety');
    await supabase.auth.signOut();
    return false;
  }
}
```

- [ ] **Step 3: Verify tsc + test in browser**

```bash
npx tsc --noEmit
```

Navigate to `/invite-accept` and `/set-password` to verify they render.

- [ ] **Step 4: Commit**

```bash
git add src/App.tsx src/components/auth/AuthProvider.tsx
git commit -m "feat: invite routes + AuthProvider fix for invited users"
```

---

### Task 9: Supabase Configuration

**Manual steps (not code):**

- [ ] **Step 1: Update Supabase Email Template**

Supabase Dashboard → Authentication → Email Templates → "Invite user":

Subject: `Ai fost invitat pe PrimKron CRM`

Body:
```html
<h2>Bine ai venit!</h2>
<p>Ai primit o invitație pentru a-ți crea contul pe <strong>PrimKron CRM</strong> — platforma de management pentru dealership-uri auto.</p>
<p>Dă click pe butonul de mai jos pentru a-ți seta parola și a începe configurarea:</p>
<p><a href="{{ .ConfirmationURL }}" style="background-color: #0f172a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Acceptă Invitația</a></p>
<p style="color: #666; font-size: 12px;">Linkul expiră în 7 zile.</p>
<p>Echipa PrimKron</p>
```

- [ ] **Step 2: Add redirect URL**

Supabase Dashboard → Authentication → URL Configuration → Redirect URLs:
Add: `https://primkron.ro/invite-accept`
Add: `http://localhost:8080/invite-accept`

---

### Task 10: End-to-End Test

- [ ] **Step 1: Test full flow**

1. Login as saas_admin → `/admin/dealers`
2. Click "Invită Dealership" → enter test email → "Trimite Invitație"
3. Verify: toast success, invite appears in Invitații tab with Pending status
4. Check Supabase Auth → user created with `invited: true` metadata
5. Open invite email (check Supabase logs or Inbucket for local) → click link
6. Verify: redirected to `/invite-accept` → `/set-password`
7. Set password → redirected to `/` → onboarding starts
8. Complete onboarding → verify invite status = "accepted" + dealership_id set
9. Test resend: click "Retrimite" on pending invite → new email sent
10. Test cancel: click "Anulează" → status becomes cancelled

- [ ] **Step 2: Commit any fixes**

```bash
git add -A
git commit -m "fix: end-to-end invite flow adjustments"
```
