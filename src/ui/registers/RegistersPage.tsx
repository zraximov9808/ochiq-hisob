import { useMemo, useState, type ReactNode } from 'react';
import { accountName, synthetic } from '../../engine/accounts';
import type { Unit } from '../../engine/money';
import { formatDate, type Quarter } from '../../engine/period';
import { accountBook, chessboard, MONTH_NAMES, monthlySummary, periodDates, periodLabel, statementChecks, type RegisterKind, type RegisterOpts } from '../../engine/registers';
import { trialBalanceFor } from '../../engine/trialBalance';
import type { Doc } from '../../engine/types';

import { useT } from '../../i18n/useT';
import { useApp } from '../../store/store';
import { PageHead, toast } from '../components/common';

export type RegisterTab = 'book' | 'chess' | 'monthly' | 'statement';

const TABS: Array<[RegisterTab, string]> = [
  ['book', 'Hisob kitobi'],
  ['chess', 'Shaxmatka'],
  ['monthly', 'Oylik jamlanma'],
  ['statement', 'Jamlanma qaydnoma'],
];
const QUARTERS: Array<[Quarter, string]> = [
  [1, 'I chorak'],
  [2, 'Yarim yil'],
  [3, '9 oy'],
  [4, 'Yillik'],
];

/** Money as on the sample sheets: thousands with one decimal, or so'm with two; zero left blank. */
function money(tiyin: number, unit: Unit, blankZero = true): string {
  if (blankZero && !tiyin) return '';
  const v = unit === 'ming' ? tiyin / 100_000 : tiyin / 100;
  const d = unit === 'ming' ? 1 : 2;
  return v.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
}
const split = (net: number): [number, number] => (net >= 0 ? [net, 0] : [0, -net]);

function nameOf(code: string, doc: Doc, t: (s: string) => string) {
  return code.includes('.') ? accountName(code, doc.subaccounts) : t(accountName(code)) || t('Hisobvaraqlar rejasida yo‘q');
}

/** Accounts that have a balance or turnover this year, for the account picker. */
function usedAccounts(doc: Doc): string[] {
  const s = new Set<string>();
  for (const o of doc.opening) s.add(synthetic(o.account));
  for (const e of doc.entries) s.add(synthetic(e.debit)).add(synthetic(e.credit));
  return [...s].filter(Boolean).sort();
}

function Head({ lines, children }: { lines: string[]; children?: ReactNode }) {
  return (
    <div className="reg-head">
      {lines.filter(Boolean).map((l, i) => (
        <div key={i} className={i === 0 ? 'reg-company' : 'reg-title'}>
          {l}
        </div>
      ))}
      {children}
    </div>
  );
}

function Checks({ items }: { items: Array<[boolean, string]> }) {
  const t = useT();
  return (
    <div className="reg-checks">
      {items.map(([ok, text]) => (
        <span key={text} className={ok ? 'ok' : 'bad'}>
          {ok ? '✓' : '!'} {t(text)}
        </span>
      ))}
    </div>
  );
}

/** Balances and turnover of all accounts, with the three checks and signatures (sample: "jamlanma qaydnomasi"). */
function StatementView(p: { doc: Doc; from: string; to: string; unit: Unit; label: string; subs: boolean; onSubs: (on: boolean) => void }) {
  const { doc, from, to, unit, label, subs } = p;
  const t = useT();
  const tb = useMemo(() => trialBalanceFor(doc, from, to), [doc, from, to]);
  const ok = statementChecks(tb);
  const T = tb.totals;
  return (
    <>
      <Head lines={[doc.company.name, t('Moliyaviy-xo‘jalik operatsiyalarini hisobga olish jamlanma'), `${t('QAYDNOMASI')} (${t(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')})`, t(label)]} />
      <Checks
        items={[
          [ok.opening, 'boshlang‘ich teng'],
          [ok.turnover, 'aylanma teng'],
          [ok.closing, 'oxirgi qoldiq teng'],
        ]}
      />
      <label className="small" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginBottom: 8 }}>
        <input type="checkbox" checked={subs} onChange={(e) => p.onSubs(e.target.checked)} />
        {t('Subschyotlarni ko‘rsatish')}
      </label>
      <div className="table-wrap">
        <table className="reg">
          <thead>
            <tr className="total-top">
              <th colSpan={2}>{t('JAMI')}</th>
              {[T.openDr, T.openCr, T.dr, T.cr, T.closeDr, T.closeCr].map((v, i) => (
                <th key={i} className="r">
                  {money(v, unit, false)}
                </th>
              ))}
            </tr>
            <tr>
              <th rowSpan={2} colSpan={2}>
                {t('Schyotning raqami va nomi')}
              </th>
              <th colSpan={2}>{t('Hisobot boshiga qoldiq')}</th>
              <th colSpan={2}>{t('Schyotlar bo‘yicha jami aylanma')}</th>
              <th colSpan={2}>{t('Hisobot oxiriga qoldiq')}</th>
            </tr>
            <tr>
              {['Debet', 'Kredit', 'Debet', 'Kredit', 'Debet', 'Kredit'].map((x, i) => (
                <th key={i}>{t(x)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tb.rows
              .filter((r) => subs || r.level === 'syn')
              .map((r) => (
                <tr key={r.code} className={r.level === 'sub' ? 'sub' : undefined}>
                  <td className="c">{r.code}</td>
                  <td>{r.level === 'sub' ? r.name : t(r.name) || t('Hisobvaraqlar rejasida yo‘q')}</td>
                  {[r.openDr, r.openCr, r.dr, r.cr].map((v, i) => (
                    <td key={i} className="r">
                      {money(v, unit)}
                    </td>
                  ))}
                  <td className="r bal">{money(r.closeDr, unit)}</td>
                  <td className="r bal">{money(r.closeCr, unit)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="reg-signs">
        <div>
          <span>{t('Rahbar')}</span>
          <span className="line">{t('(imzo)')}</span>
          <span className="line">{doc.company.director || t('(F.I.O.)')}</span>
        </div>
        <div>
          <span>{t('Buxgalter')}</span>
          <span className="line">{t('(imzo)')}</span>
          <span className="line">{doc.company.accountant || t('(F.I.O.)')}</span>
        </div>
      </div>
    </>
  );
}

/** Every entry on one account with the balance after it (sample: "hisobga olish kitobi"). */
function BookView({ doc, account, from, to, unit, label }: { doc: Doc; account: string; from: string; to: string; unit: Unit; label: string }) {
  const t = useT();
  const b = useMemo(() => accountBook(doc, account, from, to), [doc, account, from, to]);
  const [oDr, oCr] = split(b.opening);
  const [cDr, cCr] = split(b.closing);
  return (
    <>
      <Head
        lines={[doc.company.name, t('Moliyaviy-xo‘jalik operatsiyalarini hisobga olish'), `${t('KITOBI')} (${t(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')})`, `${t('Schyot raqami va nomi')}: ${account} ${nameOf(account, doc, t)}`, t(label)]}
      />
      <div className="table-wrap">
        <table className="reg">
          <thead>
            <tr>
              <th rowSpan={2}>{t('T/r')}</th>
              <th rowSpan={2}>{t('Sana')}</th>
              <th rowSpan={2}>{t('Boshlang‘ich hisob hujjatining nomi va raqami')}</th>
              <th rowSpan={2}>{t('Operatsiyaning mazmuni')}</th>
              <th rowSpan={2}>{t('Summa')}</th>
              <th colSpan={2}>{t('Schyotlar korrespondensiyasi')}</th>
              <th colSpan={2}>{t('Qoldiq')}</th>
            </tr>
            <tr>
              {['debet', 'kredit', 'debet', 'kredit'].map((x, i) => (
                <th key={i}>{t(x)}</th>
              ))}
            </tr>
            <tr className="nums">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="total">
              <td />
              <td />
              <td className="lbl">{t('Jami aylanma')}</td>
              <td className="lbl">{t('Davr boshiga qoldiq')}</td>
              <td />
              <td className="r">{money(b.dr, unit, false)}</td>
              <td className="r">{money(b.cr, unit, false)}</td>
              <td className="r">{money(oDr, unit)}</td>
              <td className="r">{money(oCr, unit)}</td>
            </tr>
            {b.rows.map((r) => {
              const [dr, cr] = split(r.balance);
              return (
                <tr key={r.n}>
                  <td className="r">{r.n}</td>
                  <td className="c">{formatDate(r.date)}</td>
                  <td>{r.doc}</td>
                  <td>{r.text}</td>
                  <td className="r">{money(r.amount, unit)}</td>
                  <td className="c">{r.debit}</td>
                  <td className="c">{r.credit}</td>
                  <td className="r bal">{money(dr, unit)}</td>
                  <td className="r bal">{money(cr, unit)}</td>
                </tr>
              );
            })}
            <tr className="total">
              <td />
              <td />
              <td />
              <td className="lbl">{t('Davr oxiriga qoldiq')}</td>
              <td />
              <td />
              <td />
              <td className="r">{money(cDr, unit)}</td>
              <td className="r">{money(cCr, unit)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {!b.rows.length && <div className="empty">{t('Bu davrda shu schyot bo‘yicha provodka yo‘q.')}</div>}
    </>
  );
}

/** Debit × credit turnover between accounts (sample: "schyotlar korrespondensiyasi — shaxmatka"). */
function ChessView({ doc, from, to, unit, label }: { doc: Doc; from: string; to: string; unit: Unit; label: string }) {
  const t = useT();
  const c = useMemo(() => chessboard(doc, from, to), [doc, from, to]);
  return (
    <>
      <Head lines={[doc.company.name, t('SCHYOTLAR KORRESPONDENSIYASI (SHAXMATKA)'), `${t(label)} · ${t(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')}`]} />
      <Checks items={[[c.matchesLedger, c.matchesLedger ? 'Balans aylanmasiga teng' : 'Balans aylanmasiga teng emas']]} />
      <div className="table-wrap">
        <table className="reg chess">
          <thead>
            <tr>
              <th rowSpan={2} colSpan={2}>
                {t('Debet')} ↓ / {t('Kredit')} →
              </th>
              <th>{t('Jami')}</th>
              {c.credits.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
            <tr>
              <th className="small">{t('debet bo‘yicha')}</th>
              {c.credits.map((k) => (
                <th key={k} className="small name">
                  {nameOf(k, doc, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="total">
              <td />
              <td className="lbl">{t('Jami kredit bo‘yicha')}</td>
              <td className="r">{money(c.total, unit, false)}</td>
              {c.credits.map((k) => (
                <td key={k} className="r">
                  {money(c.colTotal(k), unit)}
                </td>
              ))}
            </tr>
            {c.debits.map((d) => (
              <tr key={d}>
                <td className="c code-b">{d}</td>
                <td className="name">{nameOf(d, doc, t)}</td>
                <td className="r bal">{money(c.rowTotal(d), unit)}</td>
                {c.credits.map((k) => (
                  <td key={k} className="r">
                    {money(c.cell(d, k), unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** One account month by month (sample: "5110 hisob-kitob schyoti" by months). */
function MonthlyView({ doc, account, unit }: { doc: Doc; account: string; unit: Unit }) {
  const t = useT();
  const m = useMemo(() => monthlySummary(doc, account), [doc, account]);
  const [oDr, oCr] = split(m.opening);
  return (
    <>
      <Head lines={[doc.company.name, `${account} ${nameOf(account, doc, t)}`.toUpperCase(), `${doc.year} ${t('yil')} · ${t(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')}`]} />
      <div className="table-wrap">
        <table className="reg monthly">
          <thead>
            <tr>
              <th rowSpan={2}>{t('Sana')}</th>
              <th colSpan={m.corr.length + 1}>
                {t('Hisobvaraqlar kreditidan')} {account} {t('hisobvaraq debetiga')}:
              </th>
              <th>{t('Debet')}</th>
              <th>{t('Kredit')}</th>
              <th colSpan={2}>{t('Qoldiq')}</th>
            </tr>
            <tr>
              {m.corr.map((k) => (
                <th key={k} title={nameOf(k, doc, t)}>
                  {k}
                </th>
              ))}
              <th>{t('Boshqa schyotlar')}</th>
              <th>{t('bo‘yicha jami')}</th>
              <th>{t('bo‘yicha jami')}</th>
              <th>{t('d-t')}</th>
              <th>{t('k-t')}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="total">
              <td className="lbl" colSpan={m.corr.length + 4}>
                {t('Yil boshiga qoldiq')}
              </td>
              <td className="r">{money(oDr, unit)}</td>
              <td className="r">{money(oCr, unit)}</td>
            </tr>
            {m.months.map((r) => {
              const [dr, cr] = split(r.closing);
              return (
                <tr key={r.month}>
                  <td className="month">{t(MONTH_NAMES[r.month - 1])}</td>
                  {m.corr.map((k) => (
                    <td key={k} className="r">
                      {money(r.byCorr[k], unit)}
                    </td>
                  ))}
                  <td className="r">{money(r.other, unit)}</td>
                  <td className="r bal">{money(r.dr, unit)}</td>
                  <td className="r bal">{money(r.cr, unit)}</td>
                  <td className="r bal">{money(dr, unit)}</td>
                  <td className="r bal">{money(cr, unit)}</td>
                </tr>
              );
            })}
            <tr className="total">
              <td className="lbl">{t('Jami')}</td>
              {m.corr.map((k) => (
                <td key={k} className="r">
                  {money(m.totals.byCorr[k], unit)}
                </td>
              ))}
              <td className="r">{money(m.totals.other, unit)}</td>
              <td className="r">{money(m.totals.dr, unit, false)}</td>
              <td className="r">{money(m.totals.cr, unit, false)}</td>
              <td />
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Registers in the sample layout: account book, chessboard, monthly summary, summary statement. */
export function RegistersPage({ initial = 'book' }: { initial?: RegisterTab }) {
  const t = useT();
  const { h, ui } = useApp();
  const doc = h.doc;
  const unit = ui.unit;
  const [tab, setTab] = useState<RegisterTab>(initial);
  const used = useMemo(() => usedAccounts(doc), [doc]);
  const [account, setAccount] = useState(() => (used.includes('5110') ? '5110' : used[0] ?? '5110'));
  const [accText, setAccText] = useState(account);
  /** "m1"…"m12" for a month, "q1"…"q4" for the cumulative periods. */
  const [period, setPeriod] = useState(`q${ui.quarter}`);
  /** Summary statement: subaccounts under their account (on screen and in Excel). */
  const [subs, setSubs] = useState(false);

  const opts: RegisterOpts = {
    kind: tab as RegisterKind,
    account,
    unit,
    subs,
    ...(period.startsWith('m') ? { month: Number(period.slice(1)) } : { quarter: Number(period.slice(1)) as Quarter }),
  };
  const sel = opts.month ? { kind: 'month' as const, month: opts.month } : { kind: 'quarter' as const, quarter: opts.quarter! };
  const { from, to } = periodDates(doc.year, sel);
  const label = periodLabel(doc.year, opts);

  const download = async () => {
    try {
      const x = await import('../../excel/exportRegisters');
      await x.exportRegister(opts, doc);
    } catch (e) {
      toast(`Excel yaratilmadi: ${(e as Error).message}`);
    }
  };
  const pickAccount = (v: string) => {
    const code = v.trim();
    if (code) setAccount(code);
  };

  return (
    <div className="page">
      <PageHead title="Hisob registrlari">
        {t('Buxgalteriya registrlari namunadagi ko‘rinishda: schyot kitobi, shaxmatka, schyotning oylar bo‘yicha jamlanmasi va jamlanma qaydnoma. Hammasi provodkalardan avtomatik tuziladi va Excel’ga xuddi shunday yuklanadi.')}
      </PageHead>
      <div className="toolbar">
        <div className="seg" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {t(label)}
            </button>
          ))}
        </div>
        <button className="btn primary" onClick={download}>
          {t('Excel’ga yuklab olish')}
        </button>
      </div>
      <div className="card card-pad register">
        <div className="reg-select">
          {(tab === 'book' || tab === 'monthly') && (
            <>
              <label htmlFor="reg-acc">{t('Schyot')} ▸</label>
              <input
                id="reg-acc"
                className="input"
                list="reg-accounts"
                value={accText}
                onChange={(e) => {
                  setAccText(e.target.value);
                  if (used.includes(e.target.value.trim())) pickAccount(e.target.value);
                }}
                onBlur={() => pickAccount(accText)}
                onKeyDown={(e) => e.key === 'Enter' && pickAccount(accText)}
                style={{ width: 300 }}
              />
              <datalist id="reg-accounts">
                {used.map((c) => (
                  <option key={c} value={c}>
                    {nameOf(c, doc, t)}
                  </option>
                ))}
              </datalist>
            </>
          )}
          {tab !== 'monthly' && (
            <>
              <label htmlFor="reg-period">{t('Davr')} ▸</label>
              <select id="reg-period" className="input" value={period} onChange={(e) => setPeriod(e.target.value)}>
                <optgroup label={t('Oy')}>
                  {MONTH_NAMES.map((m, i) => (
                    <option key={m} value={`m${i + 1}`}>
                      {t(`${m} ${doc.year} y.`)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t('O‘sib boruvchi')}>
                  {QUARTERS.map(([q, l]) => (
                    <option key={q} value={`q${q}`}>
                      {t(`${l} ${doc.year} y.`)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </>
          )}
        </div>
        {tab === 'book' && <BookView doc={doc} account={account} from={from} to={to} unit={unit} label={label} />}
        {tab === 'chess' && <ChessView doc={doc} from={from} to={to} unit={unit} label={label} />}
        {tab === 'monthly' && <MonthlyView doc={doc} account={account} unit={unit} />}
        {tab === 'statement' && <StatementView doc={doc} from={from} to={to} unit={unit} label={label} subs={subs} onSubs={setSubs} />}
      </div>
    </div>
  );
}
