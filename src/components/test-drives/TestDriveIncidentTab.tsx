import {
  AlertTriangle,
  Camera,
  Download,
  ExternalLink,
  FileText,
  ImagePlus,
  Pencil,
  Shield,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import {
  type IncidentAttachment,
  useCreateIncident,
  useDeleteIncidentFile,
  useTestDriveIncident,
  useUpdateIncident,
  useUploadIncidentFile,
} from '@/hooks/useTestDriveIncident';
import { type IncidentFormData, IncidentReportDialog } from './IncidentReportDialog';

// ============================================================================
// TYPES
// ============================================================================

interface TestDriveIncidentTabProps {
  testDriveId: string;
  carId: string;
  testDriveStatus: string;
  kmEnd: number | null;
}

// ============================================================================
// CONSTANTS
// ============================================================================

const RESPONSIBLE_LABELS: Record<string, string> = {
  client: 'Client',
  agent: 'Agent',
  third_party: 'Terță parte',
};

// ============================================================================
// COMPONENT
// ============================================================================

export function TestDriveIncidentTab({
  testDriveId,
  carId,
  testDriveStatus,
  kmEnd,
}: TestDriveIncidentTabProps) {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();
  const { incident, isLoading } = useTestDriveIncident(testDriveId);

  const createIncident = useCreateIncident();
  const updateIncident = useUpdateIncident();
  const uploadFile = useUploadIncidentFile();
  const deleteFile = useDeleteIncidentFile();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const photosInputRef = useRef<HTMLInputElement>(null);
  const docsInputRef = useRef<HTMLInputElement>(null);

  // ------ Handlers ------

  const handleCreate = (data: IncidentFormData) => {
    createIncident.mutate(
      {
        test_drive_id: testDriveId,
        car_id: carId,
        description: data.description,
        damage_zones: data.damage_zones || undefined,
        responsible_party: data.responsible_party,
        police_report_number: data.police_report_number || undefined,
        insurance_company: data.insurance_company || undefined,
        insurance_type: data.insurance_type || undefined,
        insurance_policy_number: data.insurance_policy_number || undefined,
        km_end: kmEnd,
        photos: data.photos,
        documents: data.documents,
      },
      {
        onSuccess: () => setDialogOpen(false),
      }
    );
  };

  const handleUpdate = (data: IncidentFormData) => {
    if (!incident) return;
    updateIncident.mutate(
      {
        id: incident.id,
        description: data.description,
        damage_zones: data.damage_zones || undefined,
        responsible_party: data.responsible_party,
        police_report_number: data.police_report_number || undefined,
        insurance_company: data.insurance_company || undefined,
        insurance_type: data.insurance_type || undefined,
        insurance_policy_number: data.insurance_policy_number || undefined,
      },
      {
        onSuccess: () => {
          setDialogOpen(false);
          setEditMode(false);
        },
      }
    );
  };

  const handleUploadFiles = (files: FileList | null, fileType: 'photo' | 'document') => {
    if (!files || !incident || !dealershipId) return;
    for (const file of Array.from(files)) {
      uploadFile.mutate({
        incidentId: incident.id,
        dealershipId,
        file,
        fileType,
      });
    }
  };

  const handleDeleteFile = (attachment: IncidentAttachment) => {
    deleteFile.mutate({
      attachmentId: attachment.id,
      fileUrl: attachment.file_url,
    });
  };

  const handleRecreateServiceOrder = () => {
    // Re-create by triggering update flow — for now show a toast
    toast.info('Funcționalitate în dezvoltare.');
  };

  // ------ Loading ------

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-sm text-muted-foreground">Se încarcă...</p>
      </div>
    );
  }

  // ------ Empty state ------

  if (!incident) {
    return (
      <>
        <div className="flex flex-col items-center justify-center gap-4 py-12">
          <AlertTriangle className="h-12 w-12 text-muted-foreground" />
          <p className="text-muted-foreground">
            Nu a fost raportat niciun incident pentru acest test-drive.
          </p>
          <Button
            variant="destructive"
            size="sm"
            className="h-8 text-sm"
            onClick={() => {
              setEditMode(false);
              setDialogOpen(true);
            }}
            disabled={testDriveStatus !== 'completed'}
          >
            Raportează Incident
          </Button>
          {testDriveStatus !== 'completed' && (
            <p className="text-sm text-muted-foreground">
              Incidentul poate fi raportat doar după finalizarea test-drive-ului.
            </p>
          )}
        </div>

        <IncidentReportDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onSubmit={handleCreate}
          isSubmitting={createIncident.isPending}
        />
      </>
    );
  }

  // ------ Filled state ------

  const photos = incident.attachments.filter((a) => a.file_type === 'photo');
  const documents = incident.attachments.filter((a) => a.file_type === 'document');

  const hasPoliceOrInsurance =
    incident.police_report_number ||
    incident.insurance_company ||
    incident.insurance_type ||
    incident.insurance_policy_number;

  return (
    <>
      <div className="space-y-4">
        {/* Detalii Incident */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Detalii Incident
            </h3>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => {
                setEditMode(true);
                setDialogOpen(true);
              }}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Descriere</p>
              <p className="text-sm">{incident.description}</p>
            </div>
            {incident.damage_zones && (
              <div>
                <p className="text-sm font-medium text-muted-foreground">Zone afectate</p>
                <p className="text-sm">{incident.damage_zones}</p>
              </div>
            )}
            <div>
              <p className="text-sm font-medium text-muted-foreground">Persoana vinovată</p>
              <p className="text-sm">
                {RESPONSIBLE_LABELS[incident.responsible_party] ?? incident.responsible_party}
              </p>
            </div>
          </div>
        </div>

        {/* Poliție & Asigurare (conditional) */}
        {hasPoliceOrInsurance && (
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" />
                Poliție &amp; Asigurare
              </h3>
            </div>
            <div className="space-y-3">
              {incident.police_report_number && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Nr. dosar poliție</p>
                  <p className="text-sm">{incident.police_report_number}</p>
                </div>
              )}
              {incident.insurance_company && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Asigurator</p>
                  <p className="text-sm">
                    {incident.insurance_company}
                    {incident.insurance_type && ` (${incident.insurance_type})`}
                  </p>
                </div>
              )}
              {incident.insurance_policy_number && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Nr. poliță</p>
                  <p className="text-sm">{incident.insurance_policy_number}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Poze */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Camera className="h-4 w-4 text-primary" />
              Poze ({photos.length})
            </h3>
            <div>
              <input
                ref={photosInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleUploadFiles(e.target.files, 'photo');
                  e.target.value = '';
                }}
              />
              <Button
                size="sm"
                className="h-8 text-sm"
                onClick={() => photosInputRef.current?.click()}
                disabled={uploadFile.isPending}
              >
                <ImagePlus className="h-3.5 w-3.5 mr-1.5" />
                Poze
              </Button>
            </div>
          </div>
          {photos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nicio poză adăugată.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((photo) => (
                <div key={photo.id} className="group relative aspect-square">
                  <a href={photo.file_url} target="_blank" rel="noopener noreferrer">
                    <img
                      src={photo.file_url}
                      alt={photo.file_name}
                      loading="lazy"
                      className="h-full w-full rounded-md object-cover"
                    />
                  </a>
                  <button
                    type="button"
                    className="absolute right-1 top-1 rounded-md bg-destructive p-1 text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={() => handleDeleteFile(photo)}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Documente */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Documente ({documents.length})
            </h3>
            <div>
              <input
                ref={docsInputRef}
                type="file"
                multiple
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  handleUploadFiles(e.target.files, 'document');
                  e.target.value = '';
                }}
              />
              <Button
                size="sm"
                className="h-8 text-sm"
                onClick={() => docsInputRef.current?.click()}
                disabled={uploadFile.isPending}
              >
                <FileText className="h-3.5 w-3.5 mr-1.5" />
                Document
              </Button>
            </div>
          </div>
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Niciun document adăugat.</p>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate text-sm">{doc.file_name}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <a
                      href={doc.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md p-1 hover:bg-muted"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      className="rounded-md p-1 hover:bg-destructive hover:text-destructive-foreground"
                      onClick={() => handleDeleteFile(doc)}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer — Service Order link */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {incident.service_order_id ? (
            <Button
              variant="outline"
              onClick={() => navigate(`/service?orderId=${incident.service_order_id}`)}
            >
              Vezi Service Order
              <ExternalLink className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <>
              <p className="text-sm text-amber-600">Service order-ul asociat a fost șters.</p>
              <Button variant="outline" onClick={handleRecreateServiceOrder}>
                Recreează Service Order
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Edit dialog */}
      <IncidentReportDialog
        open={dialogOpen && editMode}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditMode(false);
        }}
        onSubmit={handleUpdate}
        isSubmitting={updateIncident.isPending}
        defaultValues={{
          description: incident.description,
          damage_zones: incident.damage_zones || '',
          responsible_party: incident.responsible_party,
          police_report_number: incident.police_report_number || '',
          insurance_company: incident.insurance_company || '',
          insurance_type: incident.insurance_type || '',
          insurance_policy_number: incident.insurance_policy_number || '',
        }}
      />
    </>
  );
}
