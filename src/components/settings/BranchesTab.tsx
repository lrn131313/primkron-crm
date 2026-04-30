import {
  Building2,
  Mail,
  MapPin,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { Branch, BranchFormData } from '@/hooks/useBranches';
import {
  useBranches,
  useCreateBranch,
  useDeleteBranch,
  useUpdateBranch,
} from '@/hooks/useBranches';

const emptyForm: BranchFormData = {
  name: '',
  code: '',
  address: '',
  city: '',
  county: '',
  phone: '',
  email: '',
  is_active: true,
};

export const BranchesTab = () => {
  const { data: branches, isLoading } = useBranches();
  const createBranch = useCreateBranch();
  const updateBranch = useUpdateBranch();
  const deleteBranch = useDeleteBranch();

  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchFormData>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);

  const filtered = (branches ?? []).filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.city?.toLowerCase().includes(search.toLowerCase()) ||
      b.code?.toLowerCase().includes(search.toLowerCase())
  );

  const openCreate = () => {
    setEditingBranch(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (branch: Branch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      code: branch.code ?? '',
      address: branch.address ?? '',
      city: branch.city ?? '',
      county: branch.county ?? '',
      phone: branch.phone ?? '',
      email: branch.email ?? '',
      is_active: branch.is_active,
    });
    setDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!form.name.trim()) return;

    const payload: BranchFormData = {
      ...form,
      code: form.code || null,
      address: form.address || null,
      city: form.city || null,
      county: form.county || null,
      phone: form.phone || null,
      email: form.email || null,
    };

    if (editingBranch) {
      updateBranch.mutate(
        { id: editingBranch.id, ...payload },
        { onSuccess: () => setDialogOpen(false) }
      );
    } else {
      createBranch.mutate(payload, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteBranch.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  };

  const updateField = (field: keyof BranchFormData, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-4">
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-5 w-5" />
          Puncte de lucru
        </CardTitle>
        <Button size="sm" className="h-8" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" />
          Adaugă
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută punct de lucru..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-8 text-sm"
          />
        </div>

        {/* List */}
        {isLoading ? (
          <p className="text-sm text-muted-foreground text-center py-8">Se încarcă...</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            {branches?.length === 0
              ? 'Nu ai puncte de lucru configurate.'
              : 'Niciun rezultat găsit.'}
          </p>
        ) : (
          <div className="space-y-2">
            {filtered.map((branch) => (
              <div
                key={branch.id}
                className="flex items-center justify-between gap-3 rounded-md border p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{branch.name}</span>
                    {branch.code && (
                      <Badge variant="outline" className="text-xs shrink-0">
                        {branch.code}
                      </Badge>
                    )}
                    {!branch.is_active && (
                      <Badge variant="secondary" className="text-xs shrink-0">
                        Inactiv
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-muted-foreground">
                    {(branch.city || branch.county) && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {[branch.city, branch.county].filter(Boolean).join(', ')}
                      </span>
                    )}
                    {branch.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {branch.phone}
                      </span>
                    )}
                    {branch.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        {branch.email}
                      </span>
                    )}
                  </div>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openEdit(branch)}>
                      <Pencil className="mr-2 h-4 w-4" />
                      Editează
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => setDeleteTarget(branch)}
                      className="text-destructive"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Șterge
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Create / Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingBranch ? 'Editează punct de lucru' : 'Adaugă punct de lucru'}
            </DialogTitle>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="branch-name">Nume *</Label>
                <Input
                  id="branch-name"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="ex: Sediu Central"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-code">Cod</Label>
                <Input
                  id="branch-code"
                  value={form.code ?? ''}
                  onChange={(e) => updateField('code', e.target.value)}
                  placeholder="ex: BUC-01"
                  className="h-8 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="branch-address">Adresă</Label>
              <Input
                id="branch-address"
                value={form.address ?? ''}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="Strada, nr."
                className="h-8 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="branch-city">Oraș</Label>
                <Input
                  id="branch-city"
                  value={form.city ?? ''}
                  onChange={(e) => updateField('city', e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-county">Județ</Label>
                <Input
                  id="branch-county"
                  value={form.county ?? ''}
                  onChange={(e) => updateField('county', e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="branch-phone">Telefon</Label>
                <Input
                  id="branch-phone"
                  value={form.phone ?? ''}
                  onChange={(e) => updateField('phone', e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-email">Email</Label>
                <Input
                  id="branch-email"
                  type="email"
                  value={form.email ?? ''}
                  onChange={(e) => updateField('email', e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
            </div>

            {editingBranch && (
              <div className="flex items-center gap-3">
                <Switch
                  id="branch-active"
                  checked={form.is_active}
                  onCheckedChange={(val) => updateField('is_active', val)}
                />
                <Label htmlFor="branch-active">Activ</Label>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setDialogOpen(false)}
            >
              <X className="h-4 w-4 mr-2" />
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8"
              onClick={handleSubmit}
              disabled={!form.name.trim() || createBranch.isPending || updateBranch.isPending}
            >
              {editingBranch ? (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Salvează
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 mr-2" />
                  Adaugă
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge punct de lucru</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi punctul de lucru &quot;{deleteTarget?.name}&quot;?
              Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8">Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};
