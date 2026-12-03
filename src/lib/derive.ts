import type { BonusMode, FilingStatus, Person, Scenario, WithholdingEntry } from './types';
import { STD_DED, marginalTax, baseFica, addlMedicare } from './taxCalc';
import { computeAlabamaTax, type AlTaxResult } from './stateTax';
import { fmt, fmtSigned } from './format';

/** Resolves a person's annual bonus to a dollar amount, whether it's entered as a flat
 * dollar figure or as a percentage of salary. */
export function effectiveBonus(p: Person): number {
  if (p.bonusMode === 'percent') return (p.salary * (p.bonusPct || 0)) / 100;
  return p.bonus || 0;
}

/** Same resolution as effectiveBonus, for the Scenario Planner's per-partner salary/bonus fields. */
export function effectiveScenarioBonus(salary: number, bonus: number, bonusMode?: BonusMode, bonusPct?: number): number {
  if (bonusMode === 'percent') return (salary * (bonusPct || 0)) / 100;
  return bonus || 0;
}

interface PersonCalcCore extends Person {
  grossWithBonus: number;
  contribution401kAnnual: number;
  insuranceAnnual: number;
  fedWages: number;
  ficaWages: number;
  ssTax: number;
  medicareTax: number;
  /** This partner's allocated share (by gross-income share) of the household's federal tax,
   * state tax, combined (allocTax = allocFedTax + allocStateTax), and the additional 0.9%
   * Medicare surtax. */
  allocFedTax: number;
  allocStateTax: number;
  allocTax: number;
  allocAddlMed: number;
  netAnnual: number;
  /** Net annual recomputed with bonus excluded — the basis for this person's Monthly/Biweekly
   * take-home, since a once-a-year bonus shouldn't be smeared evenly across every paycheck. */
  netAnnualRecurring: number;
}

export interface PersonCalc extends PersonCalcCore {
  /** This partner's bonus, isolated from recurring salary: what the bonus itself added to gross,
   * what it added to 401(k)/tax/FICA, and what's actually left over from it after all of that. */
  bonusGross: number;
  bonus401k: number;
  bonusFedTax: number;
  bonusStateTax: number;
  bonusFica: number;
  bonusNet: number;
}

export interface HouseholdCalc {
  totalGrossAnnual: number;
  peopleCalc: PersonCalc[];
  stdDeduction: number;
  taxableIncome: number;
  federalTaxAnnual: number;
  stateTaxAnnual: number;
  effectiveRate: number;
  totalFicaAnnual: number;
  addlMed: number;
  totalPretaxDeductions: number;
  /** Includes bonus — the true total for the year. */
  netAnnualHousehold: number;
  /** Excludes bonus — recurring pay only, so a once-a-year bonus doesn't inflate ongoing cash flow. */
  netMonthlyHousehold: number;
  netBiweeklyHousehold: number;
  /** Gross pay, excluding bonus — same recurring-only basis as netMonthly/BiweeklyHousehold. */
  grossMonthlyHousehold: number;
  grossBiweeklyHousehold: number;
  /** Set only when state === 'AL' — Alabama's actual standard deduction/exemption/bracket breakdown. */
  alBreakdown?: AlTaxResult;
}

interface HouseholdCore {
  totalGrossAnnual: number;
  peopleCalc: PersonCalcCore[];
  stdDeduction: number;
  taxableIncome: number;
  federalTaxAnnual: number;
  stateTaxAnnual: number;
  effectiveRate: number;
  totalFicaAnnual: number;
  addlMed: number;
  totalPretaxDeductions: number;
  netAnnualHousehold: number;
  alBreakdown?: AlTaxResult;
}

/** `taxState === 'AL'` switches state tax from the flat `stateTaxRate` to real Alabama bracket
 * math (see stateTax.ts); any other value (including '' / undefined) keeps the flat rate. */
function computeHouseholdCore(people: Person[], filingStatus: FilingStatus, stateTaxRate: number, taxState?: string): HouseholdCore {
  const totalGrossAnnual = people.reduce((sum, p) => sum + p.salary + effectiveBonus(p), 0);

  const base = people.map((p) => {
    const grossWithBonus = p.salary + effectiveBonus(p);
    const contribution401kAnnual = (grossWithBonus * (p.contribution401kPct || 0)) / 100;
    const insuranceAnnual = (p.insuranceMonthly || 0) * 12;
    const fedWages = Math.max(0, grossWithBonus - contribution401kAnnual - insuranceAnnual);
    const ficaWages = Math.max(0, grossWithBonus - insuranceAnnual);
    return { ...p, grossWithBonus, contribution401kAnnual, insuranceAnnual, fedWages, ficaWages };
  });

  const totalFedWages = base.reduce((sum, p) => sum + p.fedWages, 0);
  const totalFicaWages = base.reduce((sum, p) => sum + p.ficaWages, 0);
  const stdDeduction = STD_DED[filingStatus];
  const taxableIncome = Math.max(0, totalFedWages - stdDeduction);
  const federalTaxAnnual = marginalTax(taxableIncome, filingStatus);
  const alBreakdown = taxState === 'AL' ? computeAlabamaTax(totalFedWages, filingStatus) : undefined;
  const stateTaxAnnual = alBreakdown ? alBreakdown.tax : (taxableIncome * (stateTaxRate || 0)) / 100;
  const effectiveRate = totalGrossAnnual ? (federalTaxAnnual / totalGrossAnnual) * 100 : 0;
  const totalBaseFica = base.reduce((sum, p) => sum + baseFica(p.ficaWages).total, 0);
  const addlMed = addlMedicare(totalFicaWages, filingStatus);
  const totalFicaAnnual = totalBaseFica + addlMed;
  const totalPretaxDeductions = base.reduce((sum, p) => sum + p.contribution401kAnnual + p.insuranceAnnual, 0);
  const netAnnualHousehold = totalGrossAnnual - totalPretaxDeductions - federalTaxAnnual - stateTaxAnnual - totalFicaAnnual;

  const peopleCalc: PersonCalcCore[] = base.map((p) => {
    const share = totalGrossAnnual ? p.grossWithBonus / totalGrossAnnual : 1 / people.length;
    const fica = baseFica(p.ficaWages);
    const allocFedTax = federalTaxAnnual * share;
    const allocStateTax = stateTaxAnnual * share;
    const allocTax = allocFedTax + allocStateTax;
    const allocAddlMed = addlMed * share;
    const netAnnual = p.grossWithBonus - p.contribution401kAnnual - p.insuranceAnnual - fica.total - allocAddlMed - allocTax;
    return {
      ...p,
      ssTax: fica.ss,
      medicareTax: fica.medicare,
      allocFedTax,
      allocStateTax,
      allocTax,
      allocAddlMed,
      netAnnual,
      netAnnualRecurring: netAnnual,
    };
  });

  return {
    totalGrossAnnual,
    peopleCalc,
    stdDeduction,
    taxableIncome,
    federalTaxAnnual,
    stateTaxAnnual,
    effectiveRate,
    totalFicaAnnual,
    addlMed,
    totalPretaxDeductions,
    netAnnualHousehold,
    alBreakdown,
  };
}

/** Household-level tax + net-pay breakdown. Federal/state tax computed once on combined
 * income, then allocated back to each partner proportionally to their gross pay.
 *
 * Bonuses are treated as a once-a-year payment: Annual figures include the full year
 * (bonus and its tax impact included), while Monthly/Biweekly figures are computed from a
 * second, bonus-free pass so a lump-sum bonus doesn't inflate the recurring-paycheck totals. */
export function computeHousehold(
  people: Person[],
  filingStatus: FilingStatus,
  stateTaxRate: number,
  taxState?: string
): HouseholdCalc {
  const withBonus = computeHouseholdCore(people, filingStatus, stateTaxRate, taxState);
  const recurring = computeHouseholdCore(
    people.map((p) => ({ ...p, bonus: 0, bonusPct: 0 })),
    filingStatus,
    stateTaxRate,
    taxState
  );

  const peopleCalc: PersonCalc[] = withBonus.peopleCalc.map((p, i) => {
    const rec = recurring.peopleCalc[i];
    return {
      ...p,
      netAnnualRecurring: rec.netAnnual,
      // Bonus-only breakdown: diffing the with/without-bonus passes isolates exactly what the
      // bonus itself contributed to gross, 401(k), allocated tax, and FICA — everything else
      // (salary, insurance) is identical between the two passes and cancels out.
      bonusGross: p.grossWithBonus - rec.grossWithBonus,
      bonus401k: p.contribution401kAnnual - rec.contribution401kAnnual,
      bonusFedTax: p.allocFedTax - rec.allocFedTax,
      bonusStateTax: p.allocStateTax - rec.allocStateTax,
      bonusFica: p.ssTax + p.medicareTax + p.allocAddlMed - (rec.ssTax + rec.medicareTax + rec.allocAddlMed),
      bonusNet: p.netAnnual - rec.netAnnual,
    };
  });

  return {
    ...withBonus,
    peopleCalc,
    netMonthlyHousehold: recurring.netAnnualHousehold / 12,
    netBiweeklyHousehold: recurring.netAnnualHousehold / 26,
    grossMonthlyHousehold: recurring.totalGrossAnnual / 12,
    grossBiweeklyHousehold: recurring.totalGrossAnnual / 26,
  };
}

export interface ScenarioCalc {
  grossTotal: number;
  fedTax: number;
  stateTax: number;
  totalFica: number;
  pretaxTotal: number;
  netAnnual: number;
  netMonthly: number;
  netBiweekly: number;
  expensesMonthly: number;
  expensesAnnual: number;
  expensesBiweekly: number;
  cashFlowMonthly: number;
  /** Annual surplus/shortfall if the bonus never happened — the recurring monthly rate annualized. */
  cashFlowAnnualBeforeBonus: number;
  /** Annual surplus/shortfall for a year that includes the bonus. */
  cashFlowAnnual: number;
  cashFlowBiweekly: number;
}

interface ScenarioCore {
  grossTotal: number;
  fedTax: number;
  stateTax: number;
  totalFica: number;
  pretaxTotal: number;
  netAnnual: number;
}

function computeScenarioCore(sc: Scenario): ScenarioCore {
  const bonusA = effectiveScenarioBonus(sc.salaryA, sc.bonusA, sc.bonusModeA, sc.bonusPctA);
  const bonusB = effectiveScenarioBonus(sc.salaryB, sc.bonusB, sc.bonusModeB, sc.bonusPctB);
  const grossTotal = sc.salaryA + sc.salaryB + bonusA + bonusB;
  const insuranceAnnualEach = ((sc.insuranceMonthly || 0) * 12) / 2;
  const pct = sc.pretax401kPct || 0;
  const c401kA = ((sc.salaryA + bonusA) * pct) / 100;
  const c401kB = ((sc.salaryB + bonusB) * pct) / 100;
  const ficaWagesA = Math.max(0, sc.salaryA + bonusA - insuranceAnnualEach);
  const ficaWagesB = Math.max(0, sc.salaryB + bonusB - insuranceAnnualEach);
  const fedWagesTotal = Math.max(0, grossTotal - c401kA - c401kB - insuranceAnnualEach * 2);
  const stdDed = STD_DED[sc.filingStatus] || STD_DED.mfj;
  const taxable = Math.max(0, fedWagesTotal - stdDed);
  const fedTax = marginalTax(taxable, sc.filingStatus || 'mfj');
  const stateTax = (taxable * (sc.stateTaxRate || 0)) / 100;
  const ficaA = baseFica(ficaWagesA);
  const ficaB = baseFica(ficaWagesB);
  const addlMed = addlMedicare(ficaWagesA + ficaWagesB, sc.filingStatus || 'mfj');
  const totalFica = ficaA.total + ficaB.total + addlMed;
  const pretaxTotal = c401kA + c401kB + insuranceAnnualEach * 2;
  const netAnnual = grossTotal - pretaxTotal - fedTax - stateTax - totalFica;

  return { grossTotal, fedTax, stateTax, totalFica, pretaxTotal, netAnnual };
}

/** Bonuses are treated as a once-a-year payment, same as computeHousehold: Annual figures
 * include the full year, while Monthly/Biweekly/cash-flow figures come from a bonus-free pass.
 * `expensesMonthlyOverride` lets callers substitute an itemized expense total (e.g. the "against
 * current expenses" view) in place of the scenario's mortgage + other-expenses lump sums. */
export function computeScenario(sc: Scenario, expensesMonthlyOverride?: number): ScenarioCalc {
  const withBonus = computeScenarioCore(sc);
  // Zero the bonus mode too, not just the flat fields — a percent-mode bonus would otherwise
  // still resolve to a nonzero amount here.
  const recurring = computeScenarioCore({ ...sc, bonusA: 0, bonusB: 0, bonusModeA: 'flat', bonusModeB: 'flat' });
  const expensesMonthly = expensesMonthlyOverride ?? (sc.mortgage || 0) + (sc.otherExpenses || 0);
  const expensesAnnual = expensesMonthly * 12;
  const netMonthly = recurring.netAnnual / 12;
  const netBiweekly = recurring.netAnnual / 26;

  return {
    grossTotal: withBonus.grossTotal,
    fedTax: withBonus.fedTax,
    stateTax: withBonus.stateTax,
    totalFica: withBonus.totalFica,
    pretaxTotal: withBonus.pretaxTotal,
    netAnnual: withBonus.netAnnual,
    netMonthly,
    netBiweekly,
    expensesMonthly,
    expensesAnnual,
    expensesBiweekly: expensesAnnual / 26,
    cashFlowMonthly: netMonthly - expensesMonthly,
    cashFlowAnnualBeforeBonus: recurring.netAnnual - expensesAnnual,
    cashFlowAnnual: withBonus.netAnnual - expensesAnnual,
    cashFlowBiweekly: netBiweekly - expensesAnnual / 26,
  };
}

export interface WithholdingPace {
  checksLogged: number;
  cumulativeFederal: number;
  cumulativeState: number;
  /** What federal/state withholding should total by now, pacing the annual liability evenly
   * across payPeriodsPerYear and scaling by how many checks have been logged. */
  expectedFederalToDate: number;
  expectedStateToDate: number;
  federalVariance: number;
  stateVariance: number;
  /** Full-year projection: this year's logged withholding rate, extended to a full year. Falls
   * back to the liability estimate itself (zero projected delta) until anything is logged. */
  projectedFederal: number;
  projectedState: number;
  /** Positive = projected refund, negative = projected amount owed. */
  projectedFederalDelta: number;
  projectedStateDelta: number;
  projectedCombinedDelta: number;
}

export interface PersonWithholdingTracker extends WithholdingPace {
  personId: number;
  name: string;
  /** This partner's allocated share of the household's annual liability, by gross-income share. */
  federalLiability: number;
  stateLiability: number;
}

export interface WithholdingTracker extends WithholdingPace {
  byPerson: PersonWithholdingTracker[];
  /** Logged checks with no (or a stale) personId — still counted in the totals above, but
   * absent from byPerson. */
  unassignedCount: number;
}

function withholdingPace(entries: WithholdingEntry[], periods: number, annualFederalLiability: number, annualStateLiability: number): WithholdingPace {
  const checksLogged = entries.length;
  const cumulativeFederal = entries.reduce((sum, e) => sum + (e.federal || 0), 0);
  const cumulativeState = entries.reduce((sum, e) => sum + (e.state || 0), 0);
  const expectedFederalToDate = (annualFederalLiability / periods) * checksLogged;
  const expectedStateToDate = (annualStateLiability / periods) * checksLogged;
  const projectedFederal = checksLogged > 0 ? (cumulativeFederal / checksLogged) * periods : annualFederalLiability;
  const projectedState = checksLogged > 0 ? (cumulativeState / checksLogged) * periods : annualStateLiability;
  const projectedFederalDelta = projectedFederal - annualFederalLiability;
  const projectedStateDelta = projectedState - annualStateLiability;

  return {
    checksLogged,
    cumulativeFederal,
    cumulativeState,
    expectedFederalToDate,
    expectedStateToDate,
    federalVariance: cumulativeFederal - expectedFederalToDate,
    stateVariance: cumulativeState - expectedStateToDate,
    projectedFederal,
    projectedState,
    projectedFederalDelta,
    projectedStateDelta,
    projectedCombinedDelta: projectedFederalDelta + projectedStateDelta,
  };
}

/** Not meant to be exact — a rough pace check against pay-stub withholding so you can see
 * whether you're tracking toward a refund or a bill before the year is over. Each partner's
 * share of the combined liability is allocated by gross-income share, same as the household's
 * other per-partner tax allocations (PersonCalc.allocTax). */
export function computeWithholdingTracker(
  entries: WithholdingEntry[],
  annualFederalLiability: number,
  annualStateLiability: number,
  people: PersonCalc[] = [],
  totalGrossAnnual = 0
): WithholdingTracker {
  // A single-earner household has no ambiguity, so every entry counts as theirs regardless of
  // tagging — no need to make a one-person household tag anything. Each partner can have their
  // own paycheck cadence (e.g. one biweekly, one semi-monthly), defaulting to biweekly (26).
  const byPerson: PersonWithholdingTracker[] = people.map((p) => {
    const periods = p.payPeriodsPerYear && p.payPeriodsPerYear > 0 ? p.payPeriodsPerYear : 26;
    const share = totalGrossAnnual ? p.grossWithBonus / totalGrossAnnual : 1 / people.length;
    const federalLiability = annualFederalLiability * share;
    const stateLiability = annualStateLiability * share;
    const subset = people.length === 1 ? entries : entries.filter((e) => e.personId === p.id);
    return {
      personId: p.id,
      name: p.name,
      federalLiability,
      stateLiability,
      ...withholdingPace(subset, periods, federalLiability, stateLiability),
    };
  });

  const unassigned = people.length === 1 ? [] : entries.filter((e) => !people.some((p) => p.id === e.personId));
  const unassignedCount = unassigned.length;

  // With 2+ partners, each has their own paycheck cadence, so the household's combined pace is
  // the SUM of each partner's own correctly-paced figures — not a pooled recompute against a
  // single `periods`, which would conflate two separate income streams into one. Unassigned
  // entries count toward "withheld so far" (and, at face value, toward the projection, so a
  // projection never reads as less than what's already been withheld) but can't be paced
  // without knowing whose cadence/liability they belong to.
  let combined: WithholdingPace;
  if (people.length > 0) {
    const unassignedFederal = unassigned.reduce((sum, e) => sum + (e.federal || 0), 0);
    const unassignedState = unassigned.reduce((sum, e) => sum + (e.state || 0), 0);
    const cumulativeFederal = byPerson.reduce((sum, p) => sum + p.cumulativeFederal, 0) + unassignedFederal;
    const cumulativeState = byPerson.reduce((sum, p) => sum + p.cumulativeState, 0) + unassignedState;
    const expectedFederalToDate = byPerson.reduce((sum, p) => sum + p.expectedFederalToDate, 0);
    const expectedStateToDate = byPerson.reduce((sum, p) => sum + p.expectedStateToDate, 0);
    const projectedFederal = byPerson.reduce((sum, p) => sum + p.projectedFederal, 0) + unassignedFederal;
    const projectedState = byPerson.reduce((sum, p) => sum + p.projectedState, 0) + unassignedState;
    const projectedFederalDelta = projectedFederal - annualFederalLiability;
    const projectedStateDelta = projectedState - annualStateLiability;
    combined = {
      checksLogged: entries.length,
      cumulativeFederal,
      cumulativeState,
      expectedFederalToDate,
      expectedStateToDate,
      federalVariance: cumulativeFederal - expectedFederalToDate,
      stateVariance: cumulativeState - expectedStateToDate,
      projectedFederal,
      projectedState,
      projectedFederalDelta,
      projectedStateDelta,
      projectedCombinedDelta: projectedFederalDelta + projectedStateDelta,
    };
  } else {
    combined = withholdingPace(entries, 26, annualFederalLiability, annualStateLiability);
  }

  return { ...combined, byPerson, unassignedCount };
}

export interface GoalProjection {
  months: number;
  alreadyMet: boolean;
  reached: boolean;
}

/** Projects months to reach a savings target given a current balance, monthly contribution,
 * and assumed annual return (compounded monthly). Caps the search at 600 months (50 years). */
export function projectGoal(
  currentBalance: number,
  monthlyContribution: number,
  targetAmount: number,
  assumedReturnPct: number
): GoalProjection {
  let months = 0;
  let bal = currentBalance;
  const r = (assumedReturnPct || 0) / 100 / 12;
  const alreadyMet = bal >= targetAmount;
  while (bal < targetAmount && months < 600) {
    bal = bal * (1 + r) + monthlyContribution;
    months++;
  }
  return { months, alreadyMet, reached: bal >= targetAmount };
}

export type Sentiment = 'positive' | 'neutral' | 'caution';

export interface FinancialHealthObservation {
  text: string;
  tone: Sentiment;
}

export interface FinancialHealth {
  headline: string;
  tone: Sentiment;
  observations: FinancialHealthObservation[];
}

/** A light, rule-of-thumb check-in across cash flow, emergency fund, debt, savings rate, and
 * net worth trend — not financial advice, just an at-a-glance read on the numbers already on
 * this page. Each dimension scores independently; the headline reflects the sum. */
export function computeFinancialHealth(input: {
  monthlySurplus: number;
  netMonthlyIncome: number;
  emergencyMonths: number;
  emergencyTargetMonths: number;
  totalDebt: number;
  debtToIncomePct: number;
  highestApr: number;
  /** Monthly investment contributions plus any budget line items tagged 'savings' (slush funds,
   * pay-yourself transfers, etc.) — anything building savings, not just retirement accounts. */
  monthlyInvestmentContribution: number;
  /** Most-recent-minus-previous net worth snapshot. Undefined if fewer than 2 are saved — that
   * observation is skipped rather than guessed at. */
  netWorthDelta?: number;
}): FinancialHealth {
  const {
    monthlySurplus,
    netMonthlyIncome,
    emergencyMonths,
    emergencyTargetMonths,
    totalDebt,
    debtToIncomePct,
    highestApr,
    monthlyInvestmentContribution,
    netWorthDelta,
  } = input;

  let score = 0;
  const observations: FinancialHealthObservation[] = [];

  // Cash flow
  const surplusPct = netMonthlyIncome ? (monthlySurplus / netMonthlyIncome) * 100 : 0;
  if (monthlySurplus < 0) {
    score -= 2;
    observations.push({ text: `Spending is outpacing income by about ${fmt(Math.abs(monthlySurplus))}/mo.`, tone: 'caution' });
  } else if (surplusPct < 10) {
    observations.push({ text: `Cash flow is positive but thin — about ${fmt(monthlySurplus)}/mo left over.`, tone: 'neutral' });
  } else {
    score += 1;
    observations.push({ text: `Healthy monthly cash flow — about ${fmt(monthlySurplus)}/mo left over after expenses.`, tone: 'positive' });
  }

  // Emergency fund
  const target = emergencyTargetMonths || 6;
  if (emergencyMonths < 1) {
    score -= 2;
    observations.push({ text: 'Emergency fund covers under a month of expenses — worth prioritizing.', tone: 'caution' });
  } else if (emergencyMonths < target * 0.5) {
    score -= 1;
    observations.push({
      text: `Emergency fund covers ${emergencyMonths.toFixed(1)} months — still building toward your ${target}-month target.`,
      tone: 'caution',
    });
  } else if (emergencyMonths < target) {
    observations.push({
      text: `Emergency fund covers ${emergencyMonths.toFixed(1)} months — getting close to your ${target}-month target.`,
      tone: 'neutral',
    });
  } else {
    score += 1;
    observations.push({ text: `Emergency fund meets or exceeds your ${target}-month target.`, tone: 'positive' });
  }

  // Debt load
  if (totalDebt <= 0) {
    score += 1;
    observations.push({ text: 'No outstanding debt.', tone: 'positive' });
  } else if (highestApr >= 15) {
    score -= 1;
    observations.push({
      text: `Carrying debt up to ${highestApr.toFixed(1)}% APR — paying that down usually beats most other goals.`,
      tone: 'caution',
    });
  } else if (debtToIncomePct > 36) {
    score -= 1;
    observations.push({
      text: `Minimum debt payments take up ${debtToIncomePct.toFixed(0)}% of net income — above the usual comfort line.`,
      tone: 'caution',
    });
  } else if (debtToIncomePct > 15) {
    observations.push({ text: `Debt payments are a moderate ${debtToIncomePct.toFixed(0)}% of net income.`, tone: 'neutral' });
  } else {
    score += 1;
    observations.push({ text: `Debt payments are a light ${debtToIncomePct.toFixed(0)}% of net income.`, tone: 'positive' });
  }

  // Savings/investing rate
  const investRatePct = netMonthlyIncome ? (monthlyInvestmentContribution / netMonthlyIncome) * 100 : 0;
  if (investRatePct < 5) {
    observations.push({
      text: `About ${investRatePct.toFixed(0)}% of take-home pay is going toward savings/investments — consider nudging that up if cash flow allows.`,
      tone: 'neutral',
    });
  } else if (investRatePct < 15) {
    observations.push({ text: `Saving/investing about ${investRatePct.toFixed(0)}% of take-home pay.`, tone: 'neutral' });
  } else {
    score += 1;
    observations.push({ text: `Strong savings rate — about ${investRatePct.toFixed(0)}% of take-home pay going toward savings/investments.`, tone: 'positive' });
  }

  // Net worth trend (only if there's history to compare)
  if (netWorthDelta !== undefined) {
    if (netWorthDelta > 0) {
      score += 1;
      observations.push({ text: `Net worth is trending up (${fmtSigned(netWorthDelta)} since the last snapshot).`, tone: 'positive' });
    } else if (netWorthDelta < 0) {
      observations.push({ text: `Net worth dipped (${fmtSigned(netWorthDelta)} since the last snapshot) — worth a look at why.`, tone: 'neutral' });
    } else {
      observations.push({ text: 'Net worth is flat since the last snapshot.', tone: 'neutral' });
    }
  }

  let headline: string;
  let tone: Sentiment;
  if (score >= 3) {
    headline = 'Looking strong overall — keep this up.';
    tone = 'positive';
  } else if (score >= 1) {
    headline = 'Solid footing overall, with some room to optimize.';
    tone = 'positive';
  } else if (score >= -1) {
    headline = 'Steady, but a couple of areas deserve attention.';
    tone = 'neutral';
  } else if (score >= -3) {
    headline = 'A few areas need attention this month.';
    tone = 'caution';
  } else {
    headline = 'Finances look stretched right now — worth prioritizing a reset.';
    tone = 'caution';
  }

  return { headline, tone, observations };
}
