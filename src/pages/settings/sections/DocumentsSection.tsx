import { Hash, Sparkles } from 'lucide-react';
import { useRef } from 'react';
import { DocumentSeriesTab } from '@/components/settings/DocumentSeriesTab';
import { DocumentTemplatesTab } from '@/components/settings/DocumentTemplatesTab';
import {
  DocumentUploadIntrayCard,
  type DocumentUploadIntrayCardHandle,
} from '@/components/settings/DocumentUploadIntrayCard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const DocumentsSection = () => {
  const intrayRef = useRef<DocumentUploadIntrayCardHandle>(null);

  return (
    <Tabs defaultValue="templates" className="flex w-full flex-col gap-5">
      <TabsList className="self-start">
        <TabsTrigger value="templates">
          <Sparkles className="h-3.5 w-3.5 mr-1.5" />
          Șabloane
        </TabsTrigger>
        <TabsTrigger value="series">
          <Hash className="h-3.5 w-3.5 mr-1.5" />
          Serii numerotare
        </TabsTrigger>
      </TabsList>
      <TabsContent
        value="templates"
        className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"
      >
        <DocumentTemplatesTab
          onRequestModification={(prefill) => intrayRef.current?.openModificationRequest(prefill)}
        />
        <DocumentUploadIntrayCard ref={intrayRef} />
      </TabsContent>
      <TabsContent value="series" className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden">
        <DocumentSeriesTab />
      </TabsContent>
    </Tabs>
  );
};

export default DocumentsSection;
