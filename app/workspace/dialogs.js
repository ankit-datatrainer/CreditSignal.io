'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, FileText, LockKeyhole, X } from 'lucide-react';
import { calculations, managementKinds, metricNames } from '../../lib/engine.mjs';
import { companyFactsUrl, filingIndexUrl } from '../../data/registry.mjs';
import { dateLabel, displayQuarter, External, money, number } from './ui';
import { changeValue } from './views';

export function Dialog({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
      if (dialog.open) dialog.close();
    };
  }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" className={wide ? 'dialog drawer' : 'dialog'}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div className="dialog-content"><header className="dialog-head"><h2 id="dialog-title">{title}</h2>
      <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><X size={20}/></button>
    </header>{children}</div>
  </dialog>;
}

function FormStatus({ error }) {
  return error ? <p className="form-error" role="alert">{error}</p> : null;
}

export function AuthForm({ request, session, onDone, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const connected = session.database === 'supabase';
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await request(session.email ? 'sign-out' : 'sign-in', Object.fromEntries(new FormData(e.currentTarget)));
      await onDone();
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <Dialog title={session.email ? 'Research account' : 'Researcher sign-in'} onClose={onClose}>
    <form className="dialog-form" onSubmit={submit}>
      {session.email ? <p>{session.email} · {session.researcher ? 'Researcher access' : 'Read-only access'}</p> :
        connected ? <>
          <p>Sign in with your invited Supabase account to save evidence and run analyses.</p>
          <label>Email<input type="email" name="email" autoComplete="username" required /></label>
          <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
        </> : <p>The workspace is using its built-in SEC snapshot. Researcher sign-in becomes available after Supabase is connected.</p>}
      <FormStatus error={error}/>
      {connected && <button type="submit" className="button primary" disabled={busy}><LockKeyhole size={16}/>
        {busy ? 'Working…' : session.email ? 'Sign out' : 'Sign in'}</button>}
    </form>
  </Dialog>;
}

export function SupplementForm({ row, request, onDone, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await request('evidence', { ...values, ticker: row.ticker, quarter: row.quarter, allowed: values.allowed === 'on' });
      await onDone();
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <Dialog title="Add dated evidence" onClose={onClose}>
    <form className="dialog-form" onSubmit={submit}>
      <p>{row.ticker} · {displayQuarter(row.quarter)} · cutoff {dateLabel(row.cutoff)}</p>
      <div className="field-row">
        <label>Source type<select name="kind" defaultValue="prepared">{Object.entries(managementKinds).map(([key,name]) =>
          <option key={key} value={key}>{name}</option>)}</select></label>
        <label>Publication date<input type="date" name="publicationDate" max={row.cutoff} required /></label>
      </div>
      <label>Original HTTPS source<input type="url" name="url" required placeholder="https://" maxLength={1500} /></label>
      <label>Section or call segment<input name="section" required minLength={2} maxLength={130} /></label>
      <div className="field-row"><label>Speaker<input name="speaker" maxLength={130} /></label><label>Call timestamp<input name="timestamp" placeholder="00:18:42" maxLength={45} /></label></div>
      <label>Short exact source passage<textarea name="excerpt" minLength={20} maxLength={1200} rows={4} required /></label>
      <label className="checkbox-label"><input type="checkbox" name="allowed" required />I can use this excerpt for the study and submit it to the configured AI provider.</label>
      <FormStatus error={error}/>
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save passage'}</button>
    </form>
  </Dialog>;
}

export function EvidenceDrawer({ entry, row, saved, session, request, onDone, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const label = managementKinds[entry.kind] || { financial: 'Financial filing', macro: 'Macro context', covenant: 'Covenant', forecast: 'Forecast' }[entry.kind];
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setSuccess(false);
    try {
      await request('review', { ...Object.fromEntries(new FormData(e.currentTarget)), ticker: entry.ticker, quarter: entry.quarter, evidenceId: entry.id });
      await onDone();
      setSuccess(true);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <Dialog title="Evidence inspector" onClose={onClose} wide>
    <div className="drawer-body">
      <div className="eyebrow">{entry.ticker} · {displayQuarter(entry.quarter)} · {label}</div>
      <h3>{entry.section}</h3>
      <dl className="provenance"><div><dt>Published</dt><dd>{dateLabel(entry.publicationDate)}</dd></div>
        <div><dt>Cutoff</dt><dd>{dateLabel(row?.cutoff)}</dd></div>
        {entry.speaker && <div><dt>Speaker</dt><dd>{entry.speaker}</dd></div>}
        {entry.timestamp && <div><dt>Call timestamp</dt><dd>{entry.timestamp}</dd></div>}</dl>
      <blockquote>“{entry.excerpt}”</blockquote>
      <External url={entry.url}>Open original source</External>
      <p className="identifier">{entry.id}</p>
      {entry.kind === 'financial' && <details>
        <summary>Original XBRL facts and calculation record</summary>
        <p><External url={companyFactsUrl(entry.ticker)}>Open SEC Company Facts</External></p>
        <div className="table-scroll"><table><thead><tr><th>Metric</th><th>Normalized USDm</th><th>Original tags and USD</th></tr></thead><tbody>
          {Object.entries(row.raw).map(([key, facts]) => <tr key={key}><td>{metricNames[key] || key}</td>
            <td>{money(row.metrics[key], 2)}</td><td>{facts.map((f,i) => <small className="fact" key={i}>{f.tag}<br/>{number(f.val,'',0)} · <External url={filingIndexUrl(entry.ticker, f.accn)}>{f.accn}</External></small>)}</td></tr>)}
        </tbody></table></div>
        <div className="row-list">{Object.entries(calculations).map(([key, formula]) => <div key={key} className="line-item"><strong>{metricNames[key]}</strong><small>{formula}</small></div>)}</div>
      </details>}
      {session.researcher && <form className="dialog-form review-form" onSubmit={submit}>
        <label>Audit category<select name="category" defaultValue={saved?.category || 'Supported'}>
          {['Supported','Extraction','Calculation','Reasoning','Judgment'].map(tag => <option key={tag}>{tag}</option>)}
        </select></label>
        <label>Review note<textarea name="note" rows={3} maxLength={1000} defaultValue={saved?.note || ''} /></label>
        <FormStatus error={error}/>
        {success && <p role="status" className="positive">Review saved.</p>}
        <button className="button primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save review'}</button>
      </form>}
    </div>
  </Dialog>;
}

function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportForm({ row, history, company, onClose }) {
  const file = `creditsignal-${row.ticker.toLowerCase()}-${row.quarter.toLowerCase()}`;
  const fields = ['revenue','grossProfit','operatingIncome','netIncome','cash','debt','interest','operatingCashFlow','capex','freeCashFlow'];
  function exportMemo() {
    const lines = [
      `# CreditSignal.org · ${company.name} · ${displayQuarter(row.quarter)}`,
      '', `Frozen cutoff ${row.cutoff}`, `Research risk ${row.scores.combined ?? 'Unavailable'}/100 · ${row.status}`,
      `Financial-only score ${row.scores.quant ?? 'Unavailable'}/100`,
      `OpenRouter assessment ${row.run?.output.riskScore ?? 'Unavailable'}`,
      '', '## Financial movements',
      ...row.changes.map(change => `- ${metricNames[change.metric]} — ${changeValue(change.metric,change.value)} (${change.evidenceIds.join(', ')})`),
      '', '## AI reasons',
      ...(row.run?.output.reasons.map(r => `- ${r.text} (${r.evidenceIds.join(', ')})`) || []),
      '', '## Evidence at cutoff', ...history.flatMap(q => q.evidence.map(e => `- ${e.id} · ${e.publicationDate} · ${e.url}`)),
    ];
    download(file + '.md', lines.join('\n') + '\n', 'text/markdown;charset=utf-8');
  }
  function exportCsv() {
    const rows = [
      ['ticker','quarter','period_end','filing_date','cutoff',...fields,'quant_risk','research_risk','source_url'],
      ...history.map(q => [q.ticker,q.quarter,q.periodEnd,q.filingDate,q.cutoff,
        ...fields.map(f => q.derived[f] ?? q.metrics[f] ?? ''),q.scores.quant ?? '',q.scores.combined ?? '',q.url]),
    ];
    download(file + '.csv', rows.map(columns => columns.map(value => '"' + String(value).replaceAll('"','""') + '"').join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  }
  return <Dialog title="Export research" onClose={onClose}>
    <p>{company.name} through {displayQuarter(row.quarter)} · frozen {dateLabel(row.cutoff)}</p>
    <div className="export-choices"><button className="button subtle" onClick={exportMemo}><FileText size={17}/> Download research memo</button>
      <button className="button subtle" onClick={exportCsv}><Download size={17}/> Download financial CSV</button></div>
  </Dialog>;
}
