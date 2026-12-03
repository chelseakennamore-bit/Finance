import { useMemo } from 'react';
import { useFinanceStore } from '../../store/financeStore';
import { computeHousehold, computeFinancialHealth } from '../../lib/derive';
import { fmt, fmtSigned } from '../../lib/format';
import { EXPENSE_KINDS, EXPENSE_KIND_LABELS, type ExpenseKind } from '../../lib/types';
import { StatTile } from '../ui/StatTile';
import { Card } from '../ui/Card';

const TONE_COLOR = {
  positive: 'oklch(46% 0.1 145)',
  neutral: 'oklch(55% 0.03 60)',
  caution: 'oklch(50% 0.16 25)',
};
const TONE_ICON = { positive: '✓', neutral: '•', caution: '!' };

const KIND_BAR_COLOR: Record<ExpenseKind, string> = {
  expense: 'oklch(58% 0.1 40)',
  savings: 'oklch(62% 0.1 230)',
  play: 'oklch(62% 0.12 320)',
  slush: 'oklch(62% 0.1 190)',
};
const REMAINING_BAR_COLOR = 'oklch(56% 0.09 145)';

export function Overview() {
  const people = useFinanceStore((s) => s.people);
  const filingStatus = useFinanceStore((s) => s.filingStatus);
  const stateTaxRate = useFinanceStore((s) => s.stateTaxRate);
  const taxState = useFinanceStore((s) => s.taxState);
  const expenses = useFinanceStore((s) => s.expenses);
  const debts = useFinanceStore((s) => s.debts);
  const investments = useFinanceStore((s) => s.investments);
  const assets = useFinanceStore((s) => s.assets);
  const emergencyFundTargetMonths = useFinanceStore((s) => s.emergencyFundTargetMonths);
  const emergencyFundIncludedInvestmentIds = useFinanceStore((s) => s.emergencyFundIncludedInvestmentIds);
  const netWorthHistory = useFinanceStore((s) => s.netWorthHistory);

  const household = useMemo(
    () => computeHousehold(people, filingStatus, stateTaxRate, taxState),
    [people, filingStatus, stateTaxRate, taxState]
  );
  const totalsByKind = useMemo(() => {
    const totals: Record<ExpenseKind, number> = { expense: 0, savings: 0, play: 0, slush: 0 };
    for (const x of expenses) totals[x.kind ?? 'expense'] += x.monthly;
    return totals;
  }, [expenses]);
  const totalMonthlyExpenses = totalsByKind.expense;
  const totalMonthlyNonExpense = totalsByKind.savings + totalsByKind.play + totalsByKind.slush;
  const totalDebt = useMemo(() => debts.reduce((sum, d) => sum + d.balance, 0), [debts]);
  const totalInvestments = useMemo(() => investments.reduce((sum, v) => sum + v.balance, 0), [investments]);
  const totalAssets = assets.cash + assets.homeValue + assets.vehicles + assets.other + totalInvestments;
  const netWorth = totalAssets - totalDebt;

  // Cash flow nets out everything that leaves checking each month — true expenses, savings
  // goals, play money, and slush/buffer line items alike — so the headline number doesn't
  // change just because something got tagged differently. The tag only changes how the pieces
  // are labeled and which ones count as "true" spending below.
  const monthlySurplus = household.netMonthlyHousehold - totalMonthlyExpenses - totalMonthlyNonExpense;
  const cashFlowColor = monthlySurplus >= 0 ? 'oklch(46% 0.1 145)' : 'oklch(50% 0.16 25)';

  const pctByKind = useMemo(() => {
    const income = household.netMonthlyHousehold;
    const pcts = {} as Record<ExpenseKind, number>;
    let used = 0;
    for (const k of EXPENSE_KINDS) {
      const pct = income ? Math.max(0, Math.min(100 - used, (totalsByKind[k] / income) * 100)) : 0;
      pcts[k] = pct;
      used += pct;
    }
    return pcts;
  }, [totalsByKind, household.netMonthlyHousehold]);
  const pctLeftoverBar = Math.max(0, 100 - EXPENSE_KINDS.reduce((sum, k) => sum + pctByKind[k], 0));

  const emergencyFundInvestmentTotal = useMemo(
    () => investments.filter((v) => emergencyFundIncludedInvestmentIds.includes(v.id)).reduce((sum, v) => sum + v.balance, 0),
    [investments, emergencyFundIncludedInvestmentIds]
  );
  const emergencyMonths = totalMonthlyExpenses ? (assets.cash + emergencyFundInvestmentTotal) / totalMonthlyExpenses : 0;

  const totalMinPayments = useMemo(() => debts.reduce((sum, d) => sum + d.minPayment, 0), [debts]);
  const debtToIncomePct = household.netMonthlyHousehold ? (totalMinPayments / household.netMonthlyHousehold) * 100 : 0;
  const highestApr = useMemo(() => debts.reduce((max, d) => (d.balance > 0 ? Math.max(max, d.apr) : max), 0), [debts]);
  const monthlyInvestmentContribution = useMemo(() => investments.reduce((sum, v) => sum + v.contribution, 0), [investments]);
  // Savings and slush are both money being retained (just with different degrees of
  // goal-specificity); play money is being spent on fun, so it doesn't count as saving.
  const monthlySavingsContribution = monthlyInvestmentContribution + totalsByKind.savings + totalsByKind.slush;

  const netWorthDelta = useMemo(() => {
    const sorted = [...netWorthHistory].sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length < 2) return undefined;
    return sorted[sorted.length - 1].netWorth - sorted[sorted.length - 2].netWorth;
  }, [netWorthHistory]);

  const health = useMemo(
    () =>
      computeFinancialHealth({
        monthlySurplus,
        netMonthlyIncome: household.netMonthlyHousehold,
        emergencyMonths,
        emergencyTargetMonths: emergencyFundTargetMonths,
        totalDebt,
        debtToIncomePct,
        highestApr,
        monthlyInvestmentContribution: monthlySavingsContribution,
        netWorthDelta,
      }),
    [monthlySurplus, household.netMonthlyHousehold, emergencyMonths, emergencyFundTargetMonths, totalDebt, debtToIncomePct, highestApr, monthlySavingsContribution, netWorthDelta]
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[26px] font-bold m-0">Overview</h1>
        <p className="text-sm text-muted mt-1 mb-0">Combined household snapshot, today.</p>
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <StatTile label="Net Worth" value={fmt(netWorth)} big />
        <StatTile label="Gross Income / mo" value={fmt(household.grossMonthlyHousehold)} big />
        <StatTile label="Gross Income / biwk" value={fmt(household.grossBiweeklyHousehold)} big />
        <StatTile label="Net Income / mo" value={fmt(household.netMonthlyHousehold)} big />
        <StatTile label="Expenses / mo" value={fmt(totalMonthlyExpenses)} big />
        <StatTile label="Cash Flow / mo" value={fmtSigned(monthlySurplus)} color={cashFlowColor} big />
        <StatTile label="Total Debt" value={fmt(totalDebt)} big />
        <StatTile label="Investments" value={fmt(totalInvestments)} big />
        <StatTile label="Emergency fund" value={`${emergencyMonths.toFixed(1)} mo`} big />
      </div>

      <Card className="p-6">
        <div className="flex justify-between items-center mb-3.5 gap-3 flex-wrap">
          <div className="text-[13px] font-semibold">Financial check-in</div>
          <div className="text-[13px] font-semibold" style={{ color: TONE_COLOR[health.tone] }}>
            {health.headline}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {health.observations.map((o, i) => (
            <div key={i} className="flex items-start gap-2 text-[13px]">
              <span className="font-bold shrink-0" style={{ color: TONE_COLOR[o.tone] }}>
                {TONE_ICON[o.tone]}
              </span>
              <span>{o.text}</span>
            </div>
          ))}
        </div>
        <div className="text-xs text-subtle mt-3.5 pt-3 border-t border-border">
          Rule-of-thumb check-in based on the numbers above — not financial advice.
        </div>
      </Card>

      <Card className="p-6">
        <div className="text-[13px] font-semibold mb-3">Monthly cash flow allocation</div>
        <div className="flex w-full h-3.5 rounded-full overflow-hidden" style={{ background: 'oklch(92% 0.008 70)' }}>
          {EXPENSE_KINDS.map((k) => (
            <div key={k} className="h-3.5" style={{ background: KIND_BAR_COLOR[k], width: `${pctByKind[k]}%` }} />
          ))}
          <div className="h-3.5" style={{ background: REMAINING_BAR_COLOR, width: `${pctLeftoverBar}%` }} />
        </div>
        <div className="flex gap-6 mt-2.5 text-xs font-mono text-muted flex-wrap">
          {EXPENSE_KINDS.map((k) => (
            <div key={k}>
              {EXPENSE_KIND_LABELS[k]}: {pctByKind[k].toFixed(0)}%
            </div>
          ))}
          <div>Remaining: {pctLeftoverBar.toFixed(0)}%</div>
        </div>
      </Card>
    </div>
  );
}
