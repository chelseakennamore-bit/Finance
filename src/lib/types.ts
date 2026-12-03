export type FilingStatus = 'mfj' | 'single' | 'hoh';
export type DebtStrategy = 'avalanche' | 'snowball';
export type TabKey =
  | 'overview'
  | 'income'
  | 'budget'
  | 'debt'
  | 'networth'
  | 'investments'
  | 'taxes'
  | 'scenario'
  | 'goals';

export type BonusMode = 'flat' | 'percent';

export interface Person {
  id: number;
  name: string;
  salary: number;
  /** Dollar bonus amount, used when bonusMode is 'flat' (or unset). */
  bonus: number;
  /** Bonus as a % of salary, used when bonusMode is 'percent'. Undefined means 'flat'. */
  bonusMode?: BonusMode;
  bonusPct?: number;
  contribution401kPct: number;
  insuranceMonthly: number;
  /** This partner's paycheck cadence for the withholding tracker (e.g. 26 for biweekly, 24 for
   * semi-monthly, 12 for monthly). Undefined defaults to 26. */
  payPeriodsPerYear?: number;
}

export type ExpenseKind = 'expense' | 'savings' | 'play' | 'slush';

/** Display order and labels for the four budget-line-item types. */
export const EXPENSE_KINDS: ExpenseKind[] = ['expense', 'savings', 'play', 'slush'];
export const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = {
  expense: 'Expense',
  savings: 'Savings / goal',
  play: 'Play / fun money',
  slush: 'Slush / buffer',
};

export interface Expense {
  id: number;
  category: string;
  monthly: number;
  /** Anything other than 'expense' marks money that leaves checking each month but isn't true
   * consumption — a goal (savings), discretionary fun money (play), or a flexible reserve
   * (slush). Undefined means 'expense' (the default). */
  kind?: ExpenseKind;
}

export interface Debt {
  id: number;
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
  /** Whether this debt is worked by the avalanche/snowball payoff planner. Undefined means true. */
  includeInPayoff?: boolean;
  /** Whether this debt is rolled into the hypothetical consolidation loan. Undefined means false. */
  includeInConsolidation?: boolean;
}

export interface Investment {
  id: number;
  name: string;
  type: string;
  balance: number;
  contribution: number;
}

export interface Assets {
  cash: number;
  homeValue: number;
  vehicles: number;
  other: number;
}

export interface Scenario {
  salaryA: number;
  salaryB: number;
  /** Dollar bonus amount, used when bonusModeA is 'flat' (or unset). */
  bonusA: number;
  bonusModeA?: BonusMode;
  bonusPctA?: number;
  /** Dollar bonus amount, used when bonusModeB is 'flat' (or unset). */
  bonusB: number;
  bonusModeB?: BonusMode;
  bonusPctB?: number;
  mortgage: number;
  otherExpenses: number;
  filingStatus: FilingStatus;
  pretax401kPct: number;
  insuranceMonthly: number;
  stateTaxRate: number;
  /** What-if overrides for the "against current expenses" view, keyed by Expense.id. A missing
   * entry means that category uses its real current monthly amount. */
  expenseOverrides?: Record<number, number>;
}

export interface SavedScenario extends Scenario {
  id: number;
  label: string;
}

export interface NetWorthSnapshot {
  id: number;
  date: string;
  assets: number;
  liabilities: number;
  netWorth: number;
}

export interface Goal {
  id: number;
  label: string;
  targetAmount: number;
  assumedReturnPct: number;
  /** Investment account ids excluded from this goal's progress tracking. Undefined/empty means
   * all current accounts count — the default "autofill" behavior. */
  excludedInvestmentIds?: number[];
}

export interface MonthlyActualEntry {
  category: string;
  amount: number;
}

export interface MonthlyActual {
  id: number;
  /** YYYY-MM */
  month: string;
  entries: MonthlyActualEntry[];
}

/** One logged paycheck's actual federal/state income tax withholding, from the pay stub. */
export interface WithholdingEntry {
  id: number;
  /** YYYY-MM-DD */
  date: string;
  federal: number;
  state: number;
  /** Which partner this paycheck belongs to. Undefined means unassigned — it still counts
   * toward the household total, but won't appear in the per-partner breakdown. */
  personId?: number;
}

export interface BackupData {
  filingStatus: FilingStatus;
  stateTaxRate: number;
  /** '' (default) uses the flat stateTaxRate; 'AL' uses real Alabama bracket math instead. */
  taxState: string;
  people: Person[];
  expenses: Expense[];
  debts: Debt[];
  investments: Investment[];
  assets: Assets;
  scenario: Scenario;
  savedScenarios: SavedScenario[];
  netWorthHistory: NetWorthSnapshot[];
  monthlyActuals: MonthlyActual[];
  withholdingEntries: WithholdingEntry[];
  emergencyFundTargetMonths: number;
  emergencyFundIncludedInvestmentIds: number[];
  debtStrategy: DebtStrategy;
  debtExtraPayment: number;
  consolidationApr: number;
  consolidationTermMonths: number;
  /** Manual override for the consolidation loan's monthly payment (e.g. an actual lender
   * quote). Undefined means use the calculated amortized payment. */
  consolidationMonthlyPaymentOverride?: number;
  goals: Goal[];
  nextId: number;
}
