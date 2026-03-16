import { useSearchParams } from 'react-router-dom';
import { DocumentGeneratorInline } from '@/components/contracts/DocumentGeneratorInline';

export default function DocumentsGeneratorPage() {
  const [searchParams] = useSearchParams();
  const initialCustomerId = searchParams.get('customerId') || undefined;

  return <DocumentGeneratorInline initialCustomerId={initialCustomerId} />;
}
