import { useMemo } from 'react';
import type { ChangeEvent } from 'react';
import { useFinanceStore } from '../../store/financeStore';
import { computeHousehold, computeWithholdingTracker } from '../../lib/derive';
import { ADDL_MED_THRESH } from '../../lib/taxCalc';
import { fmt, fmtPct, fmtSigned } from '../../lib/format';
import { parseClampedNumber } from '../../lib/validate';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { NumberCell, RemoveButton } from '../ui/EditableCell';
import type { PersonCalc, WithholdingPace } from '../../lib/derive';

const POSITIVE_COLOR = 'oklch(46% 0.1 145)';
const NEGATIVE_COLOR = 'oklch(50% 0.16 25)';

function PersonTaxTable({ p }: { p: PersonCalc }) {
  return (
    <Card className="px-4 py-2">
      <div className="text-[13px] font-semibold pt-3.5 pb-1.5 px-2.5">{p.name}</div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="text-left text-[11px] uppercase text-muted p-2.5" />
            <th className="text-right text-[11px] uppercase text-muted p-2.5">Annual</th>
            <th className="text-right text-[11px] uppercase text-muted p-2.5">Monthly</th>
            <th className="text-right text-[11px] uppercase text-muted p-2.5">Biweekly</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="p-2 px-2.5 text-sm border-b border-rowborder">Gross pay (annual incl. bonus)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(p.grossWithBonus)}</td>
            <td className="p-2 px-2.5 border-b border-rowborder" />
            <td className="p-2 px-2.5 border-b border-rowborder" />
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">– 401(k) + insurance (pre-tax)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(p.contribution401kAnnual + p.insuranceAnnual)}</td>
            <td className="p-2 px-2.5 border-b border-rowborder" />
            <td className="p-2 px-2.5 border-b border-rowborder" />
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">– Federal tax (allocated share)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(p.allocFedTax)}</td>
            <td className="p-2 px-2.5 border-b border-rowborder" />
            <td className="p-2 px-2.5 border-b border-rowborder" />
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">– State tax (allocated share)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(p.allocStateTax)}</td>
            <td className="p-2 px-2.5 border-b border-rowborder" />
            <td className="p-2 px-2.5 border-b border-rowborder" />
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-border">– FICA (allocated share)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-border">{fmt(p.ssTax + p.medicareTax + p.allocAddlMed)}</td>
            <td className="p-2 px-2.5 border-b border-border" />
            <td className="p-2 px-2.5 border-b border-border" />
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm font-bold">Net income</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm font-bold">{fmt(p.netAnnual)}</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm font-bold">{fmt(p.netAnnualRecurring / 12)}</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm font-bold">{fmt(p.netAnnualRecurring / 26)}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

function BonusBreakdownCard({ p }: { p: PersonCalc }) {
  const color = p.bonusNet >= 0 ? POSITIVE_COLOR : NEGATIVE_COLOR;
  return (
    <Card className="px-4 py-2">
      <div className="text-[13px] font-semibold pt-3.5 pb-1.5 px-2.5">{p.name}</div>
      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <td className="p-2 px-2.5 text-sm border-b border-rowborder">Bonus (gross)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(p.bonusGross)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">– 401(k) on bonus</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(p.bonus401k)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">– Federal tax on bonus</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(p.bonusFedTax)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">– State tax on bonus</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(p.bonusStateTax)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-border">– FICA on bonus</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-border">{fmt(p.bonusFica)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-[15px] font-bold">Net bonus pay</td>
            <td className="p-2 px-2.5 text-right font-mono text-[15px] font-bold" style={{ color }}>
              {fmt(p.bonusNet)}
            </td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

function WithholdingPaceTable({ title, pace, federalLiability, stateLiability }: { title: string; pace: WithholdingPace; federalLiability: number; stateLiability: number }) {
  return (
    <Card className="px-4 py-2">
      <div className="text-[13px] font-semibold pt-3.5 pb-1.5 px-2.5">{title}</div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="text-left text-[11px] uppercase text-muted p-2.5" />
            <th className="text-right text-[11px] uppercase text-muted p-2.5">Federal</th>
            <th className="text-right text-[11px] uppercase text-muted p-2.5">State</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="p-2 px-2.5 text-sm border-b border-rowborder">Withheld so far ({pace.checksLogged} checks)</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(pace.cumulativeFederal)}</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(pace.cumulativeState)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-rowborder">Expected by now, at this pace</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(pace.expectedFederalToDate)}</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(pace.expectedStateToDate)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm font-bold border-b border-rowborder">Projected full-year withholding</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm font-bold border-b border-rowborder">{fmt(pace.projectedFederal)}</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm font-bold border-b border-rowborder">{fmt(pace.projectedState)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-sm text-muted border-b border-border">Estimated liability</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-border">{fmt(federalLiability)}</td>
            <td className="p-2 px-2.5 text-right font-mono text-sm text-muted border-b border-border">{fmt(stateLiability)}</td>
          </tr>
          <tr>
            <td className="p-2 px-2.5 text-[15px] font-bold">Projected refund / (owe)</td>
            <td className="p-2 px-2.5 text-right font-mono text-[15px] font-bold" style={{ color: pace.projectedFederalDelta >= 0 ? POSITIVE_COLOR : NEGATIVE_COLOR }}>
              {fmtSigned(pace.projectedFederalDelta)}
            </td>
            <td className="p-2 px-2.5 text-right font-mono text-[15px] font-bold" style={{ color: pace.projectedStateDelta >= 0 ? POSITIVE_COLOR : NEGATIVE_COLOR }}>
              {fmtSigned(pace.projectedStateDelta)}
            </td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

export function Taxes() {
  const people = useFinanceStore((s) => s.people);
  const filingStatus = useFinanceStore((s) => s.filingStatus);
  const stateTaxRate = useFinanceStore((s) => s.stateTaxRate);
  const taxState = useFinanceStore((s) => s.taxState);
  const withholdingEntries = useFinanceStore((s) => s.withholdingEntries);
  const addWithholdingEntry = useFinanceStore((s) => s.addWithholdingEntry);
  const updateWithholdingEntry = useFinanceStore((s) => s.updateWithholdingEntry);
  const removeWithholdingEntry = useFinanceStore((s) => s.removeWithholdingEntry);
  const updatePerson = useFinanceStore((s) => s.updatePerson);

  const household = useMemo(
    () => computeHousehold(people, filingStatus, stateTaxRate, taxState),
    [people, filingStatus, stateTaxRate, taxState]
  );
  const addlMedThresholdFmt = fmt(ADDL_MED_THRESH[filingStatus]);

  const tracker = useMemo(
    () =>
      computeWithholdingTracker(
        withholdingEntries,
        household.federalTaxAnnual,
        household.stateTaxAnnual,
        household.peopleCalc,
        household.totalGrossAnnual
      ),
    [withholdingEntries, household.federalTaxAnnual, household.stateTaxAnnual, household.peopleCalc, household.totalGrossAnnual]
  );
  const sortedWithholdingEntries = useMemo(
    () => [...withholdingEntries].sort((a, b) => a.date.localeCompare(b.date)),
    [withholdingEntries]
  );
  const combinedVerdict =
    tracker.checksLogged === 0
      ? ''
      : tracker.projectedCombinedDelta >= 0
        ? `On pace for an estimated combined refund of ${fmt(tracker.projectedCombinedDelta)}`
        : `On pace to owe an estimated combined ${fmt(Math.abs(tracker.projectedCombinedDelta))}`;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[26px] font-bold m-0">Taxes</h1>
        <p className="text-sm text-muted mt-1 mb-0">
          2027 federal brackets + FICA + {taxState === 'AL' ? 'Alabama' : 'flat state'} rate, based on your filing
          status.
        </p>
      </div>

      <Card className="px-4 py-2">
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td className="p-2.5 text-sm">Combined gross income</td>
              <td className="p-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.totalGrossAnnual)}</td>
            </tr>
            <tr>
              <td className="p-2.5 text-sm text-muted">– 401(k) + pre-tax insurance</td>
              <td className="p-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">{fmt(household.totalPretaxDeductions)}</td>
            </tr>
            <tr>
              <td className="p-2.5 text-sm text-muted">– Standard deduction ({filingStatus})</td>
              <td className="p-2.5 text-right font-mono text-sm text-muted border-b border-border">{fmt(household.stdDeduction)}</td>
            </tr>
            <tr>
              <td className="p-2.5 text-sm font-bold">Taxable income</td>
              <td className="p-2.5 text-right font-mono text-sm font-bold border-b border-border">{fmt(household.taxableIncome)}</td>
            </tr>
          </tbody>
        </table>
      </Card>

      {household.alBreakdown && (
        <Card className="px-4 py-2">
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="p-2.5 text-sm">Alabama AGI (federal wages basis)</td>
                <td className="p-2.5 text-right font-mono text-sm border-b border-rowborder">
                  {fmt(household.totalGrossAnnual - household.totalPretaxDeductions)}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 text-sm text-muted">– Alabama standard deduction ({filingStatus})</td>
                <td className="p-2.5 text-right font-mono text-sm text-muted border-b border-rowborder">
                  {fmt(household.alBreakdown.standardDeduction)}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 text-sm text-muted">– Alabama personal exemption ({filingStatus})</td>
                <td className="p-2.5 text-right font-mono text-sm text-muted border-b border-border">
                  {fmt(household.alBreakdown.personalExemption)}
                </td>
              </tr>
              <tr>
                <td className="p-2.5 text-sm font-bold">Alabama taxable income</td>
                <td className="p-2.5 text-right font-mono text-sm font-bold border-b border-border">
                  {fmt(household.alBreakdown.taxableIncome)}
                </td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}

      <Card className="px-4 py-2">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="text-left text-[11px] uppercase text-muted p-2.5" />
              <th className="text-right text-[11px] uppercase text-muted p-2.5">Annual</th>
              <th className="text-right text-[11px] uppercase text-muted p-2.5">Monthly</th>
              <th className="text-right text-[11px] uppercase text-muted p-2.5">Biweekly</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="p-2 px-2.5 text-sm border-b border-rowborder">Federal income tax (effective {fmtPct(household.effectiveRate)}%)</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.federalTaxAnnual)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.federalTaxAnnual / 12)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.federalTaxAnnual / 26)}</td>
            </tr>
            <tr>
              <td className="p-2 px-2.5 text-sm border-b border-rowborder">
                State tax {taxState === 'AL' ? '(Alabama)' : `(flat ${stateTaxRate}%)`}
              </td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.stateTaxAnnual)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.stateTaxAnnual / 12)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.stateTaxAnnual / 26)}</td>
            </tr>
            <tr>
              <td className="p-2 px-2.5 text-sm border-b border-rowborder">
                FICA (Social Security + Medicare, incl. additional Medicare {fmt(household.addlMed)})
              </td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.totalFicaAnnual)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.totalFicaAnnual / 12)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm border-b border-rowborder">{fmt(household.totalFicaAnnual / 26)}</td>
            </tr>
            <tr>
              <td className="p-2 px-2.5 text-sm font-bold">Net income</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm font-bold">{fmt(household.netAnnualHousehold)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm font-bold">{fmt(household.netMonthlyHousehold)}</td>
              <td className="p-2 px-2.5 text-right font-mono text-sm font-bold">{fmt(household.netBiweeklyHousehold)}</td>
            </tr>
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-subtle m-0">
        Uses confirmed 2027 IRS brackets and standard deductions (Revenue Procedure 2026-35) and the Social Security
        wage base per SSA's October 2026 announcement.{' '}
        {taxState === 'AL'
          ? "Alabama tax uses real brackets, standard deduction (with its income-based phase-out), and personal exemption per Alabama Code § 40-18-15 — a 2025 law (HB389) may raise the standard deduction further starting this tax year, pending confirmation of final enacted amounts."
          : 'State tax is a simplified flat rate, not real bracket math.'}{' '}
        Excludes credits. Additional Medicare threshold for {filingStatus}: {addlMedThresholdFmt}.
      </p>

      <div>
        <h2 className="text-lg font-bold m-0">Taxes by partner</h2>
        <p className="text-sm text-muted mt-1 mb-0">
          Federal and state tax are computed once on combined household income, then allocated to each partner
          proportionally to their gross pay.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {household.peopleCalc.map((p) => (
          <PersonTaxTable key={p.id} p={p} />
        ))}
      </div>

      <div>
        <h2 className="text-lg font-bold m-0">Bonus breakdown</h2>
        <p className="text-sm text-muted mt-1 mb-0">
          What's actually left from a bonus after its own 401(k) contribution, allocated federal/state tax, and FICA
          — so you can plan around the real number, not the sticker number.
        </p>
      </div>
      {household.peopleCalc.every((p) => p.bonusGross <= 0) ? (
        <p className="text-xs text-subtle m-0">
          No bonus entered yet — add one on the Income &amp; Pay tab to see its breakdown here.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {household.peopleCalc
            .filter((p) => p.bonusGross > 0)
            .map((p) => (
              <BonusBreakdownCard key={p.id} p={p} />
            ))}
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold m-0">Withholding tracker</h2>
        <p className="text-sm text-muted mt-1 mb-0">
          Log the federal/state withholding from each pay stub to see if you're on pace with the estimated liability
          above. Not exact — just a pace check to review against your actual return.
        </p>
      </div>

      <Card className="px-4 py-2">
        <div className="flex justify-end items-center gap-4 pt-3.5 pb-1.5 px-2.5 flex-wrap">
          {people.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <label className="text-xs text-muted">{p.name} pay periods/yr</label>
              <input
                type="number"
                value={p.payPeriodsPerYear ?? 26}
                onChange={(e: ChangeEvent<HTMLInputElement>) => updatePerson(p.id, 'payPeriodsPerYear', parseClampedNumber(e.target.value))}
                className="w-[60px] text-right border border-inputborder rounded-md px-2 py-1 text-sm font-mono"
              />
            </div>
          ))}
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="text-left text-[11px] uppercase text-muted p-2.5">Check date</th>
              <th className="text-left text-[11px] uppercase text-muted p-2.5">Partner</th>
              <th className="text-right text-[11px] uppercase text-muted p-2.5">Federal withheld</th>
              <th className="text-right text-[11px] uppercase text-muted p-2.5">State withheld</th>
              <th className="p-2.5" />
            </tr>
          </thead>
          <tbody>
            {sortedWithholdingEntries.map((w) => (
              <tr key={w.id}>
                <td className="p-1.5 px-2.5 border-b border-rowborder">
                  <input
                    type="date"
                    value={w.date}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => updateWithholdingEntry(w.id, 'date', e.target.value)}
                    className="border border-inputborder rounded-md px-2 py-1 text-sm"
                  />
                </td>
                <td className="p-1.5 px-2.5 border-b border-rowborder">
                  <select
                    value={w.personId ?? ''}
                    onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                      updateWithholdingEntry(w.id, 'personId', e.target.value ? Number(e.target.value) : undefined)
                    }
                    className="border border-inputborder rounded-md px-1.5 py-1 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-1.5 px-2.5 text-right border-b border-rowborder">
                  <NumberCell value={w.federal} onChange={(v) => updateWithholdingEntry(w.id, 'federal', v)} />
                </td>
                <td className="p-1.5 px-2.5 text-right border-b border-rowborder">
                  <NumberCell value={w.state} onChange={(v) => updateWithholdingEntry(w.id, 'state', v)} />
                </td>
                <td className="p-1.5 px-2.5 text-right border-b border-rowborder">
                  <RemoveButton onClick={() => removeWithholdingEntry(w.id)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="p-2.5">
          <Button onClick={addWithholdingEntry}>Add paycheck</Button>
        </div>
      </Card>

      {tracker.checksLogged === 0 ? (
        <p className="text-xs text-subtle m-0">Add at least one paycheck above to see a pace projection.</p>
      ) : (
        <>
          <WithholdingPaceTable
            title="Household (combined)"
            pace={tracker}
            federalLiability={household.federalTaxAnnual}
            stateLiability={household.stateTaxAnnual}
          />

          <div
            className="rounded-[10px] px-6 py-5 text-[15px] font-semibold"
            style={{ background: 'oklch(24% 0.02 50)', color: 'oklch(94% 0.012 75)' }}
          >
            {combinedVerdict}
          </div>

          {tracker.byPerson.length > 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {tracker.byPerson.map((p) => (
                <WithholdingPaceTable key={p.personId} title={p.name} pace={p} federalLiability={p.federalLiability} stateLiability={p.stateLiability} />
              ))}
            </div>
          )}

          {tracker.byPerson.length > 1 && tracker.unassignedCount > 0 && (
            <p className="text-xs text-subtle m-0">
              {tracker.unassignedCount} logged paycheck{tracker.unassignedCount === 1 ? '' : 's'} aren't tagged to a
              partner — included in the household total above, but not in the per-partner breakdown.
            </p>
          )}

          <p className="text-xs text-subtle m-0">
            Projection assumes withholding stays level across the rest of the year's paychecks — it's a pace check,
            not a filing estimate. Per-partner liability is allocated by gross-income share, same as elsewhere in
            this app — not your actual withholding election. Compare it against your actual pay stub and
            year-to-date withholding totals.
          </p>
        </>
      )}
    </div>
  );
}
