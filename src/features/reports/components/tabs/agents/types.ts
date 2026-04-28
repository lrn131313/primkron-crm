export interface AgentRow {
  agentId: string;
  agentName: string;
  avatarUrl: string | null;
  salesCount: number;
  totalRevenue: number;
  totalMargin: number;
  avgMargin: number;
  dealsOpen: number;
  dealsWon: number;
  dealsTotal: number;
  conversionRate: number;
  testDriveCount: number;
  testDriveCompleted: number;
  testDriveInterested: number;
  tasksTotal: number;
  tasksCompleted: number;
  tasksCompletionRate: number;
  avgCloseDays: number;
  weightedPipeline: number;
  staleDeals: number;
  tasksOnTime: number;
  tasksOnTimeRate: number;
  customersAdded: number;
  tdToSaleConversion: number;
}

export interface PipelineDeal {
  id: string;
  assigned_to: string | null;
  stage: string;
  expected_price: number | null;
  deal_name: string | null;
  probability_percentage: number | null;
  follow_up_date: string | null;
  created_at: string;
  closed_date: string | null;
  car_id: string | null;
}

export interface TestDriveRow {
  id: string;
  assigned_agent_id: string | null;
  status: string | null;
  test_drive_interested: boolean | null;
  test_drive_date: string | null;
  car_id: string | null;
}

export interface TaskRow {
  id: string;
  assigned_to: string | null;
  status: string | null;
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
}

export type SortKey =
  | 'agentName'
  | 'salesCount'
  | 'totalRevenue'
  | 'totalMargin'
  | 'dealsOpen'
  | 'conversionRate'
  | 'testDriveCount'
  | 'tasksCompleted'
  | 'weightedPipeline'
  | 'customersAdded';

export interface TeamAvg {
  salesCount: number;
  totalRevenue: number;
  avgMargin: number;
  conversionRate: number;
  testDriveCount: number;
  tasksCompletionRate: number;
  avgCloseDays: number;
  customersAdded: number;
  tdToSaleConversion: number;
}

export interface MonthlyPerformancePoint {
  month: string;
  deals: number;
  testDrives: number;
}

export interface StaleDealItem {
  id: string;
  name: string;
  daysSince: number;
}

export interface RecentActivityItem {
  type: string;
  label: string;
  date: string;
}
