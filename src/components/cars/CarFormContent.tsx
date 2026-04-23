import {
  BadgeCheck,
  Banknote,
  Car as CarIcon,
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
import type { UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { CarMakeCombobox } from '@/components/ui/car-make-combobox';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { FormStepper } from '@/components/ui/form-stepper';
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
import { BasicInfoTab } from '@/features/car-form/components/basic/BasicInfoTab';
import { TechnicalSpecsTab } from '@/features/car-form/components/technical/TechnicalSpecsTab';
import { useCarFormInstance, useCarFormUi } from '@/features/car-form/context/CarFormContext';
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
  TRANSMISSIONS,
} from '@/hooks/useCarForm';
import { CarEquipmentTab } from './CarEquipmentTab';
import { ImageGalleryUploader } from './ImageGalleryUploader';

// ─── Component ──────────────────────────────────────────────────────────────

export const CarFormContent = () => {
  const { form, car, isEditMode, isSubmitting } = useCarFormInstance();
  const {
    activeTab,
    handleTabChange: onTabChange,
    visibleOtherCosts,
    setVisibleOtherCosts,
    selectedEquipment,
    setSelectedEquipment,
    customFeaturesText,
    setCustomFeaturesText,
    generateStock,
    imageProps,
    notesState,
  } = useCarFormUi();
  const { profile } = useAuth();

  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex w-full flex-col gap-5">
      <FormStepper steps={STEPS} activeStep={activeTab} onStepChange={onTabChange} />

      {/* ═══ Tab 1: Basic Info ═══ */}
      <BasicInfoTab />

      {/* ═══ Tab 2: Technical Specs ═══ */}
      <TechnicalSpecsTab />

      {/* ═══ Tab 3: Details ═══ */}
      <TabsContent
        value="detalii"
        className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden"
      >
        {/* Culori & Origine */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            Culori & Origine
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documente & Facturare
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-primary" />
            Înmatriculare & Certificate
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Starea Vehiculului
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Inspecție Internă
          </h3>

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
                  <label
                    className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${field.value ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60' : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'}`}
                  >
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    <span className="text-sm leading-none">Inspecție trecută</span>
                  </label>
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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Garanție Producător
          </h3>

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

        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-primary" />
            ITP
          </h3>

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

        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            RCA
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" />
            Intrastat
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Banknote className="h-4 w-4 text-primary" />
            Preț Achiziție
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            Costuri Suplimentare
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            Total & Vânzare
          </h3>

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
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Valoare & Piață
          </h3>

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
