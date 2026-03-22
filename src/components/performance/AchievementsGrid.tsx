import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ACHIEVEMENTS, type AchievementDef } from '@/lib/achievementDefs';
import { cn } from '@/lib/utils';

interface AchievementsGridProps {
  unlockedCodes: string[];
}

const CATEGORY_LABELS: Record<AchievementDef['category'], string> = {
  sales: 'Vânzări',
  pipeline: 'Pipeline',
  test_drives: 'Test Drive-uri',
  tasks: 'Tasks',
  streaks: 'Streaks',
};

const CATEGORY_ORDER: AchievementDef['category'][] = [
  'sales',
  'pipeline',
  'test_drives',
  'tasks',
  'streaks',
];

export default function AchievementsGrid({ unlockedCodes }: AchievementsGridProps) {
  const unlockedSet = new Set(unlockedCodes);
  const unlockedCount = ACHIEVEMENTS.filter((a) => unlockedSet.has(a.code)).length;

  const grouped = CATEGORY_ORDER.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    items: ACHIEVEMENTS.filter((a) => a.category === category),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <h3 className="text-base font-semibold">Achievement-uri</h3>
        <Badge variant="secondary" className="rounded-md">
          {unlockedCount} din {ACHIEVEMENTS.length} deblocate
        </Badge>
      </div>

      {grouped.map(({ category, label, items }) => (
        <div key={category} className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((achievement) => {
              const unlocked = unlockedSet.has(achievement.code);
              const Icon = achievement.icon;

              return (
                <Card
                  key={achievement.code}
                  className={cn(
                    'rounded-md transition-colors',
                    unlocked
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/20'
                      : 'border-dashed border-muted-foreground/30 opacity-60'
                  )}
                >
                  <CardContent className="flex items-start gap-3 p-4">
                    <div
                      className={cn(
                        'mt-0.5 shrink-0',
                        unlocked
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-muted-foreground'
                      )}
                    >
                      <Icon className="h-8 w-8" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold leading-tight">
                          {achievement.name}
                        </span>
                        {unlocked ? (
                          <Badge
                            variant="default"
                            className="shrink-0 rounded-md bg-emerald-600 text-xs hover:bg-emerald-600"
                          >
                            Deblocat
                          </Badge>
                        ) : (
                          <span className="shrink-0 text-xs text-muted-foreground">Blocat</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{achievement.description}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
