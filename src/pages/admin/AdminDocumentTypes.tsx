import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  type DocumentType,
  getDocumentTypeIcon,
  slugifyDocumentTypeLabel,
  useAllDocumentTypes,
  useCreateDocumentType,
  useDeleteDocumentType,
  useUpdateDocumentType,
} from '@/hooks/useDocumentTypes';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';

/**
 * T1.3 — Admin UI for the document_types registry.
 *
 * Lists every type (globals + per-dealer customs). Admin can:
 *   - Add a new global type.
 *   - Edit label, description, category, icon, requires flags, order, active.
 *   - Delete (FK to contracts.document_type is loose — caller verifies
 *     no orphans before destructive delete; we surface a count).
 *
 * Per-dealer scope creation is intentionally NOT exposed in v1 — admin
 * creates per-dealer types from the upload intray (auto-prompt when
 * processing a custom-type upload).
 */

const ICON_OPTIONS = [
  'FileText',
  'Car',
  'Building2',
  'Tag',
  'FileSpreadsheet',
  'FileCheck',
  'FileX',
  'FileQuestion',
  'FileCheck2',
];
const CATEGORY_OPTIONS: { value: NonNullable<DocumentType['category']>; label: string }[] = [
  { value: 'vanzare', label: 'Vânzare' },
  { value: 'fiscal', label: 'Fiscal' },
  { value: 'test_drive', label: 'Test Drive' },
  { value: 'altele', label: 'Altele' },
];

interface FormState {
  slug: string;
  slugTouched: boolean;
  label: string;
  description: string;
  category: NonNullable<DocumentType['category']>;
  icon: string;
  requires_customer: boolean;
  requires_car: boolean;
  display_order: number;
  is_active: boolean;
}

const emptyForm = (): FormState => ({
  slug: '',
  slugTouched: false,
  label: '',
  description: '',
  category: 'altele',
  icon: 'FileText',
  requires_customer: true,
  requires_car: true,
  display_order: 1000,
  is_active: true,
});

export default function AdminDocumentTypes() {
  const { data: types = [], isLoading } = useAllDocumentTypes();
  const createMut = useCreateDocumentType();
  const updateMut = useUpdateDocumentType();
  const deleteMut = useDeleteDocumentType();

  const [editing, setEditing] = useState<DocumentType | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentType | null>(null);
  // Ce se DESENEAZĂ în fereastra de ștergere vine de aici, nu din `deleteTarget`.
  // Radix o ține montată ~150 ms cât ține animația de dispariție, iar în
  // milisecundele alea ținta e deja goală — măsurat pe „Ofertă Autorulat":
  // titlul trecea de la `Șterge tipul "Ofertă Autorulat"?` la `Șterge tipul ""?`
  // exact la 15 ms. Ce se EXECUTĂ rămâne pe ținta vie.
  const tintaDesenata = useTintaFerestrei(deleteTarget);

  const grouped = useMemo(() => {
    const globals = types.filter((t) => t.dealership_id === null);
    const perDealer = types.filter((t) => t.dealership_id !== null);
    return { globals, perDealer };
  }, [types]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setOpen(true);
  };

  const openEdit = (t: DocumentType) => {
    setEditing(t);
    setForm({
      slug: t.slug,
      slugTouched: true,
      label: t.label,
      description: t.description ?? '',
      category: (t.category ?? 'altele') as NonNullable<DocumentType['category']>,
      icon: t.icon ?? 'FileText',
      requires_customer: t.requires_customer,
      requires_car: t.requires_car,
      display_order: t.display_order,
      is_active: t.is_active,
    });
    setOpen(true);
  };

  const handleLabelChange = (label: string) => {
    setForm((prev) => ({
      ...prev,
      label,
      slug: prev.slugTouched ? prev.slug : slugifyDocumentTypeLabel(label),
    }));
  };

  const handleSubmit = async () => {
    if (!form.label.trim() || !form.slug.trim()) return;
    try {
      if (editing) {
        await updateMut.mutateAsync({
          id: editing.id,
          label: form.label.trim(),
          description: form.description.trim() || null,
          category: form.category,
          icon: form.icon,
          requires_customer: form.requires_customer,
          requires_car: form.requires_car,
          display_order: form.display_order,
          is_active: form.is_active,
        });
      } else {
        await createMut.mutateAsync({
          slug: form.slug.trim(),
          label: form.label.trim(),
          description: form.description.trim() || null,
          category: form.category,
          icon: form.icon,
          requires_customer: form.requires_customer,
          requires_car: form.requires_car,
          display_order: form.display_order,
        });
      }
      setOpen(false);
    } catch {
      // toasted
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMut.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
    } catch {
      // toasted
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2 min-h-8">
        <p className="text-sm text-muted-foreground">
          Tipurile globale sunt vizibile pentru toți dealerii. Cele per-dealer apar doar la dealerul
          respectiv.
        </p>
        <Button type="button" size="sm" className="h-8" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1.5" />
          Tip nou
        </Button>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : (
        <>
          <Section
            title="Tipuri globale"
            types={grouped.globals}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
          />
          {grouped.perDealer.length > 0 && (
            <Section
              title="Tipuri per-dealer"
              types={grouped.perDealer}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
            />
          )}
        </>
      )}

      {/* Add / Edit dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editează tip' : 'Tip nou'}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="dt-label">Etichetă *</Label>
              <Input
                id="dt-label"
                className="h-8 text-sm"
                value={form.label}
                onChange={(e) => handleLabelChange(e.target.value)}
                placeholder="Ex: Anexă comodat speciale"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="dt-slug">Slug *</Label>
              <Input
                id="dt-slug"
                className="h-8 text-sm font-mono"
                value={form.slug}
                disabled={!!editing}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    slug: slugifyDocumentTypeLabel(e.target.value),
                    slugTouched: true,
                  }))
                }
                placeholder="ex: anexa_comodat"
              />
              <p className="text-xs text-muted-foreground">
                {editing
                  ? 'Slug-ul nu poate fi modificat după creare (ar rupe contractele existente).'
                  : 'Auto-derivat din etichetă. Doar litere mici, cifre și _.'}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="dt-desc">Descriere</Label>
              <Textarea
                id="dt-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="O frază scurtă afișată sub etichetă."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="dt-cat">Categorie</Label>
                <Select
                  value={form.category}
                  onValueChange={(v) =>
                    setForm((p) => ({ ...p, category: v as NonNullable<DocumentType['category']> }))
                  }
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="dt-icon">Icon</Label>
                <Select
                  value={form.icon}
                  onValueChange={(v) => setForm((p) => ({ ...p, icon: v }))}
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ICON_OPTIONS.map((i) => (
                      <SelectItem key={i} value={i}>
                        {i}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.requires_customer}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, requires_customer: v === true }))}
                />
                Necesită client
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.requires_car}
                  onCheckedChange={(v) => setForm((p) => ({ ...p, requires_car: v === true }))}
                />
                Necesită mașină
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="dt-order">Ordine afișare</Label>
                <Input
                  id="dt-order"
                  type="number"
                  className="h-8 text-sm"
                  value={form.display_order}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, display_order: Number(e.target.value) || 1000 }))
                  }
                />
              </div>
              {editing && (
                <label className="flex items-end gap-2 text-sm pb-1.5">
                  <Checkbox
                    checked={form.is_active}
                    onCheckedChange={(v) => setForm((p) => ({ ...p, is_active: v === true }))}
                  />
                  Activ
                </label>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Anulează
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSubmit}
              disabled={
                !form.label.trim() ||
                !form.slug.trim() ||
                createMut.isPending ||
                updateMut.isPending
              }
            >
              {(createMut.isPending || updateMut.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {editing ? 'Salvează' : 'Creează'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge tipul "{tintaDesenata?.label}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Tipul va fi șters definitiv. Contractele existente cu acest slug vor rămâne intacte
              dar nu vor mai apărea în liste. Pentru reactivare, recreează cu același slug. Pentru
              păstrare temporară, mai bine "Editează" → "Activ: dezactivat".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface SectionProps {
  title: string;
  types: DocumentType[];
  onEdit: (t: DocumentType) => void;
  onDelete: (t: DocumentType) => void;
}

function Section({ title, types, onEdit, onDelete }: SectionProps) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">
        {title} <span className="text-muted-foreground font-normal">({types.length})</span>
      </h3>
      <div className="rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '30%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Slug</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Categorie</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Cerințe</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Ordine</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wider whitespace-nowrap">
                Acțiuni
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7}>
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Niciun tip definit.
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              types.map((t) => {
                const Icon = getDocumentTypeIcon(t.icon);
                const reqs = [
                  t.requires_customer ? 'Client' : null,
                  t.requires_car ? 'Mașină' : null,
                ].filter(Boolean);
                return (
                  <TableRow
                    key={t.id}
                    className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                  >
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex items-center justify-center rounded-md w-7 h-7 shrink-0 bg-primary/10 text-primary">
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="block truncate text-sm">{t.label}</span>
                          {t.description && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {t.description}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{t.slug}</TableCell>
                    <TableCell className="text-xs">
                      {CATEGORY_OPTIONS.find((c) => c.value === t.category)?.label ??
                        t.category ??
                        '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {reqs.length ? reqs.join(', ') : '—'}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{t.display_order}</TableCell>
                    <TableCell>
                      <Badge variant={t.is_active ? 'default' : 'outline'}>
                        {t.is_active ? 'Activ' : 'Inactiv'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => onEdit(t)}
                          title="Editează"
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => onDelete(t)}
                          title="Șterge"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
