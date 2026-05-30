import { Info, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { SaasTeamSection } from '@/components/admin/SaasTeamSection';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { type SystemSetting, useSystemSettings, useUpdateSetting } from '@/hooks/useAdminData';
import { useAuth } from '@/hooks/useAuth';

// ─── Helpers ────────────────────────────────────────────────────────────────

function parseSettingValue(setting: SystemSetting): string | number | boolean {
  const v = setting.value;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return v;
  // JSONB strings arrive with quotes already stripped by supabase-js in most cases,
  // but handle the edge case where they don't.
  return String(v ?? '');
}

// ─── Setting Row Components ─────────────────────────────────────────────────

interface TextSettingProps {
  setting: SystemSetting;
  onSave: (key: string, value: unknown) => void;
  isSaving: boolean;
  savingKey: string | null;
}

function TextSettingRow({ setting, onSave, isSaving, savingKey }: TextSettingProps) {
  const parsed = parseSettingValue(setting);
  const [localValue, setLocalValue] = useState(String(parsed));
  const initialRef = useRef(String(parsed));

  // Sync when data refreshes from server (only if upstream value actually changed)
  useEffect(() => {
    const newVal = String(parseSettingValue(setting));
    if (initialRef.current !== newVal) {
      initialRef.current = newVal;
      setLocalValue(newVal);
    }
  }, [setting]);

  const handleBlur = useCallback(() => {
    if (localValue !== initialRef.current) {
      onSave(setting.key, localValue);
      initialRef.current = localValue;
    }
  }, [localValue, onSave, setting.key]);

  const busy = isSaving && savingKey === setting.key;

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <Label htmlFor={setting.key} className="text-sm font-medium">
          {setting.label ?? setting.key}
        </Label>
        {setting.description && (
          <p className="text-xs text-muted-foreground">{setting.description}</p>
        )}
      </div>
      <div className="relative flex items-center gap-2">
        {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <Input
          id={setting.key}
          className="h-10 w-48"
          type="text"
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onBlur={handleBlur}
        />
      </div>
    </div>
  );
}

function NumberSettingRow({ setting, onSave, isSaving, savingKey }: TextSettingProps) {
  const parsed = parseSettingValue(setting);
  const [localValue, setLocalValue] = useState(String(parsed));
  const initialRef = useRef(String(parsed));

  useEffect(() => {
    const newVal = String(parseSettingValue(setting));
    if (initialRef.current !== newVal) {
      initialRef.current = newVal;
      setLocalValue(newVal);
    }
  }, [setting]);

  const handleBlur = useCallback(() => {
    const num = Number(localValue);
    if (localValue !== initialRef.current && !Number.isNaN(num)) {
      onSave(setting.key, num);
      initialRef.current = localValue;
    } else if (Number.isNaN(num)) {
      // Reset to last valid value
      setLocalValue(initialRef.current);
    }
  }, [localValue, onSave, setting.key]);

  const busy = isSaving && savingKey === setting.key;

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <Label htmlFor={setting.key} className="text-sm font-medium">
          {setting.label ?? setting.key}
        </Label>
        {setting.description && (
          <p className="text-xs text-muted-foreground">{setting.description}</p>
        )}
      </div>
      <div className="relative flex items-center gap-2">
        {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <Input
          id={setting.key}
          className="h-10 w-48"
          type="number"
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onBlur={handleBlur}
        />
      </div>
    </div>
  );
}

interface SwitchSettingProps {
  setting: SystemSetting;
  onSave: (key: string, value: unknown) => void;
  isSaving: boolean;
  savingKey: string | null;
}

function SwitchSettingRow({ setting, onSave, isSaving, savingKey }: SwitchSettingProps) {
  const parsed = parseSettingValue(setting);
  const checked = parsed === true || parsed === 'true';
  const busy = isSaving && savingKey === setting.key;

  const handleChange = useCallback(
    (val: boolean) => {
      onSave(setting.key, val);
    },
    [onSave, setting.key]
  );

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <Label htmlFor={setting.key} className="text-sm font-medium">
          {setting.label ?? setting.key}
        </Label>
        {setting.description && (
          <p className="text-xs text-muted-foreground">{setting.description}</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <Switch
          id={setting.key}
          checked={checked}
          onCheckedChange={handleChange}
          aria-label={setting.label ?? setting.key}
        />
      </div>
    </div>
  );
}

// ─── Setting Mapping ────────────────────────────────────────────────────────

interface SettingConfig {
  key: string;
  type: 'text' | 'number' | 'switch';
}

const GENERAL_SETTINGS: SettingConfig[] = [
  { key: 'platform_name', type: 'text' },
  { key: 'support_email', type: 'text' },
  { key: 'maintenance_mode', type: 'switch' },
];

const LIMITS_SETTINGS: SettingConfig[] = [
  { key: 'default_trial_days', type: 'number' },
  { key: 'max_users_per_dealership', type: 'number' },
  { key: 'max_cars_per_dealership', type: 'number' },
];

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function AdminSettings() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { data: settings, isLoading: settingsLoading } = useSystemSettings();
  const updateSetting = useUpdateSetting();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/', { replace: true });
    }
  }, [role, authLoading, navigate]);

  const handleSave = useCallback(
    (key: string, value: unknown) => {
      setSavingKey(key);
      updateSetting.mutate(
        { key, value },
        { onSettled: () => setSavingKey((prev) => (prev === key ? null : prev)) }
      );
    },
    [updateSetting]
  );

  if (authLoading) return null;
  if (role !== 'saas_admin') return null;

  const settingsMap = new Map<string, SystemSetting>();
  for (const s of settings || []) {
    settingsMap.set(s.key, s);
  }

  const renderSetting = (cfg: SettingConfig) => {
    const setting = settingsMap.get(cfg.key);
    if (!setting) return null;

    const commonProps = {
      setting,
      onSave: handleSave,
      isSaving: updateSetting.isPending,
      savingKey,
    };

    switch (cfg.type) {
      case 'text':
        return <TextSettingRow key={cfg.key} {...commonProps} />;
      case 'number':
        return <NumberSettingRow key={cfg.key} {...commonProps} />;
      case 'switch':
        return <SwitchSettingRow key={cfg.key} {...commonProps} />;
    }
  };

  return (
    <div className="space-y-5 max-w-7xl">
      <AdminPageHeader
        title="Setări sistem"
        description="Valori SaaS globale care se aplică tuturor dealerilor. Override per dealership se face din pagina detaliată a fiecărui dealer."
      />

      <div
        role="note"
        className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
      >
        <Info aria-hidden="true" className="h-4 w-4 mt-0.5 shrink-0" />
        <p>
          <strong>Aceste setări sunt globale.</strong> Sunt vizibile DOAR pentru saas_admin și se
          aplică tuturor dealerilor. Schimbarea unei valori aici afectează imediat platforma — nu
          necesită deploy. Modificările sunt înregistrate în jurnalul de audit.
        </p>
      </div>

      {settingsLoading ? (
        <AdminStateBlock variant="loading" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {/* General Card */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">General</CardTitle>
              <CardDescription className="text-xs">
                Branding și mod operațional al platformei.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">{GENERAL_SETTINGS.map(renderSetting)}</CardContent>
          </Card>

          {/* Limits Card */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Limite implicite</CardTitle>
              <CardDescription className="text-xs">
                Valori aplicate dealerilor noi sau celor fără override individual.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">{LIMITS_SETTINGS.map(renderSetting)}</CardContent>
          </Card>

          {/* Echipa SaaS — spans both columns on md+ so the member list has room. */}
          <div className="md:col-span-2">
            <SaasTeamSection />
          </div>
        </div>
      )}
    </div>
  );
}
