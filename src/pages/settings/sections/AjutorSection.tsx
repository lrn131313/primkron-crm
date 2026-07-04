import { AlertCircle, Clock, HelpCircle, Inbox, Loader2, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SupportAttachmentDropzone } from '@/components/support/SupportAttachmentDropzone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useSupportTickets } from '@/hooks/useSupportTickets';
import { SUPPORT_CATEGORIES, type SupportCategory } from '@/lib/supportLabels';
import { cn, safeFormatDate } from '@/lib/utils';

const COOLDOWN_MS = 30 * 60 * 1000;
const MAX_SUBJECT = 120;
const MAX_MESSAGE = 4000;

const STATUS_DOT: Record<string, string> = {
  new: 'bg-blue-500',
  in_progress: 'bg-amber-500',
  resolved: 'bg-green-500',
  closed: 'bg-slate-400',
};

const STATUS_TEXT: Record<string, string> = {
  new: 'Nou',
  in_progress: 'În lucru',
  resolved: 'Rezolvat',
  closed: 'Închis',
};

function AjutorSection() {
  const { myTickets, submit } = useSupportTickets();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportCategory>('question');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [now, setNow] = useState(() => Date.now());

  // Tick once a second purely to drive the cooldown countdown UI.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const lastCreatedAt = myTickets.data?.[0]?.created_at;
  const cooldownRemaining = useMemo(() => {
    if (!lastCreatedAt) return 0;
    const until = new Date(lastCreatedAt).getTime() + COOLDOWN_MS;
    return Math.max(0, until - now);
  }, [lastCreatedAt, now]);

  const inCooldown = cooldownRemaining > 0;
  const cooldownLabel = useMemo(() => {
    const total = Math.ceil(cooldownRemaining / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }, [cooldownRemaining]);

  const canSubmit =
    subject.trim().length > 0 && message.trim().length > 0 && !inCooldown && !submit.isPending;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await submit.mutateAsync({
        subject: subject.trim(),
        category,
        message: message.trim(),
        files,
      });
      // Reset only on success; the hook surfaces the success toast.
      setSubject('');
      setCategory('question');
      setMessage('');
      setFiles([]);
    } catch {
      // Hook already surfaces the exact error via toast; keep the form filled.
    }
  };

  return (
    <div className="space-y-6">
      {/* Support form */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-primary" />
            Trimite o solicitare de suport
          </h3>
        </div>

        <p className="text-sm text-muted-foreground mb-4">
          Ai o întrebare, o problemă sau o sugestie? Scrie-ne mai jos și echipa Primkron îți va
          răspunde. Poți atașa capturi de ecran pentru a explica mai ușor.
        </p>

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="support-subject" className="text-xs">
                Subiect
              </Label>
              <Input
                id="support-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value.slice(0, MAX_SUBJECT))}
                placeholder="Ex.: Nu pot încărca o factură"
                className="h-8 text-sm"
                disabled={submit.isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-category" className="text-xs">
                Categorie
              </Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as SupportCategory)}
                disabled={submit.isPending}
              >
                <SelectTrigger id="support-category" className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {/* 'account_deletion' is intentionally excluded: it originates
                      only from the owner-only flow in Setări → Cont. */}
                  {SUPPORT_CATEGORIES.filter((c) => c.code !== 'account_deletion').map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="support-message" className="text-xs">
              Mesaj
            </Label>
            <Textarea
              id="support-message"
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, MAX_MESSAGE))}
              placeholder="Descrie cât mai detaliat situația, pașii de reproducere și ce te-ai aștepta să se întâmple."
              className="min-h-28 text-sm"
              disabled={submit.isPending}
            />
            <p className="text-xs text-muted-foreground text-right">
              {message.length}/{MAX_MESSAGE}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Atașamente (opțional)</Label>
            <SupportAttachmentDropzone
              files={files}
              onChange={setFiles}
              disabled={submit.isPending}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            {inCooldown ? (
              <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Poți trimite o nouă solicitare în {cooldownLabel} (limită de o solicitare la 30 de
                minute).
              </p>
            ) : (
              <span className="text-xs text-muted-foreground">
                Limită: o solicitare la fiecare 30 de minute.
              </span>
            )}
            <Button onClick={handleSubmit} disabled={!canSubmit} className="shrink-0">
              {submit.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-1.5" />
              )}
              Trimite solicitarea
            </Button>
          </div>
        </div>
      </div>

      {/* My tickets */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Inbox className="h-4 w-4 text-primary" />
            Cererile mele
          </h3>
        </div>

        {myTickets.isLoading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : myTickets.isError ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <AlertCircle className="h-8 w-8 text-destructive" />
            <p className="text-sm text-muted-foreground">
              Nu am putut încărca solicitările tale. Reîncearcă mai târziu.
            </p>
          </div>
        ) : (myTickets.data?.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <Inbox className="h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Nu ai trimis încă nicio solicitare.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {myTickets.data?.map((t) => (
              <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{t.subject}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{t.message}</p>
                    <p className="text-xs text-muted-foreground/70 mt-1">
                      {safeFormatDate(t.created_at, 'dd MMM yyyy, HH:mm')}
                      {t.attachments?.length > 0 && ` · ${t.attachments.length} atașament(e)`}
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5 text-xs font-medium shrink-0 whitespace-nowrap">
                    <span
                      className={cn('h-2 w-2 rounded-full', STATUS_DOT[t.status] ?? 'bg-slate-400')}
                    />
                    {STATUS_TEXT[t.status] ?? t.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default AjutorSection;
