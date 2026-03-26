import { Check, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Separator } from '@/components/ui/separator';
import { TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerNotes } from '@/hooks/useCustomerNotes';
import type { Customer } from '@/hooks/useCustomers';
import { safeFormatDate } from '@/lib/utils';

import type { CustomerFormData } from './customer-form-types';

interface MarketingTabProps {
  form: UseFormReturn<CustomerFormData>;
  customer: Customer | null;
}

export const MarketingTab = ({ form, customer }: MarketingTabProps) => {
  const { profile } = useAuth();
  const {
    notes: customerNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCustomerNotes(customer?.id || null);
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  const gdprConsent = form.watch('gdpr_consent');
  const marketingConsent = form.watch('marketing_consent');
  const marketingChannels = form.watch('marketing_consent_channels');

  return (
    <TabsContent value="marketing" className="space-y-4 mt-4">
      {/* GDPR Consent */}
      <FormField
        control={form.control}
        name="gdpr_consent"
        render={({ field }) => (
          <FormItem>
            <label
              className={`block rounded-lg border cursor-pointer transition-colors ${gdprConsent ? 'border-green-500 bg-green-500/5 dark:border-green-700' : 'border-border/50 bg-muted/20 hover:bg-muted/40'} p-4`}
            >
              <div className="flex items-start space-x-3">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  className="mt-0.5"
                />
                <div className="space-y-1">
                  <span className="text-sm font-medium leading-tight">
                    Consimțământ prelucrare date (GDPR)
                  </span>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Clientul a acceptat prelucrarea datelor personale conform Regulamentului (UE)
                    2016/679.
                  </p>
                  {gdprConsent && (
                    <p className="text-xs text-green-600 dark:text-green-400 font-medium">
                      Acord dat la:{' '}
                      {customer?.gdpr_consent_date
                        ? safeFormatDate(customer.gdpr_consent_date, 'dd MMMM yyyy')
                        : safeFormatDate(new Date().toISOString(), 'dd MMMM yyyy')}
                    </p>
                  )}
                </div>
              </div>
            </label>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Marketing Consent */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
          PREFERINȚE MARKETING
        </h4>
        <FormField
          control={form.control}
          name="marketing_consent"
          render={({ field }) => (
            <FormItem>
              <label
                className={`block rounded-md border p-4 cursor-pointer transition-colors bg-white dark:bg-background ${marketingConsent ? 'border-primary dark:border-primary' : 'border-border hover:bg-gray-50 dark:hover:bg-muted/50'}`}
              >
                <div className="flex items-start space-x-3">
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (!checked) {
                        form.setValue('marketing_consent_channels', []);
                      }
                    }}
                    className="mt-0.5"
                  />
                  <div className="space-y-1">
                    <span className="text-sm font-medium leading-tight">
                      Accept comunicări de marketing
                    </span>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Clientul acceptă să primească comunicări promoționale și oferte comerciale.
                    </p>
                  </div>
                </div>
              </label>
              <FormMessage />
            </FormItem>
          )}
        />
        {marketingConsent && (
          <div className="ml-7 space-y-2">
            <p className="text-xs text-muted-foreground font-medium">Canale acceptate:</p>
            {[
              { value: 'email', label: 'Email' },
              { value: 'sms', label: 'SMS' },
              { value: 'phone', label: 'Telefon' },
            ].map((channel) => (
              <label key={channel.value} className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={marketingChannels?.includes(channel.value) || false}
                  onCheckedChange={(checked) => {
                    const current = form.getValues('marketing_consent_channels') || [];
                    if (checked) {
                      form.setValue('marketing_consent_channels', [...current, channel.value]);
                    } else {
                      form.setValue(
                        'marketing_consent_channels',
                        current.filter((c) => c !== channel.value)
                      );
                    }
                  }}
                />
                <span className="text-sm">{channel.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* Notițe */}
      <h4 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
        NOTIȚE
      </h4>

      {customer?.id ? (
        <>
          {/* Add note form */}
          <div className="space-y-2">
            <Textarea
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="Scrie o notă nouă pentru acest client..."
              rows={3}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={!newNoteText.trim() || addNote.isPending}
                onClick={() => {
                  if (!newNoteText.trim()) return;
                  addNote.mutate(newNoteText.trim(), {
                    onSuccess: () => setNewNoteText(''),
                  });
                }}
              >
                {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
              </Button>
            </div>
          </div>

          {/* Existing notes as cards */}
          {notesLoading ? (
            <div className="space-y-2">
              <div className="h-12 rounded-md bg-muted animate-pulse" />
              <div className="h-12 rounded-md bg-muted animate-pulse" />
            </div>
          ) : customerNotes.length > 0 ? (
            <div className="space-y-3">
              {customerNotes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-md border p-3 space-y-2 bg-white dark:bg-background"
                >
                  {editingNoteId === note.id ? (
                    <div className="space-y-2">
                      <Textarea
                        value={editingNoteContent}
                        onChange={(e) => setEditingNoteContent(e.target.value)}
                        rows={3}
                      />
                      <div className="flex gap-2 justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7"
                          onClick={() => setEditingNoteId(null)}
                        >
                          <X className="h-3 w-3 mr-1" />
                          Anulează
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-7"
                          disabled={!editingNoteContent.trim() || updateNote.isPending}
                          onClick={() => {
                            updateNote.mutate(
                              { noteId: note.id, content: editingNoteContent.trim() },
                              { onSuccess: () => setEditingNoteId(null) }
                            );
                          }}
                        >
                          <Check className="h-3 w-3 mr-1" />
                          {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm whitespace-pre-line">{note.content}</p>
                  )}
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                      {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm') || ''}
                      {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                    </span>
                    {note.created_by === profile?.id && editingNoteId !== note.id && (
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2"
                          onClick={() => {
                            setEditingNoteId(note.id);
                            setEditingNoteContent(note.content);
                          }}
                        >
                          <Pencil className="h-3 w-3 mr-1" />
                          Editează
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-destructive hover:text-destructive"
                          onClick={() => deleteNote.mutate(note.id)}
                          disabled={deleteNote.isPending}
                        >
                          <Trash2 className="h-3 w-3 mr-1" />
                          Șterge
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notă inițială</FormLabel>
              <FormControl>
                <Textarea {...field} placeholder="Scrie o notă pentru acest client..." rows={3} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </TabsContent>
  );
};
