'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity, ArrowUpRight, AudioLines, BookOpenText, ChartNoAxesCombined, ChevronDown, CircleDot,
  Download, Files, FlaskConical, GitCompareArrows, House, Landmark, Menu, Telescope, UserRound, X,
} from 'lucide-react';
import { Brand, dateLabel, displayQuarter, Empty, ThemeButton, useTheme } from './ui';
import { Borrower, Changes, Credit, Divergence, Evaluation, Evidence, Language, Portfolio, SourceRegistry, Stress } from './views';
import { AuthForm, EvidenceDrawer, ExportForm, SupplementForm } from './dialogs';
import { buildSeries } from '../../lib/engine.mjs';

const links = [
  ['portfolio','Portfolio',House], ['borrower','Borrower profile',ChartNoAxesCombined], ['changes','What changed?',Activity],
  ['language','Management language',AudioLines], ['divergence','Divergence',GitCompareArrows], ['credit','Credit & covenants',Landmark],
  ['stress','Stress lab',FlaskConical], ['backtest','Backtest',Telescope], ['evidence','Evidence library',Files], ['sources','Sources & methodology',BookOpenText],
];
const defaultSelection = { view: 'portfolio', ticker: 'CVNA', quarter: null };

async function request(action = '', payload) {
  const response = await fetch('/api/research' + (action ? '/' + action : ''), payload === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Research service unavailable.');
  return result;
}

function getSelection() {
  const q = new URLSearchParams(window.location.search);
  return {
    view: links.some(([id]) => id === q.get('view')) ? q.get('view') : 'portfolio',
    ticker: ['CVNA','BYND'].includes(q.get('ticker')) ? q.get('ticker') : 'CVNA',
    quarter: /^20\d{2}-Q[1-4]$/.test(q.get('quarter') || '') ? q.get('quarter') : null,
  };
}

export default function Dashboard({ initial }) {
  const [data, setData] = useState(initial);
  const [selection, setSelection] = useState(defaultSelection);
  const preference = useTheme();
  const { theme } = preference;
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);
  const [nav, setNav] = useState(false);
  const [modal, setModal] = useState(null);

  const refresh = useCallback(async () => {
    const next = await request();
    setData(next);
    setError('');
  }, []);

  useEffect(() => {
    const loadSelection = () => setSelection(getSelection());
    loadSelection();
    window.addEventListener('popstate', loadSelection);
    if (!initial) refresh().catch(e => setError(e.message));
    return () => window.removeEventListener('popstate', loadSelection);
  }, [initial, refresh]);

  function move(change, scroll = false) {
    const next = { ...selection, ...change };
    setSelection(next);
    setNav(false);
    setStatus('');
    const url = new URL(location.href);
    Object.entries(next).forEach(([key,value]) => value === null ? url.searchParams.delete(key) : url.searchParams.set(key,value));
    if (url.href !== location.href) window.history.pushState(null,'',url);
    if (scroll) window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const current = data?.series[selection.ticker] || [];
  const row = current.find(q => q.quarter === selection.quarter) || current.at(-1);
  const history = current.filter(q => row && q.periodEnd <= row.periodEnd && q.cutoff <= row.cutoff);
  const session = data?.session || { database: 'snapshot', aiConfigured: false, researcher: false, email: null };
  const company = data?.companies[selection.ticker];
  const view = selection.view;
  const go = (view) => move({ view }, true);
  const goBorrower = (ticker, quarter) => move({ ticker, quarter: quarter || row?.quarter || null, view: 'borrower' }, true);
  const selectQuarter = (quarter) => move({ quarter });
  const onEvidence = (id) => {
    if (!id || !data) return;
    const sourceRow = Object.values(data.series).flat().find(q => q.evidence.some(e => e.id === id));
    if (sourceRow) setModal({ type: 'evidence', entry: sourceRow.evidence.find(e => e.id === id), row: sourceRow });
  };
  async function analyze() {
    setPending(row); setStatus('');
    try {
      const result = await request('analyze', { ticker: row.ticker, quarter: row.quarter });
      if (result.saved) await refresh();
      else setData(previous => {
        const records = Object.values(previous.series).flat();
        const runs = Object.fromEntries(records.filter(q => q.run).map(q => [`${q.ticker}/${q.quarter}`, q.run]));
        runs[`${row.ticker}/${row.quarter}`] = result.run;
        return { ...previous, series: buildSeries(records, runs) };
      });
      setStatus(`Analysis ${result.saved ? 'saved' : 'ready'} for ${row.ticker} ${displayQuarter(row.quarter)}.`);
    } catch (error) { setStatus(error.message); } finally { setPending(null); }
  }
  const viewProps = { row, history, company, theme, selectQuarter, onEvidence, go, session, request };
  const screens = {
    portfolio: () => <Portfolio {...viewProps} data={data} quarter={row.quarter} open={goBorrower} />,
    borrower: () => <Borrower {...viewProps}/>,
    changes: () => <Changes {...viewProps}/>,
    language: () => <Language key={`${row.ticker}-${row.quarter}`} {...viewProps} pending={pending}
      onAnalyze={analyze} onSupplement={() => setModal({ type: 'supplement' })} />,
    divergence: () => <Divergence {...viewProps}/>,
    credit: () => <Credit {...viewProps}/>,
    stress: () => <Stress key={`${row.ticker}-${row.quarter}`} {...viewProps}/>,
    backtest: () => <Evaluation data={data} goBorrower={goBorrower}/>,
    evidence: () => <Evidence {...viewProps} onSupplement={() => setModal({ type: 'supplement' })} reviews={data.reviews}/>,
    sources: () => <SourceRegistry {...viewProps}/>,
  };
  const navGroup = (items) => items.map(([id,label,Icon]) => <button key={id} type="button"
    className={`nav-link ${view === id ? 'active' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>
    <Icon size={17} strokeWidth={1.7} /><span>{label}</span>{view === id && <span className="nav-indicator"/>}
  </button>);
  const close = () => setModal(null);
  return <div className="app-shell">
    <a href="#main" className="skip-link">Skip to content</a>
    {nav && <button className="nav-overlay" onClick={() => setNav(false)} aria-label="Close navigation" />}
    <aside className={`sidebar ${nav ? 'is-open' : ''}`}>
      <div className="sidebar-brand"><Brand /><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setNav(false)}><X size={19}/></button></div>
      <div className="workspace-switch"><span className="workspace-icon"><Activity size={17}/></span><span><strong>Research desk</strong><small>Public company study</small></span></div>
      <nav aria-label="Research views">
        <div className="nav-label">MONITOR</div>{navGroup(links.slice(0,6))}
        <div className="nav-label">RESEARCH</div>{navGroup(links.slice(6))}
      </nav>
      <div className="sidebar-foot">
        <a href="/about" className="nav-link about-link"><CircleDot size={16}/> <span>About CreditSignal</span><ArrowUpRight size={14}/></a>
        <button className="account-button" onClick={() => setModal({ type:'account' })}>
          <span className="account-avatar"><UserRound size={17}/></span>
          <span><strong>{session.email ? 'Research account' : 'Research access'}</strong><small>{session.email || 'Sign in for analyst tools'}</small></span>
          <ChevronDown size={15}/>
        </button>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="topbar-title">
          <button className="icon-button mobile-menu" onClick={() => setNav(!nav)} aria-label="Open navigation" aria-expanded={nav}><Menu size={21}/></button>
          <span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{links.find(([id]) => id === view)?.[1]}</strong>
        </div>
        <div className="topbar-actions">
          <span className="data-status"><i />{session.database === 'supabase' ? 'Supabase dataset' : 'Historical snapshot'}</span>
          <ThemeButton preference={preference} />
          <button className="button subtle export-button" onClick={() => setModal({ type:'export' })} disabled={!row}><Download size={16}/><span>Export</span></button>
        </div>
      </header>
      <main className="main" id="main">
        {row && <div className="scope-bar">
          <span className="scope-label"><span className="scope-dot" /> HISTORICAL RESEARCH</span>
          <div className="scope-controls">
            {view !== 'portfolio' && <label><select aria-label="Borrower" value={row.ticker} onChange={e => move({ ticker: e.target.value })}>
              {Object.entries(data.companies).map(([ticker,c]) => <option value={ticker} key={ticker}>{c.name}</option>)}
            </select></label>}
            <label><select aria-label="Quarter" value={row.quarter} onChange={e => selectQuarter(e.target.value)}>
              {[...current].reverse().map(q => <option value={q.quarter} key={q.quarter}>{displayQuarter(q.quarter)}</option>)}
            </select></label>
            <span className="cutoff-label" title="Selected borrower’s information cutoff">{view === 'portfolio' ? `${current[0].quarter.slice(0,4)}–${current.at(-1).quarter.slice(0,4)} study` : `As of ${dateLabel(row.cutoff)}`}</span>
          </div>
        </div>}
        {status && <div className="notice" role="status">{status}<button className="icon-button" aria-label="Dismiss status" onClick={() => setStatus('')}><X size={16}/></button></div>}
        {error ? <Empty title="Research dataset unavailable" detail={error}
          action={<button className="button subtle" onClick={() => refresh().catch(e => setError(e.message))}>Retry</button>}/> :
          row ? screens[view]() : <div className="empty" role="status">Loading research dataset…</div>}
        <footer className="workspace-footer"><span>CreditSignal.org</span><span>Public-company research · USD unless noted</span></footer>
      </main>
    </div>
    {modal?.type === 'account' && <AuthForm request={request} session={session} onDone={refresh} onClose={close}/>}
    {modal?.type === 'export' && row && <ExportForm row={row} company={company} history={history} onClose={close}/>}
    {modal?.type === 'supplement' && row && <SupplementForm row={row} request={request} onDone={refresh} onClose={close}/>}
    {modal?.type === 'evidence' && <EvidenceDrawer entry={modal.entry} row={modal.row} saved={data.reviews[modal.entry.id]}
      session={session} request={request} onDone={refresh} onClose={close}/>}
  </div>;
}
