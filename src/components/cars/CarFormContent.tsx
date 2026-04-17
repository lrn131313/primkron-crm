import type { UseMutationResult } from '@tanstack/react-query';
import {
  BadgeCheck,
  Banknote,
  Car as CarIcon,
  Check,
  ClipboardList,
  Cog,
  FileText,
  Globe,
  ImageIcon,
  Loader2,
  NotebookPen,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { Fragment } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { CarMakeCombobox } from '@/components/ui/car-make-combobox';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import {
  BODY_TYPES,
  type CarFormValues,
  COLOR_TYPES,
  CONDITIONS,
  DOORS,
  DRIVETRAINS,
  FUEL_TYPES,
  STATUSES,
  STEPS,
  TABS,
  type TabValue,
  TRANSMISSIONS,
} from '@/hooks/useCarForm';
import type { CarImage, PendingImage } from '@/hooks/useCarImages';
import type { CarNote } from '@/hooks/useCarNotes';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CarEquipmentTab } from './CarEquipmentTab';
import { ImageGalleryUploader } from './ImageGalleryUploader';

// ─── Props ──────────────────────────────────────────────────────────────────

interface CarFormContentProps {
  form: UseFormReturn<CarFormValues>;
  car: Car | null;
  activeTab: TabValue;
  onTabChange: (tab: string) => void;
  isSubmitting: boolean;
  // Price state
  visibleOtherCosts: number;
  setVisibleOtherCosts: (n: number) => void;
  // Equipment
  selectedEquipment: string[];
  setSelectedEquipment: (e: string[]) => void;
  customFeaturesText: string;
  setCustomFeaturesText: (t: string) => void;
  // Stock number generation (ADD only)
  generateStock?: { mutateAsync: () => Promise<string>; isPending: boolean };
  // Images
  imageProps: {
    existingImages: CarImage[];
    pendingImages: PendingImage[];
    onAddFiles: (files: File[]) => void;
    onRemovePending: (id: string) => void;
    onSetPrimaryPending: (id: string) => void;
    onDeleteExisting: (image: CarImage) => Promise<void>;
    onSetPrimaryExisting: (imageId: string) => Promise<void>;
    isUploading: boolean;
    isDeleting: boolean;
    disabled: boolean;
  };
  // Notes (edit mode only)
  notesState: {
    carNotes: CarNote[];
    notesLoading: boolean;
    newNote: string;
    setNewNote: (s: string) => void;
    editingNoteId: string | null;
    setEditingNoteId: (id: string | null) => void;
    editingNoteContent: string;
    setEditingNoteContent: (s: string) => void;
    addNote: UseMutationResult<CarNote, Error, string, unknown>;
    updateNote: UseMutationResult<void, Error, { noteId: string; content: string }, unknown>;
    deleteNote: UseMutationResult<void, Error, string, unknown>;
  } | null;
}

// ─── Component ──────────────────────────────────────────────────────────────

export const CarFormContent = ({
  form,
  car,
  activeTab,
  onTabChange,
  isSubmitting,
  visibleOtherCosts,
  setVisibleOtherCosts,
  selectedEquipment,
  setSelectedEquipment,
  customFeaturesText,
  setCustomFeaturesText,
  generateStock,
  imageProps,
  notesState,
}: CarFormContentProps) => {
  const isEditMode = !!car;
  const { profile } = useAuth();

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      {/* Step Indicator */}
      <div className="flex items-start justify-between">
        {STEPS.map((step, idx) => {
          const stepIdx = TABS.indexOf(step.value);
          const currentIdx = TABS.indexOf(activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;
          return (
            <Fragment key={step.value}>
              <button
                type="button"
                onClick={() => onTabChange(step.value)}
                className="flex flex-col items-center gap-1.5 min-w-[64px]"
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
                    isCompleted && 'bg-primary text-primary-foreground',
                    isActive &&
                      'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
                    !isCompleted && !isActive && 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                <p
                  className={cn(
                    'text-xs transition-colors text-center',
                    isActive ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'
                  )}
                >
                  {step.label}
                </p>
              </button>
              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-px mt-4 mx-3 transition-colors duration-300',
                    stepIdx < currentIdx ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      {/* ═══ Tab 1: Basic Info ═══ */}
      <TabsContent
        value="general"
        className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
      >
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <CarIcon className="h-4 w-4 text-primary" />
            Informații de Bază
          </p>

          <FormField
            control={form.control}
            name="vin"
            render={({ field }) => (
              <FormItem>
                <FormLabel>VIN *</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="WVWZZZ3CZWE123456"
                    className="h-8 text-sm uppercase"
                    maxLength={17}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="stock_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Număr Stoc *</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input {...field} placeholder="STK00001" className="h-8 text-sm" />
                    </FormControl>
                    {!isEditMode && generateStock && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="shrink-0 h-8 w-8"
                        title="Generează automat din setări"
                        disabled={generateStock.isPending}
                        onClick={async () => {
                          try {
                            const nr = await generateStock.mutateAsync();
                            field.onChange(nr);
                          } catch {
                            toast.error('Eroare la generarea numărului de stoc');
                          }
                        }}
                      >
                        {generateStock.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="vehicle_condition"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Condiție *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {CONDITIONS.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="make"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Marcă *</FormLabel>
                  <FormControl>
                    <CarMakeCombobox
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder="Selectează marca..."
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="model"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Model *</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Golf" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="year"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>An *</FormLabel>
                  <FormControl>
                    <Input {...field} type="number" min={1900} max={2030} className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="trim"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Versiune (Trim)</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="R-Line, Sport, etc." className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </TabsContent>

      {/* ═══ Tab 2: Technical Specs ═══ */}
      <TabsContent value="tehnic" className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden">
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Cog className="h-4 w-4 text-primary" />
            Date Tehnice
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="body_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tip Caroserie</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {BODY_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="engine"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motor</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="2.0 TDI, 1.5 TSI, etc."
                      className="h-8 text-sm"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="horsepower"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cai Putere (CP)</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="mileage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kilometraj</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="transmission"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Transmisie</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TRANSMISSIONS.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="drivetrain"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tracțiune</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {DRIVETRAINS.map((d) => (
                        <SelectItem key={d.value} value={d.value}>
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="fuel_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Combustibil</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {FUEL_TYPES.map((fuel) => (
                        <SelectItem key={fuel} value={fuel}>
                          {fuel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="fuel_economy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Consum</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="5.5L/100km" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary" />
            Date Identificare Motor
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="engine_serial"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Serie Motor</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="BA11011" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="engine_capacity_cc"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Capacitate (cmc)</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      placeholder="2487"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="emission_standard"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Norma Poluare</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Euro 6D" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="co2_emissions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Emisii CO2 (g/km)</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      placeholder="g/km"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Alte Date Tehnice
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="doors"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nr. Portiere</FormLabel>
                  <Select
                    onValueChange={(v) => field.onChange(v ? Number(v) : null)}
                    value={field.value?.toString() || ''}
                  >
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {DOORS.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="color_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tip Culoare</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {COLOR_TYPES.map((ct) => (
                        <SelectItem key={ct.value} value={ct.value}>
                          {ct.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="generation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Generație</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Mk7, F30, W205, etc." className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="first_registration_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Prima Înmatriculare</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="right_hand_drive"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Volan pe dreapta</span>
                </label>
              </FormItem>
            )}
          />
        </div>
      </TabsContent>

      {/* ═══ Tab 3: Details ═══ */}
      <TabsContent
        value="detalii"
        className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
      >
        {/* Culori & Origine */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            Culori & Origine
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="color_exterior"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Culoare Exterior</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Negru Metalic" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="color_interior"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Culoare Interior</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Piele Neagră" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="country_of_origin"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Țară Origine</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Germania" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="supplier"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Furnizor</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Nume furnizor" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="purchaser"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Cumpărător</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Nume cumpărător / firmă" className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Documente & Facturare */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documente & Facturare
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="invoice_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Număr Factură</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="FA-2024-001" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="invoice_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Data Factură</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="location_spot"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Locație Parcare</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="A1, B2, etc." className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Înmatriculare & Certificate */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-primary" />
            Înmatriculare & Certificate
          </p>

          <FormField
            control={form.control}
            name="registered_in_romania"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Înmatriculat în România</span>
                </label>
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="civ_series"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Seria CIV</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="T228977" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="registration_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nr. Înmatriculare</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="BV-99-ABC" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="certificat_autenticitate_seria"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Seria Certificat Autenticitate</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="ex: AA" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="certificat_autenticitate_numar"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nr. Certificat Autenticitate</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="ex: 123456" className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField
              control={form.control}
              name="num_keys"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nr. Chei</FormLabel>
                  <FormControl>
                    <Input {...field} type="number" min={0} className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="seats"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nr. Locuri</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      placeholder="5"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="fabrication_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Data Fabricației</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Stare Vehicul */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Starea Vehiculului
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="first_owner"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Primul proprietar (de nou)</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="no_accident"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Fără accident în istoric</span>
                  </label>
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="flood_damaged"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Daune inundație</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="frame_damage"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Daune șasiu / cadru</span>
                  </label>
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="accident_details"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Detalii Accidente / Daune</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    placeholder="Descriere accidente, reparații efectuate..."
                    rows={2}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="service_book"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Carte de service</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="vintage_car"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Mașină de epocă</span>
                  </label>
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="tuning"
            render={({ field }) => (
              <FormItem>
                <label
                  className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                >
                  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  <span className="text-sm leading-none">Tuning</span>
                </label>
              </FormItem>
            )}
          />
        </div>

        {/* Inspecție Internă */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Inspecție Internă
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <FormField
              control={form.control}
              name="inspection_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Data Inspecție</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="inspection_passed"
              render={({ field }) => (
                <FormItem>
                  <div className="flex flex-row items-center space-x-3 rounded-md border px-3 h-8 bg-background">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <span
                      className="font-medium text-sm leading-none cursor-pointer select-none"
                      onClick={() => field.onChange(!field.value)}
                      onKeyDown={() => {}}
                      role="button"
                      tabIndex={0}
                    >
                      Inspecție trecută
                    </span>
                  </div>
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="inspection_notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Observații Inspecție</FormLabel>
                <FormControl>
                  <Textarea {...field} placeholder="Observații din inspecția internă..." rows={2} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Garanție, ITP, RCA */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Garanție Producător
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="warranty_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Data Expirare Garanție</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="warranty_km"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Garanție km</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      placeholder="km"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-primary" />
            ITP
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="itp_expiry_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Data Expirare ITP</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="itp_certificate_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nr. Certificat ITP</FormLabel>
                  <FormControl>
                    <Input placeholder="ex: A-1234567" {...field} className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            RCA
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="rca_expiry_date"
              render={({ field }) => (
                <FormItem className="min-w-0 overflow-hidden">
                  <FormLabel>Data Expirare RCA</FormLabel>
                  <FormControl>
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date || null)}
                      placeholder="Selectează data"
                      className="h-8"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="rca_insurer"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Asigurător</FormLabel>
                  <FormControl>
                    <Input placeholder="ex: Euroins, Allianz" {...field} className="h-8 text-sm" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="rca_policy_number"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nr. Poliță RCA</FormLabel>
                <FormControl>
                  <Input placeholder="ex: RO/12/345678" {...field} className="h-8 text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Intrastat */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" />
            Intrastat
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="nc8_code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cod NC8</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="87032290"
                      maxLength={8}
                      className="h-8 text-sm"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="net_weight_kg"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Masa Netă (kg)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      placeholder="1500"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="transport_mode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mod Transport</FormLabel>
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="1">1 — Maritim</SelectItem>
                      <SelectItem value="2">2 — Feroviar</SelectItem>
                      <SelectItem value="3">3 — Rutier</SelectItem>
                      <SelectItem value="4">4 — Aerian</SelectItem>
                      <SelectItem value="5">5 — Poștal</SelectItem>
                      <SelectItem value="7">7 — Instalații fixe</SelectItem>
                      <SelectItem value="8">8 — Naval interior</SelectItem>
                      <SelectItem value="9">9 — Autopropulsie</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="delivery_conditions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Condiții Livrare</FormLabel>
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Incoterms" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="EXW">EXW — Franco fabrică</SelectItem>
                      <SelectItem value="FCA">FCA — Franco transportator</SelectItem>
                      <SelectItem value="CPT">CPT — Transport plătit până la</SelectItem>
                      <SelectItem value="CIP">CIP — Transport și asigurare plătite</SelectItem>
                      <SelectItem value="DAP">DAP — Livrat la destinație</SelectItem>
                      <SelectItem value="DPU">DPU — Livrat la destinație descărcat</SelectItem>
                      <SelectItem value="DDP">DDP — Livrat cu taxe vamale plătite</SelectItem>
                      <SelectItem value="FAS">FAS — Franco de-a lungul navei</SelectItem>
                      <SelectItem value="FOB">FOB — Franco la bord</SelectItem>
                      <SelectItem value="CFR">CFR — Cost și navlu</SelectItem>
                      <SelectItem value="CIF">CIF — Cost, asigurare, navlu</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="transaction_nature"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Natura Tranzacției</FormLabel>
                <Select value={field.value || ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="11">11 — Vânzare/cumpărare definitivă</SelectItem>
                    <SelectItem value="12">
                      12 — Vânzare/cumpărare directă de la/la persoane fizice
                    </SelectItem>
                    <SelectItem value="21">21 — Retur de bunuri</SelectItem>
                    <SelectItem value="22">22 — Înlocuire bunuri returnate</SelectItem>
                    <SelectItem value="31">31 — Leasing financiar</SelectItem>
                    <SelectItem value="91">91 — Alte tranzacții</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Notes — managed via detail page NotesTab (car_notes table) */}
      </TabsContent>

      {/* ═══ Tab 4: Pricing & Costs ═══ */}
      <TabsContent value="pret" className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden">
        {/* Preț Achiziție */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Banknote className="h-4 w-4 text-primary" />
            Preț Achiziție
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="price_ron"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Preț Achiziție (RON)</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        step={0.01}
                        className="pr-14 h-8 text-sm"
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : null)
                        }
                      />
                    </FormControl>
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                      RON
                    </span>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Costuri Suplimentare */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            Costuri Suplimentare
          </p>

          {/* Subcategory A: Pregătire Auto */}
          <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
            Pregătire Auto
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CostField form={form} name="cost_reconditioning" label="Recondiționare" />
            <CostField form={form} name="cost_detailing" label="Detailing" />
            <CostField form={form} name="cost_tires" label="Anvelope" />
            <CostField form={form} name="cost_maintenance" label="Mentenanță" />
          </div>

          {/* Subcategory B: Logistică & Acte */}
          <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
            Logistică & Acte
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CostField form={form} name="cost_transport" label="Transport" />
            <CostField form={form} name="cost_rar" label="Activități RAR" />
            <CostField form={form} name="cost_temp_plates" label="Numere Provizorii" />
            <CostField form={form} name="cost_tv" label="Cost T/V" />
          </div>

          {/* Subcategory C: Vânzare & Comisioane */}
          <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
            Vânzare & Comisioane
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CostField form={form} name="cost_buyer_commission" label="Comision Achizitor" />
            <CostField form={form} name="cost_sale_commission" label="Comision Vânzare" />
            <CostField form={form} name="cost_ad_platform" label="Publicare Anunț" />
            <CostField form={form} name="cost_rca" label="Asigurare RCA" />
            <CostField form={form} name="cost_warranty" label="Garanție Autoturism" />
          </div>

          {/* Subcategory D: Alte Costuri (dynamic repeater) */}
          <p className="text-xs font-medium text-muted-foreground/70 uppercase tracking-wide pt-2">
            Alte Costuri
          </p>
          <div className="space-y-3">
            {/* Cost suplimentar 1 */}
            {visibleOtherCosts >= 1 && (
              <div className="flex items-end gap-2">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <FormField
                    control={form.control}
                    name="cost_other_label"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Denumire cost suplimentar 1</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value || ''}
                            placeholder="ex: Polișare, Folie, etc."
                            className="h-8 text-sm"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="cost_other"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sumă</FormLabel>
                        <div className="relative">
                          <FormControl>
                            <Input
                              {...field}
                              type="number"
                              min={0}
                              step={0.01}
                              className="pr-14 h-8 text-sm"
                              value={field.value || ''}
                              onChange={(e) =>
                                field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                              }
                            />
                          </FormControl>
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                            RON
                          </span>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    if (visibleOtherCosts === 3) {
                      form.setValue('cost_other', form.getValues('cost_other_2'));
                      form.setValue('cost_other_label', form.getValues('cost_other_2_label'));
                      form.setValue('cost_other_2', form.getValues('cost_other_3'));
                      form.setValue('cost_other_2_label', form.getValues('cost_other_3_label'));
                      form.setValue('cost_other_3', 0);
                      form.setValue('cost_other_3_label', null);
                      setVisibleOtherCosts(2);
                    } else if (visibleOtherCosts === 2) {
                      form.setValue('cost_other', form.getValues('cost_other_2'));
                      form.setValue('cost_other_label', form.getValues('cost_other_2_label'));
                      form.setValue('cost_other_2', 0);
                      form.setValue('cost_other_2_label', null);
                      setVisibleOtherCosts(1);
                    } else {
                      form.setValue('cost_other', 0);
                      form.setValue('cost_other_label', null);
                      setVisibleOtherCosts(0);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}

            {/* Cost suplimentar 2 */}
            {visibleOtherCosts >= 2 && (
              <div className="flex items-end gap-2">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <FormField
                    control={form.control}
                    name="cost_other_2_label"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Denumire cost suplimentar 2</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value || ''}
                            placeholder="ex: Inscripționare, etc."
                            className="h-8 text-sm"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="cost_other_2"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sumă</FormLabel>
                        <div className="relative">
                          <FormControl>
                            <Input
                              {...field}
                              type="number"
                              min={0}
                              step={0.01}
                              className="pr-14 h-8 text-sm"
                              value={field.value || ''}
                              onChange={(e) =>
                                field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                              }
                            />
                          </FormControl>
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                            RON
                          </span>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    if (visibleOtherCosts === 3) {
                      form.setValue('cost_other_2', form.getValues('cost_other_3'));
                      form.setValue('cost_other_2_label', form.getValues('cost_other_3_label'));
                      form.setValue('cost_other_3', 0);
                      form.setValue('cost_other_3_label', null);
                      setVisibleOtherCosts(2);
                    } else {
                      form.setValue('cost_other_2', 0);
                      form.setValue('cost_other_2_label', null);
                      setVisibleOtherCosts(1);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}

            {/* Cost suplimentar 3 */}
            {visibleOtherCosts >= 3 && (
              <div className="flex items-end gap-2">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <FormField
                    control={form.control}
                    name="cost_other_3_label"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Denumire cost suplimentar 3</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value || ''}
                            placeholder="ex: Altele"
                            className="h-8 text-sm"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="cost_other_3"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sumă</FormLabel>
                        <div className="relative">
                          <FormControl>
                            <Input
                              {...field}
                              type="number"
                              min={0}
                              step={0.01}
                              className="pr-14 h-8 text-sm"
                              value={field.value || ''}
                              onChange={(e) =>
                                field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                              }
                            />
                          </FormControl>
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                            RON
                          </span>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mb-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    form.setValue('cost_other_3', 0);
                    form.setValue('cost_other_3_label', null);
                    setVisibleOtherCosts(2);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}

            {visibleOtherCosts < 3 && (
              <Button
                type="button"
                size="sm"
                className="h-8 text-sm"
                onClick={() => setVisibleOtherCosts(visibleOtherCosts + 1)}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Adaugă cost
              </Button>
            )}
          </div>
        </div>

        {/* Total & Vânzare */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            Total & Vânzare
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="total_cost"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cost Total</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        type="text"
                        readOnly
                        className="bg-muted font-semibold pr-14 h-8 text-sm"
                        value={
                          (field.value || 0) > 0
                            ? new Intl.NumberFormat('ro-RO', {
                                maximumFractionDigits: 2,
                              }).format(field.value || 0)
                            : ''
                        }
                      />
                    </FormControl>
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                      RON
                    </span>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="list_price"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs text-primary font-semibold">Preț Vânzare</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        step={0.01}
                        className="border-primary/30 ring-1 ring-primary/20 font-semibold pr-14 h-8 text-sm"
                        value={field.value || ''}
                        onChange={(e) =>
                          field.onChange(e.target.value === '' ? 0 : Number(e.target.value))
                        }
                      />
                    </FormControl>
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                      RON
                    </span>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="msrp"
            render={({ field }) => (
              <FormItem>
                <FormLabel>MSRP</FormLabel>
                <div className="relative">
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      step={0.01}
                      className="pr-14 h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                    RON
                  </span>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="vat_deductible"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">TVA Deductibil</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="negotiable"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Negociabil</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="leasing_takeover"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Predare leasing</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="tva_la_marja"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">TVA la marjă</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="financing_available"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Finanțare disponibilă</span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="featured"
              render={({ field }) => (
                <FormItem>
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Mașină promovată</span>
                  </label>
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Valoare & Piață */}
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Valoare & Piață
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="trade_in_value"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valoare la Schimb (RON)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="market_value_estimated"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valoare Estimată Piață (RON)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      className="h-8 text-sm"
                      value={field.value ?? ''}
                      onChange={(e) =>
                        field.onChange(e.target.value ? Number(e.target.value) : null)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="featured_until"
            render={({ field }) => (
              <FormItem className="min-w-0 overflow-hidden">
                <FormLabel>Promovat Până La</FormLabel>
                <FormControl>
                  <DatePicker
                    value={field.value ?? undefined}
                    onChange={(date) => field.onChange(date || null)}
                    placeholder="Selectează data"
                    className="h-8"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </TabsContent>

      {/* ═══ Tab 5: Equipment ═══ */}
      <TabsContent
        value="echipament"
        className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
      >
        <CarEquipmentTab
          selectedFeatures={selectedEquipment}
          customFeatures={customFeaturesText}
          onFeaturesChange={setSelectedEquipment}
          onCustomFeaturesChange={setCustomFeaturesText}
        />
      </TabsContent>

      {/* ═══ Tab 6: Images ═══ */}
      <TabsContent
        value="imagini"
        className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
      >
        <ImageGalleryUploader
          existingImages={imageProps.existingImages}
          pendingImages={imageProps.pendingImages}
          onAddFiles={imageProps.onAddFiles}
          onRemovePending={imageProps.onRemovePending}
          onSetPrimaryPending={imageProps.onSetPrimaryPending}
          onDeleteExisting={imageProps.onDeleteExisting}
          onSetPrimaryExisting={imageProps.onSetPrimaryExisting}
          isUploading={imageProps.isUploading}
          isDeleting={imageProps.isDeleting}
          disabled={imageProps.disabled}
        />
        {!isEditMode && imageProps.pendingImages.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Imaginile vor fi incarcate dupa salvarea masinii.
          </p>
        )}

        {/* Notes — managed via detail page NotesTab (car_notes table) */}
      </TabsContent>
    </Tabs>
  );
};

// ─── CostField Helper ───────────────────────────────────────────────────────

/** Reusable cost field with RON suffix to reduce repetition */
function CostField({
  form,
  name,
  label,
}: {
  form: UseFormReturn<CarFormValues>;
  name: keyof CarFormValues;
  label: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                {...field}
                type="number"
                min={0}
                step={0.01}
                className="pr-14 h-8 text-sm"
                value={(field.value as number) || ''}
                onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))}
              />
            </FormControl>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
              RON
            </span>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
