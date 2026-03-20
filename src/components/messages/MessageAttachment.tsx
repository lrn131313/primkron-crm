import { useEffect, useState } from 'react';
import { Download, File, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface MessageAttachmentProps {
  url: string;
  type: string | null;
  name: string | null;
  sizeBytes: number | null;
}

const formatSize = (bytes: number | null): string => {
  if (bytes === null) return '';
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
};

const isImage = (type: string | null): boolean => {
  if (!type) return false;
  return type === 'image' || type.startsWith('image/');
};

export const MessageAttachment = ({ url, type, name, sizeBytes }: MessageAttachmentProps) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchSignedUrl = async () => {
      try {
        const { data } = await supabase.storage.from('team-attachments').createSignedUrl(url, 3600);
        if (!cancelled && data?.signedUrl) {
          setSignedUrl(data.signedUrl);
        }
      } catch {
        // ignore — attachment may not be accessible
      }
    };

    fetchSignedUrl();
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (isImage(type)) {
    if (!signedUrl) return null;
    return (
      <a href={signedUrl} target="_blank" rel="noopener noreferrer">
        <img
          src={signedUrl}
          alt={name ?? 'Atașament'}
          className="max-w-xs rounded-md cursor-pointer mt-1 border border-border"
        />
      </a>
    );
  }

  const isPdf = type === 'application/pdf';
  const Icon = isPdf ? FileText : File;
  const displayName = name ?? 'Fișier';
  const displaySize = formatSize(sizeBytes);

  return (
    <a
      href={signedUrl ?? '#'}
      download={displayName}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 mt-1 px-3 py-2 rounded-md border border-border bg-muted/40 hover:bg-muted transition-colors text-sm text-foreground"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="truncate max-w-[200px]">{displayName}</span>
      {displaySize && <span className="text-xs text-muted-foreground shrink-0">{displaySize}</span>}
      <Download className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </a>
  );
};
