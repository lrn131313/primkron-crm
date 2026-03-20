import { useCallback, useRef, useState } from 'react';
import { Loader2, Paperclip, Plus, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmailRichEditor } from './EmailRichEditor';
import { EmailTemplatePicker } from './EmailTemplatePicker';
import { useEmailCompose } from '@/hooks/useEmailCompose';
import { supabase } from '@/integrations/supabase/client';
import type { ComposeEmailData, EmailTemplate } from '@/types/email';

interface EmailComposeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountId: string;
  replyTo?: {
    threadId: string;
    subject: string;
    messageId: string | null;
    references: string | null;
    toAddress: string;
  };
  onSend?: () => void;
  templates?: EmailTemplate[];
}

export function EmailCompose({
  open,
  onOpenChange,
  accountId,
  replyTo,
  onSend,
  templates = [],
}: EmailComposeProps) {
  const { sendEmail, isSending } = useEmailCompose();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [to, setTo] = useState(replyTo?.toAddress || '');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState(replyTo ? `Re: ${replyTo.subject.replace(/^Re:\s*/i, '')}` : '');
  const [bodyHtml, setBodyHtml] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');

  // Customer email autocomplete
  const { data: customerSuggestions } = useQuery({
    queryKey: ['email-customer-autocomplete', customerSearch],
    queryFn: async () => {
      if (customerSearch.length < 2) return [];
      const { data, error } = await supabase
        .from('customers')
        .select('id, first_name, last_name, email')
        .not('email', 'is', null)
        .or(`first_name.ilike.%${customerSearch.replace(/,/g, '')}%,last_name.ilike.%${customerSearch.replace(/,/g, '')}%,email.ilike.%${customerSearch.replace(/,/g, '')}%`)
        .limit(5);
      if (error) return [];
      return data || [];
    },
    enabled: customerSearch.length >= 2 && !to.includes('@'),
  });

  const handleEditorChange = useCallback((html: string, text: string) => {
    setBodyHtml(html);
    setBodyText(text);
  }, []);

  const handleTemplateSelect = useCallback((template: EmailTemplate) => {
    setSubject(template.subject);
    setBodyHtml(template.body_html);
    setBodyText(''); // Will be populated by editor
  }, []);

  const handleFileDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    setAttachments((prev) => [...prev, ...files]);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setAttachments((prev) => [...prev, ...Array.from(e.target.files!)]);
    }
  }, []);

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleSend = async () => {
    if (!to.trim() || !subject.trim()) return;

    const toAddresses = to.split(',').map((a) => a.trim()).filter(Boolean);
    const ccAddresses = cc ? cc.split(',').map((a) => a.trim()).filter(Boolean) : undefined;
    const bccAddresses = bcc ? bcc.split(',').map((a) => a.trim()).filter(Boolean) : undefined;

    const data: ComposeEmailData & { thread_id?: string } = {
      account_id: accountId,
      to: toAddresses,
      cc: ccAddresses,
      bcc: bccAddresses,
      subject,
      body_html: bodyHtml,
      body_text: bodyText,
      in_reply_to: replyTo?.messageId || undefined,
      references: replyTo?.references || undefined,
      thread_id: replyTo?.threadId,
      attachments,
    };

    await sendEmail(data);
    onOpenChange(false);
    onSend?.();

    // Reset form
    setTo('');
    setCc('');
    setBcc('');
    setSubject('');
    setBodyHtml('');
    setBodyText('');
    setAttachments([]);
    setShowCcBcc(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col rounded-md">
        <DialogHeader>
          <DialogTitle>
            {replyTo ? 'Răspunde' : 'Email nou'}
          </DialogTitle>
        </DialogHeader>

        <div
          className="flex-1 space-y-3 overflow-y-auto"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleFileDrop}
        >
          {/* To */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="email-to">Către</Label>
              {!showCcBcc && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs h-6"
                  onClick={() => setShowCcBcc(true)}
                >
                  CC/BCC
                </Button>
              )}
            </div>
            <div className="relative">
              <Input
                id="email-to"
                placeholder="email@exemplu.com"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setCustomerSearch(e.target.value);
                }}
                className="rounded-md"
              />
              {customerSuggestions && customerSuggestions.length > 0 && !to.includes('@') && (
                <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-md border bg-popover p-1 shadow-md">
                  {customerSuggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="w-full text-left rounded-md px-2 py-1.5 text-sm hover:bg-accent transition-colors"
                      onClick={() => {
                        setTo(c.email);
                        setCustomerSearch('');
                      }}
                    >
                      <span className="font-medium">{c.first_name} {c.last_name}</span>
                      <span className="text-muted-foreground ml-2">{c.email}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* CC/BCC */}
          {showCcBcc && (
            <>
              <div className="space-y-1">
                <Label htmlFor="email-cc">CC</Label>
                <Input
                  id="email-cc"
                  placeholder="email@exemplu.com"
                  value={cc}
                  onChange={(e) => setCc(e.target.value)}
                  className="rounded-md"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="email-bcc">BCC</Label>
                <Input
                  id="email-bcc"
                  placeholder="email@exemplu.com"
                  value={bcc}
                  onChange={(e) => setBcc(e.target.value)}
                  className="rounded-md"
                />
              </div>
            </>
          )}

          {/* Subject */}
          <div className="space-y-1">
            <Label htmlFor="email-subject">Subiect</Label>
            <Input
              id="email-subject"
              placeholder="Subiectul email-ului"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-md"
            />
          </div>

          {/* Template picker */}
          {templates.length > 0 && !replyTo && (
            <div className="space-y-1">
              <Label>Șablon</Label>
              <EmailTemplatePicker templates={templates} onSelect={handleTemplateSelect} />
            </div>
          )}

          {/* Rich text editor */}
          <div className="space-y-1">
            <Label>Mesaj</Label>
            <EmailRichEditor
              content={bodyHtml}
              onChange={handleEditorChange}
              placeholder="Scrie mesajul..."
              minHeight="180px"
            />
          </div>

          {/* Attachments */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-md"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className="h-3.5 w-3.5 mr-1.5" />
                Atașament
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileSelect}
              />
              <span className="text-xs text-muted-foreground">
                sau trage fișiere aici
              </span>
            </div>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((file, i) => (
                  <div
                    key={`${file.name}-${i}`}
                    className="flex items-center gap-1.5 rounded-md border bg-muted/30 px-2 py-1 text-xs"
                  >
                    <span className="truncate max-w-[120px]">{file.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 shrink-0"
                      onClick={() => removeAttachment(i)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-md"
          >
            Anulează
          </Button>
          <Button
            onClick={handleSend}
            disabled={isSending || !to.trim() || !subject.trim()}
            className="rounded-md"
          >
            {isSending ? (
              <>
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                Se trimite...
              </>
            ) : (
              'Trimite'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
