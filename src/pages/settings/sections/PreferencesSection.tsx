import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Globe, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

function PreferencesSection() {
  const { theme, setTheme } = useTheme();
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const languageMutation = useMutation({
    mutationFn: async (language: string) => {
      if (!profile?.id) throw new Error('Nu ești autentificat');
      // language column added via migration, not yet in generated types
      const { error } = await supabase
        .from('profiles')
        .update({ language, updated_at: new Date().toISOString() } as never)
        .eq('id', profile.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.teamMembers });
      toast.success('Limbă a fost actualizata.');
    },
    onError: () => {
      toast.error('Nu s-a putut actualiza limba.');
    },
  });

  return (
    <div className="space-y-6">
      {/* Theme */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            Temă
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Mod Întunecat</p>
              <p className="text-xs text-muted-foreground">Activează tema dark pentru interfață</p>
            </div>
            <Switch
              checked={theme === 'dark'}
              onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
            />
          </div>
        </CardContent>
      </Card>

      {/* Language */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Limbă
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Limbă interfetei</p>
              <p className="text-xs text-muted-foreground">Selectează limba afișată în aplicație</p>
            </div>
            <Select
              defaultValue={
                ((profile as unknown as Record<string, unknown>)?.language as string) || 'ro'
              }
              onValueChange={(value) => languageMutation.mutate(value)}
              disabled={languageMutation.isPending}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ro">Română</SelectItem>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default PreferencesSection;
