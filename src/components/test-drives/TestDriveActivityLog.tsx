import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { History, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTestDriveActivity } from '@/hooks/useTestDriveExtras';

interface Props {
  testDriveId: string;
}

const actionLabels: Record<string, string> = {
  created: 'Creat',
  status_change: 'Status schimbat',
  edited: 'Editat',
  checklist_updated: 'Checklist actualizat',
  feedback_updated: 'Feedback actualizat',
  document_uploaded: 'Document încărcat',
  document_deleted: 'Document șters',
  notes_updated: 'Observații actualizate',
  rescheduled: 'Reprogramat',
  test_drive_status_changed: 'Status schimbat',
  test_drive_interested_toggled: 'Interes client',
  test_drive_km_end_updated: 'KM final actualizat',
  test_drive_checklist_updated: 'Checklist actualizat',
  test_drive_customer_feedback_updated: 'Feedback actualizat',
  test_drive_note_added: 'Notă adăugată',
  test_drive_note_edited: 'Notă editată',
  test_drive_note_deleted: 'Notă ștearsă',
  test_drive_feedback_added: 'Feedback adăugat',
  test_drive_feedback_edited: 'Feedback editat',
  test_drive_feedback_deleted: 'Feedback șters',
};

const actionColors: Record<string, string> = {
  created: 'bg-blue-500',
  status_change: 'bg-amber-500',
  edited: 'bg-primary',
  checklist_updated: 'bg-emerald-500',
  feedback_updated: 'bg-cyan-500',
  document_uploaded: 'bg-violet-500',
  document_deleted: 'bg-red-500',
  notes_updated: 'bg-gray-500',
  rescheduled: 'bg-amber-500',
  test_drive_status_changed: 'bg-amber-500',
  test_drive_interested_toggled: 'bg-emerald-500',
  test_drive_km_end_updated: 'bg-blue-500',
  test_drive_checklist_updated: 'bg-emerald-500',
  test_drive_customer_feedback_updated: 'bg-cyan-500',
  test_drive_note_added: 'bg-gray-500',
  test_drive_note_edited: 'bg-gray-500',
  test_drive_note_deleted: 'bg-red-500',
  test_drive_feedback_added: 'bg-cyan-500',
  test_drive_feedback_edited: 'bg-cyan-500',
  test_drive_feedback_deleted: 'bg-red-500',
};

export function TestDriveActivityLog({ testDriveId }: Props) {
  const { data: activities = [], isLoading } = useTestDriveActivity(testDriveId);

  return (
    <Card>
      <CardHeader className="pb-3 pt-4 px-4 sm:px-6">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" />
          Activitate
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 sm:px-6 pb-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : activities.length === 0 ? (
          <p className="text-sm text-muted-foreground italic text-center py-4">
            Nicio activitate înregistrată.
          </p>
        ) : (
          <div className="relative pl-6 space-y-4">
            {/* Timeline line */}
            <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />

            {activities.map((entry) => (
              <div key={entry.id} className="relative">
                <div
                  className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${actionColors[entry.action_type] || 'bg-muted-foreground'}`}
                />
                <div className="min-w-0">
                  <p className="text-sm">
                    <span className="font-medium">
                      {actionLabels[entry.action_type] || entry.action_type}
                    </span>
                    {entry.description && (
                      <span className="text-muted-foreground"> — {entry.description}</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {entry.user_name || 'Sistem'}
                    {entry.created_at &&
                      ` · ${format(new Date(entry.created_at), 'dd MMM yyyy, HH:mm', { locale: ro })}`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
