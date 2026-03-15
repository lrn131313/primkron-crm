import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Download, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getAttachmentSignedUrl,
  useContractAttachments,
  useDeleteAttachment,
  useUploadAttachment,
} from '@/hooks/useTestDriveExtras';

interface Props {
  testDriveId: string;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TestDriveDocumentsCard({ testDriveId }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: attachments = [], isLoading } = useContractAttachments(testDriveId);
  const upload = useUploadAttachment();
  const deleteAtt = useDeleteAttachment();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    upload.mutate({ contractId: testDriveId, file });
    e.target.value = '';
  };

  const handleDownload = async (storagePath: string, fileName: string) => {
    const url = await getAttachmentSignedUrl(storagePath);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  };

  return (
    <Card>
      <CardHeader className="pb-3 pt-4 px-4 sm:px-6">
        <CardTitle className="text-base font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            Documente
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={upload.isPending}
          >
            {upload.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5 mr-1.5" />
            )}
            Încarcă
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 sm:px-6 pb-4">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          onChange={handleFileChange}
        />

        {isLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : attachments.length === 0 ? (
          <div
            className="border-2 border-dashed rounded-md p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">Adaugă documente (PDF, JPG, PNG)</p>
            <p className="text-xs text-muted-foreground mt-1">
              ex: acord semnat, copie buletin, asigurare
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-3 p-2 rounded-md border bg-muted/20 group"
              >
                <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{att.file_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatFileSize(att.file_size)}
                    {att.created_at &&
                      ` · ${format(new Date(att.created_at), 'dd MMM yyyy', { locale: ro })}`}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100"
                  onClick={() => handleDownload(att.storage_path, att.file_name)}
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 text-destructive"
                  onClick={() => deleteAtt.mutate({ id: att.id, storagePath: att.storage_path })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex items-center gap-2 w-full p-2 rounded-md border border-dashed text-sm text-muted-foreground hover:border-primary/50 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" />
              Adaugă alt document
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
