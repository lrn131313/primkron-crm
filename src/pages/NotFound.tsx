import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Home, ArrowLeft } from 'lucide-react';

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6">
      <h1 className="text-[200px] font-black leading-none text-muted-foreground/10 select-none tracking-tighter">
        404
      </h1>
      <div className="text-center space-y-3 -mt-10">
        <h2 className="text-2xl font-semibold">Pagina nu a fost găsită</h2>
        <p className="text-muted-foreground max-w-md">
          Ne pare rău, pagina pe care o cauți nu există sau a fost mutată.
        </p>
      </div>
      <div className="flex gap-3 mt-8">
        <Button variant="outline" onClick={() => navigate(-1)} className="rounded-md">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Înapoi
        </Button>
        <Button onClick={() => navigate('/dashboard')} className="rounded-md">
          <Home className="h-4 w-4 mr-2" />
          Dashboard
        </Button>
      </div>
    </div>
  );
};

export default NotFound;
