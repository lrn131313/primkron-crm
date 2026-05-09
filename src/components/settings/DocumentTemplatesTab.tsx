import {
  CheckCircle2,
  Eye,
  Loader2,
  MessageSquare,
  Pencil,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { CONTRACT_TYPES, type ContractType } from '@/hooks/useContracts';
import {
  type DocumentTemplate,
  useDeleteDocumentTemplate,
  useDocumentTemplates,
} from '@/hooks/useDocumentTemplates';
import { cn, safeFormatDate } from '@/lib/utils';

/**
 * D-U6 Slice 6 — Per-document-type template manager.
 *
 * Two visibility modes (T1.1):
 *   - saas_admin: full edit access ("Personalizează" / "Editează" /
 *     "Resetează"). This is the legacy behavior for the SaaS owner.
 *   - dealer (any other role): read-only ("Vezi șablon") + intray
 *     modification request ("Solicită modificare"). Dealer never edits
 *     a template directly; all changes go through the saas_admin queue.
 *
 * The dealer's "Solicită modificare" click bubbles up to the parent
 * (DocumentsSection) via `onRequestModification`, which then prefills
 * the DocumentUploadIntrayCard.
 */

export interface ModificationRequestPrefill {
  documentType: ContractType;
  templateId: string | null;
  templateLabel: string;
}

interface DocumentTemplatesTabProps {
  onRequestModification?: (prefill: ModificationRequestPrefill) => void;
}

export function DocumentTemplatesTab({ onRequestModification }: DocumentTemplatesTabProps) {
  const { data: templates = [], isLoading } = useDocumentTemplates();
  const deleteMutation = useDeleteDocumentTemplate();
  const navigate = useNavigate();
  const { role } = useAuth();
  const isSaasAdmin = role === 'saas_admin';
  const [resetTarget, setResetTarget] = useState<DocumentTemplate | null>(null);

  const byType = new Map(templates.map((t) => [t.document_type, t] as const));

  const handleEdit = (type: ContractType) => {
    navigate(`/setari/documente/sablon/${type}`);
  };

  const handlePreview = (type: ContractType) => {
    navigate(`/setari/documente/sablon/${type}?readonly=1`);
  };

  const handleResetConfirm = async () => {
    if (!resetTarget) return;
    try {
      await deleteMutation.mutateAsync(resetTarget.id);
      setResetTarget(null);
    } catch {
      // mutation toasts on its own
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Șabloane documente
          </h3>
        </div>
      </div>

      <p className="text-sm text-muted-foreground mb-4">
        {isSaasAdmin
          ? 'Personalizează conținutul fiecărui tip de document. Când există un șablon personalizat, toate contractele noi de tipul respectiv vor pleca de la el. Câmpurile dinamice (chip-uri: nume client, mașină, preț etc.) sunt completate automat la creare.'
          : 'Vezi șabloanele tale active. Pentru orice modificare (clauze, formulări, articole noi), trimite o solicitare echipei PrimKron — o procesăm în maxim 48h.'}
      </p>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {CONTRACT_TYPES.map((type) => {
            const template = byType.get(type.value);
            const Icon = type.icon;
            return (
              <li
                key={type.value}
                className={cn(
                  'flex items-center gap-3 rounded-md border p-3 transition-colors',
                  template
                    ? 'border-primary/30 bg-primary/5'
                    : 'border-border bg-card hover:bg-muted/30'
                )}
              >
                <div
                  className={cn(
                    'flex items-center justify-center rounded-md w-9 h-9 shrink-0',
                    template ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{type.label}</span>
                    {template ? (
                      <Badge
                        variant="outline"
                        className="border-primary/30 bg-primary/10 text-primary"
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Personalizat
                      </Badge>
                    ) : (
                      <Badge variant="outline">Default</Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {template ? (
                      <>
                        Ultima modificare:{' '}
                        {safeFormatDate(template.updated_at, 'dd MMM yyyy HH:mm')}
                        {' · '}v{template.version}
                      </>
                    ) : (
                      type.description
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isSaasAdmin ? (
                    <>
                      {template && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8"
                          onClick={() => setResetTarget(template)}
                          disabled={deleteMutation.isPending}
                        >
                          <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                          Resetează
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        className="h-8"
                        onClick={() => handleEdit(type.value)}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1.5" />
                        {template ? 'Editează' : 'Personalizează'}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => handlePreview(type.value)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1.5" />
                        Vezi șablon
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8"
                        onClick={() =>
                          onRequestModification?.({
                            documentType: type.value,
                            templateId: template?.id ?? null,
                            templateLabel: type.label,
                          })
                        }
                      >
                        <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                        Solicită modificare
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Reset confirmation (admin-only) */}
      <AlertDialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resetează șablonul?</AlertDialogTitle>
            <AlertDialogDescription>
              Șablonul personalizat pentru{' '}
              <strong>
                {CONTRACT_TYPES.find((t) => t.value === resetTarget?.document_type)?.label}
              </strong>{' '}
              va fi șters definitiv. Contractele noi de acest tip vor folosi șablonul implicit.
              Contractele deja create nu sunt afectate.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleResetConfirm}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Resetează
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
