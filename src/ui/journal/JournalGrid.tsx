import { useEffect, useRef, useState, type ReactNode } from 'react';
import { editedEntry, removeEntry } from '../../auto/apply';
import { AUTO_KIND_LABEL, autoKind } from '../../auto/labels';
import { entryCodeProblem, findAccount, isChartCode, isKnownAccount, synthetic } from '../../engine/accounts';
import { parseAmount } from '../../engine/money';
import { formatDate, parseShortDate } from '../../engine/period';
import { TAX_LINES, TAX_LINE_BY_ID } from '../../engine/taxLines';
import { effectiveTax, suggestTax } from '../../engine/taxSuggest';
import type { Entry, SubAccount, TaxTag } from '../../engine/types';
import { uid } from '../../engine/uid';
import { useT } from '../../i18n/useT';
import { actions, getState } from '../../store/store';
import { toast } from '../components/common';

/** Editable columns, left to right, as on the paper journal (columns 2–7). */
const COLS = ['date', 'doc', 'text', 'amount', 'debit', 'credit'] as const;
type Col = (typeof COLS)[number];
type RowKey = number | 'd';

interface Draft {
  date: string;
  doc: string;
  text: string;
  amount: string;
  debit: string;
  credit: string;
}

/** So'm with two decimals, as on the paper journal (40 000 000,00). */
const som2 = (tiyin: number) => (tiyin / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function focusCell(row: RowKey, col: number) {
  const el = document.querySelector<HTMLInputElement>(`[data-cell="${row}:${col}"]`);
  if (el) {
    el.focus();
    el.select();
  }
}

/**
 * One cell: shows the stored value, keeps what is typed until it is accepted. Enter (or leaving the cell) offers
 * the text to `onCommit`, which answers with an error to show, or null. Esc brings the stored value back.
 */
function Cell(p: {
  row: RowKey;
  col: number;
  value: string;
  onCommit: (text: string) => string | null;
  onEnter: () => void;
  onVertical?: (dir: 1 | -1) => void;
  className?: string;
  list?: string;
  title?: string;
  placeholder?: string;
  inputMode?: 'decimal' | 'numeric' | 'text';
  /** Ctrl+Z / Ctrl+Y act on the journal (off in a half-typed new row: there they would undo the last saved entry). */
  appUndo?: boolean;
  /** Marked wrong from outside (the new row after a failed save). */
  invalid?: boolean;
  /** A rejected value's message, for the line under the table. */
  onError?: (message: string) => void;
}) {
  const [text, setText] = useState(p.value);
  const [err, setErr] = useState('');
  const [focused, setFocused] = useState(false);
  /** The stored value the cell last showed: while nothing is typed over it, the cell follows the store (undo, redo). */
  const shown = useRef(p.value);
  /** Text already handed over for the current value: Enter and the blur after it must not send it twice. */
  const sent = useRef<string | null>(null);
  useEffect(() => {
    // a rejected value stays (red) after the cell is left, until Esc or a value that is accepted
    if ((!focused && !err) || text === shown.current || text === sent.current) {
      setText(p.value);
      setErr('');
    }
    shown.current = p.value;
    sent.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.value, focused]);
  const commit = () => {
    if (text === p.value || text === sent.current) {
      setErr('');
      return true;
    }
    const e = p.onCommit(text);
    setErr(e ?? '');
    if (e) p.onError?.(e);
    else sent.current = text;
    return !e;
  };
  return (
    <input
      data-cell={`${p.row}:${p.col}`}
      className={`cell ${p.className ?? ''} ${err || p.invalid ? 'bad' : ''}`}
      value={text}
      title={err || p.title}
      list={p.list}
      placeholder={p.placeholder}
      inputMode={p.inputMode}
      onFocus={() => setFocused(true)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        // with nothing typed in this cell, Ctrl+Z / Ctrl+Y undo and redo the journal, as in a spreadsheet
        const k = e.key.toLowerCase();
        const redoKey = k === 'y' || k === 'н' || e.code === 'KeyY';
        const undoKey = k === 'z' || k === 'я' || e.code === 'KeyZ';
        if ((e.ctrlKey || e.metaKey) && p.appUndo !== false && (text === p.value || text === sent.current) && (undoKey || redoKey)) {
          e.preventDefault();
          if (redoKey || e.shiftKey) actions.redo();
          else actions.undo();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (commit()) p.onEnter();
        } else if (e.key === 'Escape') {
          setText(p.value);
          setErr('');
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !p.list && p.onVertical) {
          e.preventDefault();
          if (commit()) p.onVertical(e.key === 'ArrowDown' ? 1 : -1);
        }
      }}
    />
  );
}

/** Profit-tax line of an entry (shown when the tax column is on). */
function TaxCell({ e, onTax }: { e: Entry; onTax: (tag: TaxTag | undefined) => void }) {
  const t = useT();
  const tag = effectiveTax(e);
  const def = tag.line ? TAX_LINE_BY_ID.get(tag.line) : undefined;
  const touchesPL = [e.debit, e.credit].some((c) => synthetic(c).startsWith('9'));
  const sub = def
    ? `${def.annex === 1 ? 'Kt' : 'Dt'} ${def.annex === 1 ? e.credit : e.debit} → ${def.annex}-ilova ${def.code}`
    : e.closing
      ? 'yil yakuni yopish provodkasi'
      : touchesPL
        ? 'hisobotga kirmaydi'
        : 'moliyaviy natijaga ta’sir qilmaydi';
  return (
    <td className="tax-cell">
      <select
        tabIndex={-1}
        className={def ? (def.annex === 1 ? 'inc' : 'exp') : 'none'}
        value={tag.line ?? ''}
        onChange={(ev) => onTax({ line: ev.target.value || null, manual: true, nonDeductible: tag.nonDeductible && ev.target.value.startsWith('e') })}
      >
        <option value="">{t('— Hisobotga kirmaydi')}</option>
        <optgroup label={t('1-ilova: daromadlar')}>
          {TAX_LINES.filter((l) => l.annex === 1).map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} {t(l.label)}
            </option>
          ))}
        </optgroup>
        <optgroup label={t('2-ilova: xarajatlar')}>
          {TAX_LINES.filter((l) => l.annex === 2).map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} {t(l.label)}
            </option>
          ))}
        </optgroup>
      </select>
      <div className="sub">
        <span>{t(sub)}</span>
        {def?.annex === 2 && (
          <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center', color: tag.nonDeductible ? 'var(--warn)' : undefined }}>
            <input type="checkbox" tabIndex={-1} checked={!!tag.nonDeductible} onChange={(ev) => onTax({ line: tag.line, manual: true, nonDeductible: ev.target.checked })} />
            {t('chegirilmaydi')}
          </label>
        )}
        {e.tax?.manual && !e.closing && (
          <button className="link-num" tabIndex={-1} style={{ fontWeight: 400 }} onClick={() => onTax(undefined)} title={t('Avtomatik tanlovga qaytarish')}>
            {t('avto')}
          </button>
        )}
      </div>
    </td>
  );
}

export interface JournalGridProps {
  rows: Entry[];
  subs: SubAccount[];
  year: number;
  picked: Set<string>;
  onPick: (id: string) => void;
  onPickAll: (on: boolean) => void;
  showTax: boolean;
  onTax: (id: string, tag: TaxTag | undefined) => void;
  /** Date offered in the new-entry row. */
  draftDate: string;
  /** Title block above the table. */
  head: ReactNode;
  /** Earlier rows not shown because of the display limit (a button above the table). */
  before?: ReactNode;
  /** Number of rows before the first one shown, so T/r counts the whole list. */
  first?: number;
  /** Whether an entry passes the page's filters (month, search, source): a saved entry that does not is announced. */
  isVisible?: (e: Entry) => boolean;
}

/** The journal as a spreadsheet: every cell edits in place; the last row adds an entry. */
export function JournalGrid(p: JournalGridProps) {
  const t = useT();
  const { rows, subs, year } = p;
  const blank = (date: string): Draft => ({ date: formatDate(date), doc: '', text: '', amount: '', debit: '', credit: '' });
  const draftRef = useRef<Draft>(blank(p.draftDate));
  const [, redraw] = useState(0);
  const [error, setError] = useState('');
  /** The new-row cell a failed save points at. */
  const [draftErr, setDraftErr] = useState<Col | null>(null);
  const draft = draftRef.current;
  const setDraft = (patch: Partial<Draft>) => {
    draftRef.current = { ...draftRef.current, ...patch };
    setDraftErr(null);
    redraw((n) => n + 1);
  };
  const untouched = (d: Draft) => !d.doc.trim() && !d.text.trim() && !d.amount.trim() && !d.debit.trim() && !d.credit.trim();
  // picking another month moves the new row's date there, unless something is already typed in it
  useEffect(() => {
    if (untouched(draftRef.current)) setDraft({ date: formatDate(p.draftDate) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.draftDate]);
  const first = p.first ?? 0;

  const n = rows.length;
  const next = (row: RowKey, col: number) => {
    if (col < COLS.length - 1) return focusCell(row, col + 1);
    if (row !== 'd') focusCell(row + 1 < n ? row + 1 : 'd', 0);
  };
  const vertical = (row: RowKey, col: number, dir: 1 | -1) => {
    const i = row === 'd' ? n : row;
    const to = i + dir;
    if (to < 0) return;
    focusCell(to >= n ? 'd' : to, col);
  };

  /** Changes one field of a stored entry; a hand edit of an auto entry marks it edited. */
  const update = (id: string, patch: Partial<Entry>) => {
    // retyping the same value (40000000 for "40 000 000") changes nothing and makes no undo step
    const old = getState().h.doc.entries.find((x) => x.id === id);
    if (!old || Object.entries(patch).every(([k, v]) => (old as unknown as Record<string, unknown>)[k] === v || (k === 'doc' && !v && !old.doc))) return;
    actions.update((d) => {
      const i = d.entries.findIndex((x) => x.id === id);
      if (i < 0) return;
      const old = d.entries[i];
      const moved = 'debit' in patch || 'credit' in patch;
      const merged = { ...old, ...patch };
      const keepTax = !moved || (old.tax?.manual && old.debit === merged.debit && old.credit === merged.credit);
      const updated = editedEntry(old, { ...merged, tax: keepTax ? old.tax : undefined });
      if (!updated.doc) delete updated.doc;
      d.entries[i] = updated;
    });
  };

  const commitStored = (e: Entry, col: Col, text: string): string | null => {
    const v = text.trim();
    switch (col) {
      case 'date': {
        const iso = parseShortDate(v, year);
        if (!iso) return t('Sana noto‘g‘ri (masalan: 03.01)');
        if (!iso.startsWith(String(year))) return t(`Sana ${year}-yil ichida bo‘lishi kerak`);
        update(e.id, { date: iso });
        return null;
      }
      case 'doc':
        update(e.id, { doc: v });
        return null;
      case 'text':
        update(e.id, { text: v });
        return null;
      case 'amount': {
        const a = parseAmount(v);
        if (!a || a <= 0) return t('Summa noto‘g‘ri');
        update(e.id, { amount: a });
        return null;
      }
      default: {
        const problem = entryCodeProblem(v, subs);
        if (problem) return t(problem);
        const other = col === 'debit' ? e.credit : e.debit;
        if (v === other.trim()) return t('Debet va kredit bir xil bo‘lmasligi kerak');
        update(e.id, { [col]: v });
        return null;
      }
    }
  };

  /** Adds the new-entry row to the journal when it is complete; otherwise says what is missing. */
  const save = () => {
    // the cell being typed in hands its text over now; leaving it later would write it into the next, empty row
    (document.activeElement as HTMLElement | null)?.blur();
    const d = draftRef.current;
    const fail = (msg: string, col: Col) => {
      setError(t(msg));
      setDraftErr(col);
      focusCell('d', COLS.indexOf(col));
    };
    const iso = parseShortDate(d.date, year);
    if (!iso) return fail('Sana noto‘g‘ri. Masalan: 03.01', 'date');
    if (!iso.startsWith(String(year))) return fail(`Sana ${year}-yil ichida bo‘lishi kerak.`, 'date');
    const amount = parseAmount(d.amount.trim());
    if (!amount || amount <= 0) return fail('Summani kiriting.', 'amount');
    const debit = d.debit.trim();
    const credit = d.credit.trim();
    const dProblem = entryCodeProblem(debit, subs);
    if (dProblem) return fail(`Debet: ${dProblem}.`, 'debit');
    const cProblem = entryCodeProblem(credit, subs);
    if (cProblem) return fail(`Kredit: ${cProblem}.`, 'credit');
    if (debit === credit) return fail('Debet va kredit bir xil bo‘lmasligi kerak.', 'credit');
    const entry: Entry = { id: uid(), date: iso, text: d.text.trim(), debit, credit, amount, ...(d.doc.trim() ? { doc: d.doc.trim() } : {}) };
    actions.update((doc) => {
      doc.entries.push(entry);
    });
    setError('');
    setDraftErr(null);
    if (p.isVisible && !p.isVisible(entry)) toast(`Provodka qo‘shildi (${formatDate(iso)}), lekin joriy filtrda ko‘rinmaydi`);
    draftRef.current = blank(iso);
    redraw((x) => x + 1);
    requestAnimationFrame(() => focusCell('d', 0));
  };

  const accName = (code: string) => {
    const a = findAccount(code, subs);
    return a ? (isChartCode(code) ? t(a.name) : a.name) : t('Hisobvaraqlar rejasida yo‘q');
  };
  const unknown = (code: string) => code.trim() !== '' && !isKnownAccount(code, subs);

  const hint = (() => {
    if (!draft.debit.trim() && !draft.credit.trim()) return null;
    const tag = suggestTax({ debit: draft.debit, credit: draft.credit, text: draft.text });
    const line = tag.line ? TAX_LINE_BY_ID.get(tag.line) : null;
    return (
      <>
        {draft.debit.trim() && (
          <>
            <b className="dt">Dt {draft.debit.trim()}</b> {accName(draft.debit.trim())}
          </>
        )}
        {draft.debit.trim() && draft.credit.trim() && ' · '}
        {draft.credit.trim() && (
          <>
            <b className="kt">Kt {draft.credit.trim()}</b> {accName(draft.credit.trim())}
          </>
        )}
        <span className="muted">
          {' · '}
          {t('Foyda solig‘i:')} {line ? t(`${line.annex}-ilova ${line.code} ${line.label}`) : t('hisobotga kirmaydi')}
          {tag.nonDeductible && ` (${t('chegirilmaydi')})`}
        </span>
      </>
    );
  })();

  const allPicked = n > 0 && rows.every((e) => p.picked.has(e.id));
  const widths = { pick: 28, n: 40, date: 96, doc: 150, amount: 140, dt: 74, kt: 74 };

  return (
    <div className="register">
      {p.head}
      {p.before}
      <div className="table-wrap">
        <table className="reg journal-grid">
          <colgroup>
            <col style={{ width: widths.pick }} />
            <col style={{ width: widths.n }} />
            <col style={{ width: widths.date }} />
            <col style={{ width: widths.doc }} />
            <col />
            <col style={{ width: widths.amount }} />
            <col style={{ width: widths.dt }} />
            <col style={{ width: widths.kt }} />
            {p.showTax && <col style={{ width: 230 }} />}
            <col style={{ width: 34 }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2} className="pick">
                <input type="checkbox" tabIndex={-1} aria-label={t('Ko‘rsatilganlarning hammasini tanlash')} checked={allPicked} onChange={(ev) => p.onPickAll(ev.target.checked)} />
              </th>
              <th rowSpan={2}>{t('T/r')}</th>
              <th rowSpan={2}>{t('Sana')}</th>
              <th rowSpan={2}>{t('Boshlang‘ich hisob hujjatining nomi va raqami')}</th>
              <th rowSpan={2}>{t('Operatsiyaning mazmuni')}</th>
              <th rowSpan={2}>{t('Summa')}</th>
              <th colSpan={2}>{t('Schyotlar korrespondensiyasi')}</th>
              {p.showTax && <th rowSpan={2}>{t('Foyda solig‘i hisobotida')}</th>}
              <th rowSpan={2} />
            </tr>
            <tr>
              <th>{t('debet')}</th>
              <th>{t('kredit')}</th>
            </tr>
            <tr className="nums">
              <th />
              {[1, 2, 3, 4, 5, 6, 7].map((x) => (
                <th key={x}>{x}</th>
              ))}
              {p.showTax && <th />}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((e, i) => {
              const outside = !e.date.startsWith(String(year));
              return (
                <tr key={e.id} className={p.picked.has(e.id) ? 'picked' : undefined}>
                  <td className="pick">
                    <input type="checkbox" tabIndex={-1} aria-label={t('Tanlash')} checked={p.picked.has(e.id)} onChange={() => p.onPick(e.id)} />
                  </td>
                  <td className="n">
                    {first + i + 1}
                    {e.auto && (
                      <span
                        className="auto-mark"
                        title={`${t('avto')} · ${t(AUTO_KIND_LABEL[autoKind(e.auto.src)])}${e.auto.edited ? ` · ${t('tuzatilgan')}` : ''}`}
                      >
                        a
                      </span>
                    )}
                  </td>
                  {COLS.map((col, c) => {
                    const value =
                      col === 'date' ? formatDate(e.date) : col === 'amount' ? som2(e.amount) : col === 'doc' ? e.doc ?? '' : col === 'text' ? e.text : e[col];
                    const code = col === 'debit' || col === 'credit';
                    return (
                      <td key={col} className={`${col} ${code && unknown(e[col]) ? 'unknown' : ''} ${col === 'date' && outside ? 'outside' : ''}`}>
                        <Cell
                          row={i}
                          col={c}
                          value={value}
                          onCommit={(text) => commitStored(e, col, text)}
                          onError={(m) => setError(`${first + i + 1}-qator: ${m}`)}
                          onEnter={() => next(i, c)}
                          onVertical={(dir) => vertical(i, c, dir)}
                          list={code ? 'accounts-list' : undefined}
                          title={code ? `${e[col]} — ${accName(e[col])}` : undefined}
                          className={col === 'amount' ? 'num' : code ? 'code' : undefined}
                          inputMode={col === 'amount' ? 'decimal' : undefined}
                        />
                      </td>
                    );
                  })}
                  {p.showTax && <TaxCell e={e} onTax={(tag) => p.onTax(e.id, tag)} />}
                  <td className="del">
                    <button
                      className="icon-btn"
                      tabIndex={-1}
                      aria-label={t('O‘chirish')}
                      title={t('Provodkani o‘chirish (Ctrl+Z — qaytarish)')}
                      onClick={() =>
                        actions.update((d) => {
                          removeEntry(d, e.id);
                        })
                      }
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
            <tr className="draft">
              <td className="pick" />
              <td className="n">{first + n + 1}</td>
              {COLS.map((col, c) => {
                const code = col === 'debit' || col === 'credit';
                return (
                  <td key={col} className={`${col} ${code && unknown(draft[col]) ? 'unknown' : ''}`}>
                    <Cell
                      row="d"
                      col={c}
                      value={draft[col]}
                      onCommit={(text) => {
                        setDraft({ [col]: text } as Partial<Draft>);
                        return null;
                      }}
                      appUndo={untouched(draft)}
                      invalid={draftErr === col}
                      onEnter={() => (c === COLS.length - 1 ? save() : next('d', c))}
                      onVertical={(dir) => vertical('d', c, dir)}
                      list={code ? 'accounts-list' : undefined}
                      title={code && draft[col].trim() ? accName(draft[col].trim()) : undefined}
                      placeholder={
                        { date: 'kk.oo', doc: t('ESF №…, T/t №…'), text: t('Operatsiya mazmuni'), amount: '0,00', debit: '6010', credit: '5110' }[col]
                      }
                      className={col === 'amount' ? 'num' : code ? 'code' : undefined}
                      inputMode={col === 'amount' ? 'decimal' : undefined}
                    />
                  </td>
                );
              })}
              {p.showTax && <td />}
              <td className="del">
                <button className="icon-btn add" title={t('Qo‘shish (Enter)')} aria-label={t('Qo‘shish')} onClick={save}>
                  +
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid-foot small">
        {error ? (
          <span className="err-text" role="alert">
            {error}
          </span>
        ) : hint ? (
          <span>{hint}</span>
        ) : (
          <span className="muted">
            {t('Oxirgi qatorga yozing: Tab yoki Enter — keyingi katak, oxirgi katakda Enter — provodka qo‘shiladi. Istalgan katakni bosib tuzating, Esc — bekor qilish, Ctrl+Z — orqaga.')}
          </span>
        )}
      </div>
    </div>
  );
}
