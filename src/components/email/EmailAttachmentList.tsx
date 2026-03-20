import { Download, FileText, Image, Film, FileSpreadsheet, File } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { EmailAttachment } from '@/types/email';

interface EmailAttachmentListProps {
  attachments: EmailAttachment[];
  dealershipId: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(contentType: string) {
  if (contentType.startsWith('image/')) return Image;
  if (contentType.startsWith('video/')) return Film;
  if (contentType.includes('spreadsheet') || contentType.includes('excel') || contentType.includes('csv')) return FileSpreadsheet;
  if (contentType.includes('pdf') || contentType.includes('document') || contentType.includes('text')) return FileText;
  return File;
}

async function downloadAttachment(attachment: EmailAttachment) {
  const { data, error } = await supabase.storage
    .from('email-attachments')
    .createSignedUrl(attachment.storage_path, 300);

  if (error || !data?.signedUrl) {
    console.error('Failed to create signed URL:', error);
    return;
  }

  window.open(data.signedUrl, '_blank');
}

export function EmailAttachmentList({ attachments }: EmailAttachmentListProps) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {attachments.map((att) => {
        const IconComponent = getFileIcon(att.content_type);
        return (
          <div
            key={att.id}
            className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-sm"
          >
            <IconComponent className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="truncate max-w-[150px]">{att.filename}</span>
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {formatFileSize(att.size_bytes)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0"
              onClick={() => downloadAttachment(att)}
            >
              <Download className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
