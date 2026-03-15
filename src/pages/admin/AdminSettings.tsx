import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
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

// ─── Skeleton ───────────────────────────────────────────────────────────────

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-48 mb-1" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i} className="shadow-sm">
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent className="space-y-4">
              {[0, 1, 2].map((j) => (
                <div key={j} className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-44" />
                  </div>
                  <Skeleton className="h-10 w-48" />
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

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
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">Setări Sistem</h1>
        <p className="text-sm text-muted-foreground">Configurare globală platformă</p>
      </div>

      {settingsLoading ? (
        <SettingsSkeleton />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* General Card */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">General</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">{GENERAL_SETTINGS.map(renderSetting)}</CardContent>
          </Card>

          {/* Limits Card */}
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Limite</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">{LIMITS_SETTINGS.map(renderSetting)}</CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
