import {
  Car,
  CheckCircle,
  Crown,
  Crosshair,
  Flame,
  Gem,
  Medal,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface AchievementDef {
  code: string;
  name: string;
  description: string;
  icon: LucideIcon;
  category: 'sales' | 'pipeline' | 'test_drives' | 'tasks' | 'streaks';
}

export const ACHIEVEMENTS: AchievementDef[] = [
  // Sales
  {
    code: 'first_sale',
    name: 'Prima vânzare',
    description: '1 vânzare realizată',
    icon: Star,
    category: 'sales',
  },
  {
    code: 'sales_10_month',
    name: '10 vânzări / perioadă',
    description: '10 vânzări într-o perioadă',
    icon: Trophy,
    category: 'sales',
  },
  {
    code: 'sales_50_total',
    name: '50 vânzări total',
    description: '50 vânzări cumulate',
    icon: Medal,
    category: 'sales',
  },
  {
    code: 'revenue_100k',
    name: '100k venit / perioadă',
    description: 'Venit ≥ 100.000 într-o perioadă',
    icon: Gem,
    category: 'sales',
  },
  // Pipeline
  {
    code: 'conversion_80',
    name: 'Conversie 80%+',
    description: 'Rată conversie ≥ 80% (min 5 deals)',
    icon: TrendingUp,
    category: 'pipeline',
  },
  {
    code: 'leaderboard_1',
    name: '#1 pe clasament',
    description: 'Primul loc pe orice metrică',
    icon: Crown,
    category: 'pipeline',
  },
  // Test Drives
  {
    code: 'td_10',
    name: '10 test drive-uri',
    description: '10 test drive-uri completate',
    icon: Car,
    category: 'test_drives',
  },
  {
    code: 'td_to_sale',
    name: 'TD convertit în vânzare',
    description: '5 test drive-uri convertite',
    icon: Target,
    category: 'test_drives',
  },
  // Tasks
  {
    code: 'tasks_100_ontime',
    name: '100% tasks la timp',
    description: 'Toate task-urile la timp (min 10)',
    icon: CheckCircle,
    category: 'tasks',
  },
  {
    code: 'target_hit',
    name: 'Target atins',
    description: 'Orice metrică ≥ 100% din target',
    icon: Crosshair,
    category: 'tasks',
  },
  // Streaks
  {
    code: 'streak_7',
    name: 'Streak 7 zile',
    description: '7 zile consecutive cu activitate',
    icon: Flame,
    category: 'streaks',
  },
  {
    code: 'streak_30',
    name: 'Streak 30 zile',
    description: '30 zile consecutive cu activitate',
    icon: Zap,
    category: 'streaks',
  },
];

export const ACHIEVEMENT_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.code, a])) as Record<
  string,
  AchievementDef
>;
