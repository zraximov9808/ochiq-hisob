import { useMemo, useState } from 'react';
import { editedEntry, removeEntries } from '../../auto/apply';
import { isKnownAccount } from '../../engine/accounts';
import { formatAmount } from '../../engine/money';
import { formatDate } from '../../engine/period';
import { MONTH_NAMES } from '../../engine/registers';
import { sampleDoc } from '../../engine/sample';
import type { Entry, TaxTag } from '../../engine/types';
import { uid } from '../../engine/uid';
import { useT } from '../../i18n/useT';
import { actions, useApp } from '../../store/store';
import { AccountInput, AmountInput, Modal, PageHead, toast } from '../components/common';
import { JournalGrid } from '../journal/JournalGrid';

const MONTHS = MONTH_NAMES.map((m) => m.toLowerCase());

function defaultDate(year: number, month: number): string {
  if (month) return `${year}-${String(month).padStart(2, '0')}-01`;
  const iso = new Date().toISOString().slice(0, 10);
  return iso.startsWith(String(year)) ? iso : `${year}-01-01`;
}

export function JournalPage() {
  const t = useT();
  const { h } = useApp();
  const doc = h.doc;
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | 'auto' | 'manual'>('all');
  /** 0 — the whole year, 1–12 — one month. */
  const [month, setMonth] = useState(0);
  const [showTax, setShowTax] = useState(false);
  const [limit, setLimit] = useState(300);
  /** Rows ticked for deleting together. */
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [showTemplates, setShowTemplates] = useState(false);

  /** The page's filters: month, source and search. */
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\s/g, '');
    const ym = month ? `${doc.year}-${String(month).padStart(2, '0')}` : '';
    return (e: Entry) => {
      if (ym && !e.date.startsWith(ym)) return false;
      if ((source === 'auto' && !e.auto) || (source === 'manual' && e.auto)) return false;
      if (!q) return true;
      return (
        e.text.toLowerCase().includes(q) ||
        (e.doc ?? '').toLowerCase().includes(q) ||
        e.debit.startsWith(q) ||
        e.credit.startsWith(q) ||
        (digits !== '' && /^\d+$/.test(digits) && String(Math.round(e.amount / 100)).includes(digits)) ||
        formatDate(e.date).includes(q)
      );
    };
  }, [doc.year, query, source, month]);
  const rows = useMemo(
    () =>
      doc.entries
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => visible(e))
        .sort((a, b) => a.e.date.localeCompare(b.e.date) || a.i - b.i)
        .map((x) => x.e),
    [doc.entries, visible],
  );
  // the new-entry row is at the bottom, so the latest rows are the ones shown; earlier ones open above
  const hidden = Math.max(0, rows.length - limit);
  const shownRows = hidden ? rows.slice(hidden) : rows;

  const setTax = (id: string, tag: TaxTag | undefined) =>
    actions.update((d) => {
      const i = d.entries.findIndex((x) => x.id === id);
      if (i >= 0) d.entries[i] = editedEntry(d.entries[i], { ...d.entries[i], tax: tag });
    });

  const loadSample = () => {
    // the demo is a company of its own (by its STIR): it never overwrites this company's data
    const where = actions.openDoc(sampleDoc(doc.year), null);
    toast(where === 'current' ? 'Namuna ma’lumotlar yuklandi' : 'Namuna ma’lumotlar alohida korxona sifatida ochildi');
  };
  const clearJournal = () => {
    if (!doc.entries.length || !confirm(t(`Jurnaldagi ${doc.entries.length} ta provodka o‘chiriladi. Ctrl+Z bilan qaytarish mumkin. Davom etasizmi?`))) return;
    // deleted auto entries are remembered, so a later rebuild does not bring them back
    actions.update((d) => removeEntries(d, d.entries.map((e) => e.id)));
    setPicked(new Set());
  };
  const pickedNow = doc.entries.filter((e) => picked.has(e.id));
  const deletePicked = () => {
    if (!pickedNow.length || !confirm(t(`Tanlangan ${pickedNow.length} ta provodka o‘chiriladi. Ctrl+Z bilan qaytarish mumkin. Davom etasizmi?`))) return;
    actions.update((d) => removeEntries(d, pickedNow.map((e) => e.id)));
    toast(`${pickedNow.length} ta provodka o‘chirildi`);
    setPicked(new Set());
  };
  const togglePick = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };
  const pickAll = (on: boolean) =>
    setPicked(on ? new Set([...picked, ...rows.map((e) => e.id)]) : new Set([...picked].filter((id) => !rows.some((e) => e.id === id))));
  const exportJournal = async () => {
    try {
      const x = await import('../../excel/exportRegisters');
      await x.exportJournal(doc, month, rows);
    } catch (e) {
      toast(`Excel yaratilmadi: ${(e as Error).message}`);
    }
  };

  const period = month ? `${doc.year} yil ${MONTHS[month - 1]} oyi uchun` : `${doc.year} yil uchun`;
  const head = (
    <div className="reg-head">
      {doc.company.name && <div className="reg-company">{doc.company.name}</div>}
      <div className="reg-title">{t('Moliyaviy-xo‘jalik operatsiyalarini qayd etish')}</div>
      <div className="reg-title big">{t('JURNALI')}</div>
      <div className="reg-period">{t(period)}</div>
    </div>
  );

  return (
    <div className="page">
      <PageHead title="Provodkalar jurnali">
        {t('Provodkani jadvalning oxirgi qatoriga Excel’dagidek yozing — balans, 2-shakl va foyda solig‘i hisoboti bir vaqtda yangilanadi. Istalgan katakni joyida tuzatish mumkin.')}
      </PageHead>

      <div className="toolbar">
        <select className="input" style={{ maxWidth: 170 }} value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label={t('Davr')}>
          <option value={0}>{t(`${doc.year} yil — hammasi`)}</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {t(m[0].toUpperCase() + m.slice(1))}
            </option>
          ))}
        </select>
        <input className="input" style={{ maxWidth: 280 }} placeholder={t('Qidirish: mazmun, hujjat, hisobvaraq, summa')} value={query} onChange={(e) => setQuery(e.target.value)} />
        {doc.entries.some((e) => e.auto) && (
          <div className="seg" role="group" aria-label={t('Provodka manbasi')}>
            {(
              [
                ['all', 'Hammasi'],
                ['auto', 'Avto'],
                ['manual', 'Qo‘lda'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} className={source === id ? 'on' : ''} onClick={() => setSource(id)}>
                {t(label)}
              </button>
            ))}
          </div>
        )}
        <label className="small" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={showTax} onChange={(e) => setShowTax(e.target.checked)} />
          {t('Soliq ustuni')}
        </label>
        <button className="btn" onClick={() => setShowTemplates(true)}>
          ⟳ {t('Takroriy provodkalar')}
        </button>
        <button className="btn" onClick={exportJournal}>
          {t('Excel')}
        </button>
        {!doc.entries.length && (
          <button className="btn" onClick={loadSample}>
            {t('Namuna ma’lumotlar')}
          </button>
        )}
        {pickedNow.length > 0 && (
          <>
            <button className="btn danger" onClick={deletePicked}>
              {t(`Tanlanganlarni o‘chirish (${pickedNow.length})`)}
            </button>
            <button className="btn ghost" onClick={() => setPicked(new Set())}>
              {t('Tanlovni bekor qilish')}
            </button>
          </>
        )}
        <button className="btn ghost danger" onClick={clearJournal} disabled={!doc.entries.length}>
          {t('Jurnalni tozalash')}
        </button>
        <span className="muted small">
          {rows.length} / {doc.entries.length}
        </span>
      </div>

      <div className="card card-pad">
        <JournalGrid
          rows={shownRows}
          first={hidden}
          isVisible={visible}
          subs={doc.subaccounts}
          year={doc.year}
          picked={picked}
          onPick={togglePick}
          onPickAll={pickAll}
          showTax={showTax}
          onTax={setTax}
          draftDate={defaultDate(doc.year, month)}
          head={head}
          before={
            hidden ? (
              <div className="empty">
                <button className="btn" onClick={() => setLimit(limit + 500)}>
                  {t('Oldingi provodkalarni ko‘rsatish')} ({hidden})
                </button>
              </div>
            ) : undefined
          }
        />
      </div>
      {showTemplates && <TemplatesModal onClose={() => setShowTemplates(false)} />}
    </div>
  );
}

function TemplatesModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { h } = useApp();
  const doc = h.doc;
  const [tpl, setTpl] = useState({ text: '', debit: '', credit: '', amount: 0, day: 25 });
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const addTemplate = () => {
    if (!tpl.text || !isKnownAccount(tpl.debit, doc.subaccounts) || !isKnownAccount(tpl.credit, doc.subaccounts) || tpl.amount <= 0) {
      toast('Mazmun, hisobvaraqlar va summani to‘g‘ri kiriting');
      return;
    }
    actions.update((d) => {
      d.templates.push({ id: uid('t'), ...tpl, day: Math.min(31, Math.max(1, tpl.day)) });
    });
    setTpl({ text: '', debit: '', credit: '', amount: 0, day: tpl.day });
  };
  const generate = () => {
    const last = new Date(Date.UTC(doc.year, month, 0)).getUTCDate();
    let added = 0;
    actions.update((d) => {
      for (const p of d.templates) {
        const date = `${doc.year}-${String(month).padStart(2, '0')}-${String(Math.min(p.day, last)).padStart(2, '0')}`;
        const exists = d.entries.some((e) => e.date === date && e.text === p.text && e.debit === p.debit && e.credit === p.credit && e.amount === p.amount);
        if (exists) continue;
        d.entries.push({ id: uid(), date, text: p.text, debit: p.debit, credit: p.credit, amount: p.amount });
        added++;
      }
    });
    toast(added ? `${added} ta provodka yaratildi` : 'Bu oy uchun provodkalar allaqachon bor');
  };
  return (
    <Modal
      title={t('Takroriy provodkalar')}
      onClose={onClose}
      wide
      footer={
        <>
          <select className="input" style={{ width: 160 }} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {doc.year}, {i + 1}-{t('oy')}
              </option>
            ))}
          </select>
          <button className="btn primary" disabled={!doc.templates.length} onClick={generate}>
            {t('Tanlangan oy uchun yaratish')}
          </button>
          <button className="btn" onClick={onClose}>
            {t('Yopish')}
          </button>
        </>
      }
    >
      <p className="muted small">{t('Har oy takrorlanadigan provodkalarni (ijara, ish haqi, amortizatsiya) bir marta shablon qilib saqlang va kerakli oy uchun bitta tugma bilan yarating. Bir oyda ikki marta yaratilmaydi.')}</p>
      <table className="grid">
        <thead>
          <tr>
            <th>{t('Mazmun')}</th>
            <th>{t('Debet')}</th>
            <th>{t('Kredit')}</th>
            <th className="r">{t('Summa')}</th>
            <th className="c">{t('Kun')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {doc.templates.map((p) => (
            <tr key={p.id}>
              <td>{p.text}</td>
              <td className="dt-code">{p.debit}</td>
              <td className="kt-code">{p.credit}</td>
              <td className="r">{formatAmount(p.amount, 'som')}</td>
              <td className="c">{p.day}</td>
              <td>
                <button
                  className="icon-btn"
                  aria-label={t('O‘chirish')}
                  onClick={() =>
                    actions.update((d) => {
                      d.templates = d.templates.filter((x) => x.id !== p.id);
                    })
                  }
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
          <tr>
            <td>
              <input className="input" placeholder={t('Mazmun')} value={tpl.text} onChange={(e) => setTpl({ ...tpl, text: e.target.value })} />
            </td>
            <td style={{ width: 110 }}>
              <AccountInput side="dt" value={tpl.debit} onChange={(v) => setTpl({ ...tpl, debit: v })} />
            </td>
            <td style={{ width: 110 }}>
              <AccountInput side="kt" value={tpl.credit} onChange={(v) => setTpl({ ...tpl, credit: v })} />
            </td>
            <td style={{ width: 160 }}>
              <AmountInput value={tpl.amount} onChange={(v) => setTpl((s) => ({ ...s, amount: v }))} />
            </td>
            <td style={{ width: 70 }}>
              <input className="input" type="number" min={1} max={31} value={tpl.day} onChange={(e) => setTpl({ ...tpl, day: Number(e.target.value) })} />
            </td>
            <td>
              <button className="btn small" onClick={addTemplate}>
                +
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </Modal>
  );
}
