import { useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useDealershipSettings, useUpdateDealershipSettings } from '@/hooks/useDealershipSettings';
import { useEmailAccounts, useCheckEmailHandle } from '@/hooks/useEmailAccounts';
import { useEmailTemplates } from '@/hooks/useEmailTemplates';
import { supabase } from '@/integrations/supabase/client';
import type { EmailTemplate } from '@/types/email';

const CATEGORY_LABELS: Record<string, string> = {
  sales: 'Vânzări',
  service: 'Service',
  marketing: 'Marketing',
  general: 'General',
  follow_up: 'Follow-up',
};

export function EmailSettingsTab() {
  const { dealershipId, user } = useAuth();
  const {
    accounts,
    accountsLoading,
    primaryAccount,
    createAccount,
    isCreating,
  } = useEmailAccounts(dealershipId || undefined);

  const {
    templates,
    templatesLoading,
    createTemplate,
    updateTemplate,
    deleteTemplate,
  } = useEmailTemplates(dealershipId || undefined);

  const { data: dsSettings } = useDealershipSettings();
  const updateSettings = useUpdateDealershipSettings();

  // Handle setup
  const [handle, setHandle] = useState('');
  const { data: isAvailable, isLoading: isChecking } = useCheckEmailHandle(handle);
  const [signature, setSignature] = useState(dsSettings?.email_signature ?? '');
  const [footer, setFooter] = useState(dsSettings?.email_footer ?? '');
  const [signatureLoaded, setSignatureLoaded] = useState(false);

  // Tracking settings
  const [openTracking, setOpenTracking] = useState(true);
  const [clickTracking, setClickTracking] = useState(false);
  const [trackingLoaded, setTrackingLoaded] = useState(false);

  // Sync from server when dsSettings loads
  if (dsSettings && !signatureLoaded) {
    setSignature(dsSettings.email_signature ?? '');
    setFooter(dsSettings.email_footer ?? '');
    setSignatureLoaded(true);
  }

  // Sync tracking settings
  if (dsSettings && !trackingLoaded) {
    const ds = dsSettings as unknown as Record<string, unknown>;
    setOpenTracking(ds.email_open_tracking !== false);
    setClickTracking(!!ds.email_click_tracking);
    setTrackingLoaded(true);
  }

  const handleSaveSignatureAndFooter = async () => {
    if (!dealershipId) return;
    try {
      // Use upsert pattern from existing hook
      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', dealershipId)
        .single();

      if (existing) {
        const { error } = await supabase
          .from('dealership_settings')
          .update({ email_signature: signature || null, email_footer: footer || null })
          .eq('dealership_id', dealershipId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('dealership_settings')
          .insert([{ dealership_id: dealershipId, email_signature: signature || null, email_footer: footer || null }]);
        if (error) throw error;
      }
      toast.success('Semnătura și footer-ul au fost salvate!');
    } catch {
      toast.error('Eroare la salvarea semnăturii');
    }
  };

  const handleSaveTrackingSettings = async () => {
    if (!dealershipId) return;
    try {
      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', dealershipId)
        .single();

      const trackingData = {
        email_open_tracking: openTracking,
        email_click_tracking: clickTracking,
      } as Record<string, unknown>;

      if (existing) {
        const { error } = await supabase
          .from('dealership_settings')
          .update(trackingData)
          .eq('dealership_id', dealershipId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('dealership_settings')
          .insert([{ dealership_id: dealershipId, ...trackingData }]);
        if (error) throw error;
      }
      toast.success('Setările de urmărire au fost salvate!');
    } catch {
      toast.error('Eroare la salvarea setărilor de urmărire');
    }
  };

  // Template dialog
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    subject: '',
    body_html: '',
    category: 'general',
    variables: '',
  });

  const fullAddress = handle ? `${handle}@primkron.ro` : '';

  const handleActivateEmail = async () => {
    if (!handle || !isAvailable) return;
    try {
      await createAccount({
        email_handle: handle,
        display_name: user?.user_metadata?.full_name || handle,
        user_id: user?.id,
        is_primary: true,
      });
      setHandle('');
      toast.success('Email activat cu succes!');
    } catch {
      toast.error('Eroare la activarea email-ului');
    }
  };

  const openTemplateDialog = (template?: EmailTemplate) => {
    if (template) {
      setEditingTemplate(template);
      setTemplateForm({
        name: template.name,
        subject: template.subject,
        body_html: template.body_html,
        category: template.category,
        variables: template.variables.join(', '),
      });
    } else {
      setEditingTemplate(null);
      setTemplateForm({
        name: '',
        subject: '',
        body_html: '',
        category: 'general',
        variables: '',
      });
    }
    setTemplateDialogOpen(true);
  };

  const handleSaveTemplate = async () => {
    if (!templateForm.name || !templateForm.subject || !templateForm.body_html) {
      toast.error('Completează toate câmpurile obligatorii');
      return;
    }

    const vars = templateForm.variables
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

    try {
      if (editingTemplate) {
        await updateTemplate({
          id: editingTemplate.id,
          name: templateForm.name,
          subject: templateForm.subject,
          body_html: templateForm.body_html,
          category: templateForm.category,
          variables: vars,
        });
      } else {
        await createTemplate({
          dealership_id: dealershipId!,
          name: templateForm.name,
          subject: templateForm.subject,
          body_html: templateForm.body_html,
          category: templateForm.category,
          variables: vars,
          is_active: true,
        });
      }
      setTemplateDialogOpen(false);
    } catch {
      toast.error('Eroare la salvarea șablonului');
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await deleteTemplate(id);
    } catch {
      toast.error('Eroare la ștergerea șablonului');
    }
  };

  if (accountsLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Card 1: Provider Email */}
      <Card className="rounded-md">
        <CardHeader>
          <CardTitle className="text-base">Provider Email</CardTitle>
          <CardDescription>Providerul folosit pentru trimiterea și primirea emailurilor.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-md border p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10">
                <Mail className="h-4 w-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium">Resend</p>
                <p className="text-xs text-muted-foreground">Email tranzacțional</p>
              </div>
            </div>
            <Badge variant="secondary" className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
              Activ
            </Badge>
          </div>

          <div className="flex items-center justify-between rounded-md border p-3 opacity-50">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                <Mail className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">Gmail</p>
                <p className="text-xs text-muted-foreground">Google Workspace</p>
              </div>
            </div>
            <Badge variant="outline">În curând</Badge>
          </div>

          <div className="flex items-center justify-between rounded-md border p-3 opacity-50">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                <Mail className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">Outlook</p>
                <p className="text-xs text-muted-foreground">Microsoft 365</p>
              </div>
            </div>
            <Badge variant="outline">În curând</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Card 2: Handle Email */}
      <Card className="rounded-md">
        <CardHeader>
          <CardTitle className="text-base">Handle Email</CardTitle>
          <CardDescription>
            Adresa de email principală a dealership-ului.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {primaryAccount ? (
            <div className="rounded-md bg-muted/50 p-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span className="text-sm font-medium">Email activ</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {primaryAccount.email_handle}@primkron.ro
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="email-handle">Handle</Label>
                <Input
                  id="email-handle"
                  placeholder="autolux"
                  value={handle}
                  onChange={(e) =>
                    setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9.-]/g, ''))
                  }
                  className="rounded-md"
                  minLength={3}
                  maxLength={30}
                />
                {handle.length >= 3 && (
                  <div className="flex items-center gap-1.5 text-sm">
                    {isChecking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                    ) : isAvailable ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-destructive" />
                    )}
                    <span className={isAvailable ? 'text-green-600' : 'text-destructive'}>
                      {isChecking ? 'Se verifică...' : isAvailable ? 'Disponibil' : 'Indisponibil'}
                    </span>
                  </div>
                )}
              </div>

              {fullAddress && (
                <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Adresa va fi: </span>
                  <span className="font-medium">{fullAddress}</span>
                </div>
              )}

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    className="rounded-md"
                    disabled={!handle || handle.length < 3 || !isAvailable || isCreating}
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        Se activează...
                      </>
                    ) : (
                      'Activează email'
                    )}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-md">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Confirmare activare email</AlertDialogTitle>
                    <AlertDialogDescription>
                      Atenție: odată activat, provider-ul de email nu poate fi schimbat.
                      Adresa <strong>{fullAddress}</strong> va fi permanentă.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="rounded-md">Anulează</AlertDialogCancel>
                    <AlertDialogAction className="rounded-md" onClick={handleActivateEmail}>
                      Activează
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </CardContent>
      </Card>

      {/* Card 3: Semnătură Dealership */}
      <Card className="rounded-md">
        <CardHeader>
          <CardTitle className="text-base">Semnătură Dealership</CardTitle>
          <CardDescription>Semnătura companiei adăugată la toate emailurile trimise de echipă.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Semnătură (HTML)</Label>
            <Textarea
              placeholder="Ex: <p>Cu stimă,<br/>Echipa AutoLux</p>"
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              rows={4}
              className="rounded-md font-mono text-xs"
            />
          </div>
          <Separator />
          <div className="space-y-2">
            <Label>Footer legal (disclaimer)</Label>
            <Textarea
              placeholder="Ex: Acest email este confidențial. Dacă nu sunteți destinatarul, vă rugăm să îl ștergeți."
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              rows={3}
              className="rounded-md text-xs"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-md"
            onClick={handleSaveSignatureAndFooter}
          >
            Salvează semnătura și footer
          </Button>
        </CardContent>
      </Card>

      {/* Card 4: Urmărire Email */}
      <Card className="rounded-md">
        <CardHeader>
          <CardTitle className="text-base">Urmărire Email</CardTitle>
          <CardDescription>Urmărește deschiderile și click-urile pe emailurile trimise.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Urmărire deschideri</p>
              <p className="text-xs text-muted-foreground">
                Primește notificări când destinatarii deschid emailurile.
              </p>
            </div>
            <Switch
              checked={openTracking}
              onCheckedChange={setOpenTracking}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Urmărire click-uri</p>
              <p className="text-xs text-muted-foreground">
                Urmărește click-urile pe link-urile din emailuri.
              </p>
            </div>
            <Switch
              checked={clickTracking}
              onCheckedChange={setClickTracking}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-md"
            onClick={handleSaveTrackingSettings}
          >
            Salvează setările de urmărire
          </Button>
        </CardContent>
      </Card>

      {/* Card 5: Șabloane Email */}
      <Card className="rounded-md">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Șabloane Email</CardTitle>
            <CardDescription>Șabloane predefinite pentru emailurile frecvente.</CardDescription>
          </div>
          <Button
            size="sm"
            className="gap-1.5 rounded-md"
            onClick={() => openTemplateDialog()}
          >
            <Plus className="h-4 w-4" />
            Adaugă șablon
          </Button>
        </CardHeader>
        <CardContent>
          {templatesLoading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : templates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Niciun șablon creat. Creează primul șablon de email.
            </p>
          ) : (
            <div className="space-y-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between rounded-md border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">{tpl.name}</span>
                      <Badge variant="outline" className="text-xs shrink-0">
                        {CATEGORY_LABELS[tpl.category] || tpl.category}
                      </Badge>
                      {tpl.is_system && (
                        <Badge variant="secondary" className="text-xs shrink-0">
                          Sistem
                        </Badge>
                      )}
                    </div>
                    {tpl.variables.length > 0 && (
                      <p className="mt-0.5 text-xs text-muted-foreground truncate">
                        Variabile: {tpl.variables.join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openTemplateDialog(tpl)}
                      disabled={tpl.is_system}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          disabled={tpl.is_system}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="rounded-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle>Șterge șablon</AlertDialogTitle>
                          <AlertDialogDescription>
                            Ești sigur că vrei să ștergi șablonul „{tpl.name}"? Acțiunea este
                            ireversibilă.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="rounded-md">Anulează</AlertDialogCancel>
                          <AlertDialogAction
                            className="rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => handleDeleteTemplate(tpl.id)}
                          >
                            Șterge
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Template Create/Edit Dialog */}
      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="max-w-lg rounded-md">
          <DialogHeader>
            <DialogTitle>
              {editingTemplate ? 'Editează șablon' : 'Șablon nou'}
            </DialogTitle>
            <DialogDescription>
              {editingTemplate
                ? 'Modifică detaliile șablonului de email.'
                : 'Creează un șablon nou pentru emailuri.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nume *</Label>
              <Input
                value={templateForm.name}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, name: e.target.value })
                }
                placeholder="Ex: Bun venit client nou"
                className="rounded-md"
              />
            </div>
            <div className="space-y-2">
              <Label>Subiect *</Label>
              <Input
                value={templateForm.subject}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, subject: e.target.value })
                }
                placeholder="Ex: Bine ai venit la {{dealership_name}}"
                className="rounded-md"
              />
            </div>
            <div className="space-y-2">
              <Label>Categorie</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                value={templateForm.category}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, category: e.target.value })
                }
              >
                <option value="general">General</option>
                <option value="sales">Vânzări</option>
                <option value="service">Service</option>
                <option value="marketing">Marketing</option>
                <option value="follow_up">Follow-up</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>Conținut (HTML) *</Label>
              <Textarea
                value={templateForm.body_html}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, body_html: e.target.value })
                }
                placeholder="<p>Bună ziua {{customer_name}},</p>"
                rows={6}
                className="rounded-md font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label>Variabile (separate prin virgulă)</Label>
              <Input
                value={templateForm.variables}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, variables: e.target.value })
                }
                placeholder="customer_name, dealership_name, car_model"
                className="rounded-md"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTemplateDialogOpen(false)}
              className="rounded-md"
            >
              Anulează
            </Button>
            <Button onClick={handleSaveTemplate} className="rounded-md">
              {editingTemplate ? 'Salvează' : 'Creează'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
