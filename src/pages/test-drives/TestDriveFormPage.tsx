import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, ChevronsUpDown, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { type UseFormReturn, useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  type TestDriveFormValues,
  TestDriveFormFields,
  testDriveFormSchema,
  normalize,
  checkOverlap,
  hasActiveTestDrive,
} from '@/components/test-drives/TestDriveFormFields';
import {
  useAllTestDrives,
  useCreateTestDrive,
  useTestDriveById,
  useUpdateTestDrive,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCustomers } from '@/hooks/useCustomers';
import { type TestDriveNote, useTestDriveNotes } from '@/hooks/useTestDriveNotes';
import { cn, safeFormatDate } from '@/lib/utils';

// Page-level schema extends shared schema with customer_id, customer_feedback, and superRefine
const pageFormSchema = testDriveFormSchema
  .extend({
    customer_id: z.string().min(1, 'Selectează un client'),
    customer_feedback: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.test_drive_km_start !== undefined &&
      data.test_drive_km_end !== undefined &&
      data.test_drive_km_end < data.test_drive_km_start
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'KM final trebuie să fie mai mare sau egal cu KM plecare',
        path: ['test_drive_km_end'],
      });
    }
  });

type PageFormValues = z.infer<typeof pageFormSchema>;

const TestDriveFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const { data: testDriveData, isLoading: isLoadingTestDrive } = useTestDriveById(id || '');
  const { customers } = useCustomers();
  const { profile } = useAuth();
  const createTestDrive = useCreateTestDrive();
  const updateTestDrive = useUpdateTestDrive();
  const { data: allTestDrives = [] } = useAllTestDrives();

  // Notes & Feedback hooks (only active in edit mode)
  const {
    notes: existingNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useTestDriveNotes(isEditMode ? id! : null, 'note');
  const {
    notes: existingFeedback,
    isLoading: feedbackLoading,
    addNote: addFeedback,
    updateNote: updateFeedbackNote,
    deleteNote: deleteFeedback,
  } = useTestDriveNotes(isEditMode ? id! : null, 'feedback');

  const [customerSearch, setCustomerSearch] = useState('');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [newNoteText, setNewNoteText] = useState('');
  const [newFeedbackText, setNewFeedbackText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | null>(null);
  const [editingFeedbackContent, setEditingFeedbackContent] = useState('');

  const fixedCustomerId = !isEditMode ? searchParams.get('customerId') || undefined : undefined;

  const form = useForm<PageFormValues>({
    resolver: zodResolver(pageFormSchema),
    defaultValues: {
      customer_id: searchParams.get('customerId') || '',
      car_id: searchParams.get('carId') || '',
      test_drive_date: '',
      test_drive_route: '',
      test_drive_duration: undefined,
      test_drive_km_start: undefined,
      test_drive_km_end: undefined,
      assigned_agent_id: profile?.id || '',
      status: 'scheduled',
      test_drive_interested: false,
      notes: '',
      customer_feedback: '',
    },
  });

  // Pre-populate form in edit mode
  useEffect(() => {
    if (isEditMode && testDriveData) {
      form.reset({
        customer_id: testDriveData.customer_id || '',
        car_id: testDriveData.car_id || '',
        test_drive_date: testDriveData.test_drive_date
          ? new Date(testDriveData.test_drive_date).toISOString().slice(0, 16)
          : '',
        test_drive_route: testDriveData.test_drive_route || '',
        test_drive_duration: testDriveData.test_drive_duration || undefined,
        test_drive_km_start: testDriveData.test_drive_km_start ?? undefined,
        test_drive_km_end: testDriveData.test_drive_km_end ?? undefined,
        assigned_agent_id: testDriveData.assigned_agent_id || '',
        status: testDriveData.status || 'scheduled',
        test_drive_interested: testDriveData.test_drive_interested === true,
        notes: testDriveData.notes || '',
        customer_feedback: testDriveData.customer_feedback || '',
      });
    }
  }, [isEditMode, testDriveData, form]);

  const getCustomerLabel = (customer: (typeof customers)[0]) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || customer.email;
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
  };

  const onSubmit = async (values: PageFormValues) => {
    // Block if car is currently in an active test-drive
    if (
      values.car_id &&
      hasActiveTestDrive(allTestDrives, values.car_id, isEditMode ? id : undefined)
    ) {
      toast.error('Mașină indisponibilă', {
        description: 'Această mașină este deja într-un test drive activ. Finalizează-l mai întâi.',
      });
      return;
    }

    // Check for time overlap on the same car
    if (values.car_id && values.test_drive_date && values.test_drive_duration) {
      if (
        checkOverlap(
          allTestDrives,
          values.car_id,
          values.test_drive_date,
          values.test_drive_duration,
          isEditMode ? id : undefined
        )
      ) {
        toast.error('Suprapunere de program', {
          description: 'Această mașină are deja un test drive programat în intervalul selectat.',
        });
        return;
      }
    }

    if (isEditMode && id) {
      try {
        await updateTestDrive.mutateAsync({
          id,
          customer_id: values.customer_id || undefined,
          car_id: values.car_id || undefined,
          // notes omitted in edit mode — managed separately via useTestDriveNotes hook
          test_drive_date: values.test_drive_date || undefined,
          test_drive_route: values.test_drive_route || undefined,
          test_drive_duration: values.test_drive_duration || undefined,
          test_drive_km_start: values.test_drive_km_start || undefined,
          test_drive_km_end: values.test_drive_km_end || undefined,
          assigned_agent_id: values.assigned_agent_id || undefined,
          status: values.status || undefined,
          test_drive_interested: values.test_drive_interested || undefined,
        });
        navigate(`/test-drives/${id}`);
      } catch {
        // Error handled by mutation
      }
    } else {
      try {
        await createTestDrive.mutateAsync({
          customer_id: values.customer_id || undefined,
          car_id: values.car_id || undefined,
          notes: values.notes || undefined,
          customer_feedback: values.customer_feedback || undefined,
          test_drive_date: values.test_drive_date || undefined,
          test_drive_route: values.test_drive_route || undefined,
          test_drive_duration: values.test_drive_duration || undefined,
          test_drive_km_start: values.test_drive_km_start || undefined,
          test_drive_km_end: values.test_drive_km_end || undefined,
          assigned_agent_id: values.assigned_agent_id || undefined,
          status: values.status || undefined,
          test_drive_interested: values.test_drive_interested || undefined,
        });
        navigate('/test-drives');
      } catch {
        // Error handled by mutation
      }
    }
  };

  const isPending = createTestDrive.isPending || updateTestDrive.isPending;

  if (isEditMode && isLoadingTestDrive) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <Button
        variant="default"
        size="sm"
        onClick={() => navigate(isEditMode && id ? `/test-drives/${id}` : '/test-drives')}
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        {isEditMode ? 'Înapoi la test drive' : 'Înapoi la test drive-uri'}
      </Button>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold">
            {isEditMode ? 'Editează Test Drive' : 'Programează Test Drive'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEditMode
              ? 'Modifică datele test drive-ului'
              : 'Completează datele pentru noul test drive'}
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="space-y-4">
              {/* Shared form fields (customer slot + car, agent, date, route, duration, km, status, interested, notes) */}
              <TestDriveFormFields
                form={form as unknown as UseFormReturn<TestDriveFormValues>}
                fixedCarId={!isEditMode ? searchParams.get('carId') || undefined : undefined}
                customerSlot={
                  <FormField
                    control={form.control}
                    name="customer_id"
                    render={({ field }) => {
                      const selectedCustomer = customers.find((c) => c.id === field.value);
                      const filteredCustomers = customerSearch
                        ? customers.filter((c) =>
                            normalize(getCustomerLabel(c) || '').includes(normalize(customerSearch))
                          )
                        : customers;
                      return (
                        <FormItem className="flex flex-col">
                          <FormLabel>Client *</FormLabel>
                          <Popover
                            open={!fixedCustomerId && customerOpen}
                            onOpenChange={setCustomerOpen}
                          >
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  type="button"
                                  variant="outline"
                                  role="combobox"
                                  disabled={!!fixedCustomerId}
                                  aria-expanded={customerOpen}
                                  className={cn(
                                    'w-full justify-between font-normal overflow-hidden',
                                    !field.value && 'text-muted-foreground'
                                  )}
                                >
                                  <span className="truncate">
                                    {selectedCustomer
                                      ? getCustomerLabel(selectedCustomer)
                                      : 'Selectează clientul'}
                                  </span>
                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-[--radix-popover-trigger-width] p-0"
                              align="start"
                            >
                              <Command shouldFilter={false}>
                                <CommandInput
                                  placeholder="Caută client..."
                                  value={customerSearch}
                                  onValueChange={setCustomerSearch}
                                />
                                <CommandList>
                                  <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
                                  <CommandGroup>
                                    {filteredCustomers.map((customer) => (
                                      <CommandItem
                                        key={customer.id}
                                        value={customer.id}
                                        onSelect={() => {
                                          field.onChange(customer.id);
                                          setCustomerOpen(false);
                                          setCustomerSearch('');
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            'mr-2 h-4 w-4',
                                            field.value === customer.id
                                              ? 'opacity-100'
                                              : 'opacity-0'
                                          )}
                                        />
                                        {getCustomerLabel(customer)}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                }
                allTestDrives={allTestDrives}
                isEditMode={isEditMode}
                editingTestDriveId={id}
                extraCarIds={
                  isEditMode && testDriveData?.car_id ? [testDriveData.car_id] : undefined
                }
                hideNotes={isEditMode}
              />

              {/* Observații (edit mode uses notes management, create mode uses the shared notes field above) */}
              {isEditMode && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Observații
                  </h3>
                  <Textarea
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Scrie o notă nouă..."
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
                  {notesLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : (
                    existingNotes.length > 0 && (
                      <div className="space-y-2">
                        {existingNotes.map((note) => (
                          <FormNoteCard
                            key={note.id}
                            note={note}
                            isEditing={editingNoteId === note.id}
                            editContent={editingNoteContent}
                            onEditContentChange={setEditingNoteContent}
                            onStartEdit={() => {
                              setEditingNoteId(note.id);
                              setEditingNoteContent(note.content);
                            }}
                            onCancelEdit={() => setEditingNoteId(null)}
                            onSave={() => {
                              updateNote.mutate(
                                { noteId: note.id, content: editingNoteContent.trim() },
                                { onSuccess: () => setEditingNoteId(null) }
                              );
                            }}
                            onDelete={() => deleteNote.mutate(note.id)}
                            isSaving={updateNote.isPending}
                            isDeleting={deleteNote.isPending}
                          />
                        ))}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Feedback client */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Feedback client
                </h3>
                {isEditMode ? (
                  <>
                    <Textarea
                      value={newFeedbackText}
                      onChange={(e) => setNewFeedbackText(e.target.value)}
                      placeholder="Ce a spus clientul..."
                      rows={3}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!newFeedbackText.trim() || addFeedback.isPending}
                        onClick={() => {
                          if (!newFeedbackText.trim()) return;
                          addFeedback.mutate(newFeedbackText.trim(), {
                            onSuccess: () => setNewFeedbackText(''),
                          });
                        }}
                      >
                        {addFeedback.isPending ? 'Se adaugă...' : 'Adaugă feedback'}
                      </Button>
                    </div>
                    {feedbackLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-14 w-full" />
                        <Skeleton className="h-14 w-full" />
                      </div>
                    ) : (
                      existingFeedback.length > 0 && (
                        <div className="space-y-2">
                          {existingFeedback.map((note) => (
                            <FormNoteCard
                              key={note.id}
                              note={note}
                              isEditing={editingFeedbackId === note.id}
                              editContent={editingFeedbackContent}
                              onEditContentChange={setEditingFeedbackContent}
                              onStartEdit={() => {
                                setEditingFeedbackId(note.id);
                                setEditingFeedbackContent(note.content);
                              }}
                              onCancelEdit={() => setEditingFeedbackId(null)}
                              onSave={() => {
                                updateFeedbackNote.mutate(
                                  { noteId: note.id, content: editingFeedbackContent.trim() },
                                  { onSuccess: () => setEditingFeedbackId(null) }
                                );
                              }}
                              onDelete={() => deleteFeedback.mutate(note.id)}
                              isSaving={updateFeedbackNote.isPending}
                              isDeleting={deleteFeedback.isPending}
                            />
                          ))}
                        </div>
                      )
                    )}
                  </>
                ) : (
                  <FormField
                    control={form.control}
                    name="customer_feedback"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Textarea
                            placeholder="Ce a spus clientul despre mașină, experiență..."
                            className="resize-none"
                            rows={3}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-between pt-4 border-t">
              <div />
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(isEditMode && id ? `/test-drives/${id}` : '/test-drives')}
                >
                  Anulează
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {isPending ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Test Drive'}
                </Button>
              </div>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
};

export default TestDriveFormPage;

function FormNoteCard({
  note,
  isEditing,
  editContent,
  onEditContentChange,
  onStartEdit,
  onCancelEdit,
  onSave,
  onDelete,
  isSaving,
  isDeleting,
}: {
  note: TestDriveNote;
  isEditing: boolean;
  editContent: string;
  onEditContentChange: (v: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onDelete: () => void;
  isSaving: boolean;
  isDeleting: boolean;
}) {
  const { profile } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const createdTs = note.created_at ? new Date(note.created_at).getTime() : 0;
  const updatedTs = note.updated_at ? new Date(note.updated_at).getTime() : 0;
  const wasEdited = updatedTs > createdTs;

  return (
    <div className="rounded-md border bg-background p-3 space-y-2 overflow-hidden">
      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            value={editContent}
            onChange={(e) => onEditContentChange(e.target.value)}
            rows={3}
          />
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onCancelEdit}>
              <X className="h-3 w-3 mr-1" /> Anulează
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7"
              disabled={!editContent.trim() || isSaving}
              onClick={onSave}
            >
              <Check className="h-3 w-3 mr-1" /> {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {note.author?.full_name || 'Necunoscut'} &middot;{' '}
          {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm')}
          {wasEdited && ' (editat)'}
        </span>
        {note.created_by === profile?.id && !isEditing && (
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2"
              onClick={onStartEdit}
            >
              <Pencil className="h-3 w-3 mr-1" /> Editează
            </Button>
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <span className="text-destructive text-xs">Sigur?</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-destructive hover:text-destructive"
                  onClick={onDelete}
                  disabled={isDeleting}
                >
                  <Check className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5"
                  onClick={() => setConfirmDelete(false)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3 w-3 mr-1" /> Șterge
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
