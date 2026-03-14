import { useState, useRef, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Save, RotateCcw, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { DocumentTemplate } from '@/lib/documentTemplates';

/** Strip script tags, inline event handlers, and javascript: URIs */
function sanitizeHTML(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/on\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/on\w+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

interface DocumentPreviewEditorProps {
  template: DocumentTemplate | null;
  htmlContent: string | null;
  onSaveSnapshot: (html: string) => void;
}

export const DocumentPreviewEditor = ({
  template,
  htmlContent,
  onSaveSnapshot,
}: DocumentPreviewEditorProps) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [originalHtml, setOriginalHtml] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Update original when new content arrives
  useEffect(() => {
    setOriginalHtml(htmlContent);
    setHasChanges(false);
  }, [htmlContent]);

  const handleInput = useCallback(() => {
    setHasChanges(true);
  }, []);

  const handleSave = () => {
    if (editorRef.current) {
      onSaveSnapshot(editorRef.current.innerHTML);
      setHasChanges(false);
      toast.success('Snapshot salvat (baza de date neatinsă)');
    }
  };

  const handleReset = () => {
    if (editorRef.current && originalHtml) {
      editorRef.current.innerHTML = sanitizeHTML(originalHtml);
      setHasChanges(false);
    }
  };

  const handlePrint = useCallback(() => {
    if (!editorRef.current) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${template?.name || 'Document'}</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; color: #000; }
            @media print { body { padding: 20px; } }
          </style>
        </head>
        <body>${sanitizeHTML(editorRef.current.innerHTML)}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  }, [template?.name]);

  // Listen for print event from parent
  useEffect(() => {
    const handler = () => handlePrint();
    window.addEventListener('document-print', handler);
    return () => window.removeEventListener('document-print', handler);
  }, [handlePrint]);

  if (!template || !htmlContent) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-muted/20">
        <div className="rounded-md bg-muted p-4 mb-4">
          <FileText className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold">
          {template?.name || 'Selectează un document'}
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          {template
            ? '↑ Selectează vânzarea de sus și apasă Generează'
            : 'Alege un tip de document din sidebar'}
        </p>
      </div>
    );
  }

  const today = new Date().toLocaleDateString('ro-RO');

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b bg-muted/30 shrink-0">
        <div className="flex-1" />
        {hasChanges && (
          <span className="text-xs text-amber-600 font-medium mr-2">Modificări nesalvate</span>
        )}
        <Button variant="outline" size="sm" onClick={handleReset} disabled={!hasChanges}>
          <RotateCcw className="mr-2 h-3.5 w-3.5" />
          Resetează
        </Button>
        <Button size="sm" onClick={handleSave} disabled={!hasChanges}>
          <Save className="mr-2 h-3.5 w-3.5" />
          Salvează Snapshot
        </Button>
      </div>

      {/* Paper preview on gray background */}
      <div className="flex-1 overflow-y-auto bg-zinc-100 dark:bg-zinc-800 p-8">
        <div
          className="max-w-[800px] mx-auto bg-white dark:bg-zinc-900 rounded-md shadow-lg border border-zinc-200 dark:border-zinc-700"
          style={{ minHeight: '1000px' }}
        >
          {/* Editable content */}
          <div
            ref={editorRef}
            className="p-10"
            contentEditable
            suppressContentEditableWarning
            onInput={handleInput}
            dangerouslySetInnerHTML={{ __html: sanitizeHTML(htmlContent) }}
            style={{
              outline: 'none',
              fontFamily: "'Segoe UI', Arial, sans-serif",
              fontSize: '13px',
              lineHeight: '1.6',
              color: '#1f2937',
            }}
          />

          {/* Footer */}
          <div className="px-10 pb-6 text-center">
            <p className="text-[10px] text-zinc-400 border-t border-zinc-200 dark:border-zinc-700 pt-4">
              Document generat electronic — Primkron CRM — {today}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
