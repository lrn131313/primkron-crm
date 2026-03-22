-- System settings: key-value config for the SaaS platform
CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}',
  label text,
  description text,
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read settings (platform_name, support_email, maintenance_mode etc.)
CREATE POLICY "settings_read_authenticated" ON system_settings
  FOR SELECT USING (auth.role() = 'authenticated');

-- Only saas_admin can modify settings
CREATE POLICY "saas_admin_manage_settings" ON system_settings
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

-- Auto-update updated_at on modification
CREATE EXTENSION IF NOT EXISTS moddatetime SCHEMA extensions;

CREATE TRIGGER handle_updated_at BEFORE UPDATE ON system_settings
  FOR EACH ROW EXECUTE FUNCTION extensions.moddatetime(updated_at);

-- Seed default settings
INSERT INTO system_settings (key, value, label, description) VALUES
  ('default_trial_days', '14', 'Zile Trial Default', 'Număr de zile trial pentru dealership-uri noi'),
  ('max_users_per_dealership', '20', 'Max Utilizatori / Dealership', 'Limita de utilizatori per dealership'),
  ('max_cars_per_dealership', '500', 'Max Mașini / Dealership', 'Limita de mașini per dealership'),
  ('platform_name', '"Primkron CRM"', 'Nume Platformă', 'Numele afișat al platformei'),
  ('support_email', '"support@primkron.ro"', 'Email Suport', 'Email-ul de suport afișat utilizatorilor'),
  ('maintenance_mode', 'false', 'Mod Mentenanță', 'Blochează accesul dealerilor temporar')
ON CONFLICT (key) DO NOTHING;
