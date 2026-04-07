import { Loader2, RotateCcw, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import {
  useStagnationThresholds,
  useUpdateStagnationThresholds,
} from '@/hooks/useStagnationThresholds';
import { DEFAULT_STAGNATION_THRESHOLDS } from '@/lib/stagnation';

const CONFIGURABLE_STAGES = PIPELINE_STAGES.filter(
  (s) => s.value !== 'castigat' && s.value !== 'pierdut'
);

export function PipelineSettingsSection() {
  const { thresholds, isLoading } = useStagnationThresholds();
  const updateThresholds = useUpdateStagnationThresholds();
  const [localThresholds, setLocalThresholds] = useState<Record<string, number>>(thresholds);

  useEffect(() => {
    setLocalThresholds(thresholds);
  }, [thresholds]);

  const handleChange = (stage: string, value: string) => {
    const num = Number.parseInt(value, 10);
    if (Number.isNaN(num) || num < 1) return;
    setLocalThresholds((prev) => ({ ...prev, [stage]: num }));
  };

  const handleSave = () => {
    updateThresholds.mutate(localThresholds);
  };

  const handleReset = () => {
    setLocalThresholds({ ...DEFAULT_STAGNATION_THRESHOLDS });
  };

  const hasChanges = JSON.stringify(localThresholds) !== JSON.stringify(thresholds);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Praguri stagnare</CardTitle>
          <CardDescription>
            Setați numărul de zile după care un deal este marcat ca stagnant în fiecare etapă.
            Deal-urile care depășesc pragul vor fi evidențiate cu un badge portocaliu în pipeline.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CONFIGURABLE_STAGES.map((stage) => (
              <div key={stage.value} className="flex items-center gap-3">
                <Label className="w-32 shrink-0 text-sm">{stage.label}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    value={localThresholds[stage.value] ?? ''}
                    onChange={(e) => handleChange(stage.value, e.target.value)}
                    className="w-20 h-9"
                  />
                  <span className="text-sm text-muted-foreground">zile</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 mt-6">
            <Button
              onClick={handleSave}
              disabled={!hasChanges || updateThresholds.isPending}
              size="sm"
            >
              {updateThresholds.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Salvează
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              disabled={updateThresholds.isPending}
            >
              <RotateCcw className="h-4 w-4 mr-1.5" />
              Resetează la implicite
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
