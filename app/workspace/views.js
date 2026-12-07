'use client';

import { useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, AudioLines, BookOpenText, CalendarDays,
  Car, ChartNoAxesCombined, Compass, FileText, FlaskConical, Gauge,
  Leaf, Plus, ScanLine, Search, ShieldCheck, Sparkles,
} from 'lucide-react';
import { backtest, calculations, experiments, managementKinds, metricNames, rating, scenarios, stress } from '../../lib/engine.mjs';
import { alternateCompany, companyFactsUrl, sources } from '../../data/registry.mjs';
import { Trend } from './charts';
import {
  dateLabel, displayQuarter, Empty, EvidenceLinks, External, Header, money, Movement,
  number, Panel, signed, Status, Tiles,
} from './ui';

const chosen = (rows, quarter) => rows.find(q => q.quarter === quarter) ?? rows.at(-1);
const chartMinMax = { min: 0, max: 100 };
const quarterLabels = (rows) => rows.map(q => q.quarter);
const compactCurrency = n => Math.abs(n) >= 1000 ? '$' + number(n / 1000, 'B', 1) : money(n);
const layerColors = ['gold', 'green', 'blue', 'red'];
const sourceKinds = { financial: 'Financial filing', ...managementKinds, macro: 'Macro', covenant: 'Covenant', forecast: 'Forecast' };
export const changeValue = (metric, n) => metric === 'grossMargin' ? signed(n, ' pp') :
  Number.isFinite(n) ? (n > 0 ? '+' : '') + money(n, 1) : '—';

function SectionTitle({ title, detail, children }) {
  return <div className="section-title"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{children}</div>;
}

function Legend({ items }) {
  return <div className="legend">{items.map(([color, label]) => <span key={label}><i className={color} />{label}</span>)}</div>;
}

export function Cover({ go }) {
  return <section className="cover">
    <div className="cover-content">
      <div className="eyebrow"><span className="eyebrow-line" /> PRIVATE CREDIT RESEARCH</div>
      <h1>Portfolio <em>intelligence.</em></h1>
      <p>Track credit risk from the numbers, management commentary, and the evidence behind each signal.</p>
      <button className="button primary" onClick={go}>Explore borrowers <ArrowUpRight size={16} /></button>
    </div>
    <div className="cover-caption"><span className="cover-pip" /> Claude Monet · The Seine at Giverny, 1897</div>
  </section>;
}

function CreditCard({ company, ticker, row, rows, theme, open }) {
  const Icon = ticker === 'CVNA' ? Car : Leaf;
  return <article className={`borrower-card borrower-${ticker.toLowerCase()}`}>
    <div className="borrower-top"><div className="borrower-avatar"><Icon size={22} strokeWidth={1.6} /></div>
      <div className="borrower-name"><h3>{company.name}</h3><p>{ticker} <span>·</span> {company.sector}</p></div>
      <button className="icon-button borrower-open" onClick={() => open(ticker)} aria-label={`Open ${company.name} borrower profile`}><ArrowUpRight size={19}/></button>
    </div>
    <div className="borrower-bottom">
      <div><span className="metric-label">Research risk</span><div className="borrower-score"><strong>{number(row.scores.combined, '', 0)}</strong><small>/ 100</small><Status status={row.status} /></div></div>
      <div className="borrower-trend">
        <Trend mini theme={theme} labels={quarterLabels(rows)} lines={[{ label: `${company.name} risk trend`, values: rows.map(q => q.scores.combined), color: ticker === 'CVNA' ? 'green' : 'gold', fill: true }]} />
        <Movement value={row.change} />
      </div>
    </div>
  </article>;
}

export function Portfolio({ data, quarter, theme, selectQuarter, open, go, onEvidence }) {
  const entries = Object.entries(data.series);
  const labels = quarterLabels(entries[0][1]);
  const cutoffIndex = labels.indexOf(quarter);
  const portfolioLines = entries.map(([ticker, rows], i) => ({
    label: data.companies[ticker].name, values: labels.map(q => rows.find(item => item.quarter === q)?.scores.combined ?? null),
    color: i === 0 ? 'green' : 'gold', fill: i === 0,
  }));
  return <>
    <Cover go={() => document.getElementById('borrowers')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
    <section id="borrowers" className="borrower-section">
      <SectionTitle title="Borrower watchlist" detail="Historical credit monitor">
        <span className="outline-badge"><span className="live-dot" /> {entries.length} borrowers</span>
      </SectionTitle>
      <div className="two-grid borrower-grid">{entries.map(([ticker, rows]) =>
        <CreditCard key={ticker} company={data.companies[ticker]} ticker={ticker} row={chosen(rows, quarter)}
          rows={rows.filter(q => q.quarter <= quarter).slice(-10)} theme={theme} open={open} />)}</div>
    </section>
    <div className="overview-grid">
      <Panel title="Risk trajectory" subtitle="Research score by borrower" actions={<Legend items={portfolioLines.map(l => [l.color, l.label])} />}>
        <Trend theme={theme} labels={labels} lines={portfolioLines} selected={cutoffIndex} onSelect={selectQuarter} {...chartMinMax} />
      </Panel>
      <Panel title="Signals to review" subtitle={displayQuarter(quarter)} actions={<span className="panel-icon"><Activity size={18} /></span>}>
        <div className="signal-list">
          {entries.flatMap(([ticker, rows]) => {
            const q = chosen(rows, quarter);
            return q.changes.filter(c => ['revenue','operatingIncome','freeCashFlow','cash'].includes(c.metric)).slice(0, 1).map(change =>
              <div className="signal-item" key={ticker}>
                <span className={`signal-icon ${change.value < 0 ? 'negative' : 'positive'}`}>{change.value < 0 ? <ArrowDownRight size={18} /> : <ArrowUpRight size={18} />}</span>
                <div><strong>{ticker} · {metricNames[change.metric]}</strong><small>{changeValue(change.metric, change.value)} from previous quarter</small></div>
                <button className="icon-button" aria-label={`Open ${ticker} signal evidence`} onClick={() => onEvidence(change.evidenceIds[0])}><ArrowUpRight size={17}/></button>
              </div>);
          })}
          <button className="text-button" onClick={() => go('changes')}>View quarter changes <ArrowRight size={16} /></button>
        </div>
      </Panel>
    </div>
  </>;
}

function QuarterTable({ row, history, selectQuarter }) {
  const keys = ['revenue', 'grossProfit', 'operatingIncome', 'cash', 'debt', 'interest', 'operatingCashFlow', 'capex', 'freeCashFlow'];
  return <div className="table-scroll"><table><thead><tr><th>Quarter</th>{keys.map(k => <th key={k}>{metricNames[k]}</th>)}<th>Filing</th></tr></thead>
    <tbody>{[...history].reverse().map(q => <tr key={q.quarter} className={row.quarter === q.quarter ? 'selected-row' : ''}>
      <td><button className="inline-button" onClick={() => selectQuarter(q.quarter)}>{displayQuarter(q.quarter)}</button></td>
      {keys.map(k => <td key={k}>{money(q.derived[k] ?? q.metrics[k], 1)}</td>)}<td><External url={q.url}>{q.form}</External></td>
    </tr>)}</tbody></table></div>;
}

export function Borrower({ row, company, history, theme, selectQuarter, onEvidence, go }) {
  const m = row.metrics;
  const d = row.derived;
  const chart = (title, lines) => <Panel title={title} actions={<Legend items={lines.map(l => [l.color, l.label])} />}>
    <Trend labels={quarterLabels(history)} lines={lines} theme={theme} onSelect={selectQuarter} format={compactCurrency} /></Panel>;
  const line = (label, metric, color) => ({ label, color, fill: color === 'gold', values: history.map(q => q.derived[metric] ?? q.metrics[metric]) });
  return <>
    <Header title={company.name} label={`${row.ticker} / ${company.exchange}`} subtitle={company.thesis}>
      <div className="header-actions"><Status status={row.status} /><button className="button subtle" onClick={() => go('changes')}>What changed <ArrowRight size={16}/></button></div>
    </Header>
    <Tiles items={[
      ['Research risk', number(row.scores.combined, '/100', 0), <Movement value={row.change} />],
      ['Revenue', money(m.revenue, 1), `${signed(d.revenueYoY, '%')} YoY`],
      ['Operating profit', money(m.operatingIncome, 1), `${number(d.coverage, '×')} interest coverage`],
      ['Free cash flow', money(d.freeCashFlow, 1), `${money(m.cash, 1)} cash on hand`],
    ]} />
    <Panel title="Why risk moved" subtitle={row.warningSince ? `Current Watch streak began ${dateLabel(row.warningSince)}` : 'Below the Watch threshold at this cutoff'}>
      {row.run?.output.reasons.length > 0 ? <div className="row-list">
        {row.run.output.reasons.map((item, i) => <div className="line-item" key={i}><p>{item.text}</p><EvidenceLinks ids={item.evidenceIds} onEvidence={onEvidence}/></div>)}
      </div> : row.changes.length ? <div className="row-list">
        {row.changes.filter(c => ['cash','operatingIncome','freeCashFlow','revenue','debt'].includes(c.metric)).slice(0,3).map(change =>
          <div className="line-item" key={change.metric}><strong>{metricNames[change.metric]} · {changeValue(change.metric,change.value)}</strong>
            <EvidenceLinks ids={change.evidenceIds} onEvidence={onEvidence}/></div>)}
      </div> : <p className="muted">No prior observation for quarter-over-quarter comparison.</p>}
    </Panel>
    <div className="two-grid">
      {chart('Revenue & operating profit', [line('Revenue','revenue','gold'), line('Operating profit','operatingIncome','green')])}
      {chart('Liquidity & reported debt', [line('Cash','cash','green'), line('Reported debt','debt','blue')])}
      {chart('Cash generation', [line('Operating cash flow','operatingCashFlow','green'), line('Free cash flow','freeCashFlow','gold')])}
      {chart('Debt service & investment', [line('Interest expense','interest','gold'), line('Capital expenditure','capex','blue')])}
    </div>
    <Panel title="Credit ratios" subtitle={`As of ${dateLabel(row.cutoff)}`}>
      <div className="definition-grid">{[
        ['leverage','×'], ['coverage','×'], ['currentRatio','×'], ['cashRunway',' qtrs'], ['grossMargin','%'], ['cashChange','M'],
      ].map(([key, unit]) => <div key={key}><span>{metricNames[key]}</span><strong>{number(d[key], unit)}</strong><small>{calculations[key]}</small></div>)}</div>
      <EvidenceLinks ids={row.financialEvidenceIds} onEvidence={onEvidence} label="Filing" />
    </Panel>
    <Panel title="Financial statements" subtitle="USD millions · original filings · up to selected quarter">
      <QuarterTable row={row} history={history} selectQuarter={selectQuarter} />
    </Panel>
  </>;
}

export function Changes({ row, onEvidence }) {
  const { run, newThemes, repeated } = row;
  return <>
    <Header label={`${row.ticker} / ${displayQuarter(row.quarter)}`} title="What changed?" subtitle="The movements behind this quarter’s research score." />
    <div className="two-grid">
      <Panel title="Financial movements" subtitle="Compared with the preceding available quarter" actions={<span className="panel-icon"><ChartNoAxesCombined size={18}/></span>}>
        {!row.changes.length && <Empty title="First observation" detail="This quarter has no earlier comparison in the dataset." />}
        <div className="row-list">{row.changes.map(change => <div key={change.metric} className="line-item">
          <div><strong>{metricNames[change.metric]}</strong><EvidenceLinks ids={change.evidenceIds} onEvidence={onEvidence} /></div>
          <strong className={change.value < 0 ? 'negative' : 'positive'}>{changeValue(change.metric, change.value)}</strong>
        </div>)}</div>
      </Panel>
      <Panel title="Management language" subtitle="Compared against the preceding four observations" actions={<span className="panel-icon"><AudioLines size={18}/></span>}>
        {[
          ['New themes', newThemes], ['Recurring themes', repeated],
        ].map(([label, list]) => <div className="topic-group" key={label}>
          <h3>{label}</h3>{list.length ? list.map(t => <div className="line-item" key={t.theme}>
            <strong>{t.theme}</strong><EvidenceLinks ids={t.evidenceIds} onEvidence={onEvidence}/></div>) : <p className="muted">No supported items in the available evidence.</p>}
        </div>)}
      </Panel>
    </div>
    <Panel title="AI assessment" subtitle={run ? `${run.model} · ${run.prompt_version} · confidence ${number(run.output.confidence, '%', 0)}` : 'Saved OpenRouter assessments appear here.'}>
      {run?.output.status === 'insufficient' && run.output.reasons.length > 0 &&
        <p className="muted">Evidence supports an observation. The overall AI risk assessment is unscored.</p>}
      {run?.output.reasons.length ? <div className="row-list">
        {[...run.output.reasons, ...run.output.changes].map((item, i) => <div className="line-item" key={i}><p>{item.text}</p><EvidenceLinks ids={item.evidenceIds} onEvidence={onEvidence}/></div>)}
      </div> : <Empty title={run ? 'Insufficient evidence for AI assessment' : 'No saved AI assessment'} detail="Run a frozen-quarter analysis from Management language." />}
    </Panel>
    {run?.output.questions.length > 0 && <Panel title="AI questions for management">
      <div className="row-list">{run.output.questions.map(q => <div className="line-item" key={q.text}><p>{q.text}</p><EvidenceLinks ids={q.evidenceIds} onEvidence={onEvidence}/></div>)}</div>
    </Panel>}
  </>;
}

export function Language({ row, history, theme, session, onEvidence, onAnalyze, onSupplement, pending }) {
  const [kind, setKind] = useState('mda');
  const [signal, setSignal] = useState('uncertainty');
  const state = row.language.find(layer => layer.kind === kind);
  const model = row.run?.output.layers.find(layer => layer.kind === kind && layer.status === 'scored');
  const sources = row.evidence.filter(e => e.kind === kind);
  const name = { tone: 'Tone', uncertainty: 'Uncertainty', specificity: 'Specificity', defensiveness: 'Q&A defensiveness', hedging: 'Hedging' };
  const modelValue = (q, k, s) => {
    const result = q.run?.output.layers.find(l => l.kind === k && l.status === 'scored');
    return result ? result[s] : q.language.find(l => l.kind === k)?.[s] ?? null;
  };
  const title = session.aiConfigured ? 'Run AI analysis' : 'OpenRouter setup required';
  return <>
    <Header label={`${row.ticker} / ${displayQuarter(row.quarter)}`} title="Management language" subtitle="Compare written disclosures, prepared remarks, and analyst Q&A separately.">
      <button className={`button primary analysis-trigger${pending ? ' is-analyzing' : ''}`} aria-busy={Boolean(pending)} onClick={onAnalyze} disabled={Boolean(pending) || !session.aiConfigured || (!session.researcher && !session.localAnalysis)}>
        <Sparkles size={16}/>{pending ? 'Analyzing…' : title}
      </button>
    </Header>
    {pending && <div className="analysis-progress" role="status">
      <div className="analysis-progress-inner">
        <span className="panel-icon"><Sparkles size={18} aria-hidden="true"/></span>
        <div><strong>Analyzing source evidence</strong><p>{pending.ticker} · {displayQuarter(pending.quarter)}</p></div>
      </div>
    </div>}
    {row.run && <Panel title="AI analysis result" subtitle={session.localAnalysis ? 'Available in this tab until you reload.' : row.run.model}>
      {row.run.output.status === 'insufficient' && <p className="muted">The available evidence did not support an overall AI risk score.</p>}
      <div className="row-list">{row.run.output.reasons.map((item, i) => <div className="line-item" key={i}>
        <p>{item.text}</p><EvidenceLinks ids={item.evidenceIds} onEvidence={onEvidence}/>
      </div>)}</div>
    </Panel>}
    <div className="segments" aria-label="Communication layer">
      {Object.entries(managementKinds).map(([id, label]) => <button key={id} aria-pressed={id === kind} onClick={() => setKind(id)}>{label}</button>)}
    </div>
    <Tiles items={[
      ['Tone', number(model ? model.tone : state.tone, '/3'), model ? 'OpenRouter coding' : sources.length ? 'Keyword baseline' : 'No passages'],
      ['Uncertainty', number(model ? model.uncertainty : state.uncertainty, '/3'), 'Hedging and risk language'],
      ['Specificity', number(model ? model.specificity : state.specificity, '/3'), 'Dates, figures and detail'],
      ['Q&A defensiveness', number(model?.defensiveness, '/3'), 'Scored only for analyst Q&A'],
    ]} />
    <div className="two-grid">
      <Panel title="Language over time" actions={<label className="compact-label">Signal <select value={signal} onChange={e => setSignal(e.target.value)}>
        {Object.entries(name).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>}>
        <Legend items={Object.values(managementKinds).map((s,i) => [layerColors[i], s])} />
        <Trend theme={theme} labels={quarterLabels(history)} min={0} max={3} lines={Object.entries(managementKinds).map(([k,label], i) =>
          ({ label, color: layerColors[i], values: history.map(q => modelValue(q,k,signal)) }))} />
      </Panel>
      <Panel title={managementKinds[kind]} subtitle={`${sources.length} dated passages`}
        actions={session.researcher && <button className="button subtle" onClick={onSupplement}><Plus size={16}/> Add passage</button>}>
        {!sources.length && <Empty title="Evidence needed" detail="Use an authorized transcript excerpt or an archived company webcast segment with its date and speaker." />}
        <div className="quote-list">{sources.map(p => <button key={p.id} className="quote-button" onClick={() => onEvidence(p.id)}>
          <FileText size={17}/><span><strong>“{p.excerpt}”</strong><small>{p.speaker || p.section} · {dateLabel(p.publicationDate)}</small></span><ArrowUpRight size={16}/>
        </button>)}</div>
      </Panel>
    </div>
    <Panel title="Risk themes by quarter" subtitle={`${managementKinds[kind]} · click an observed theme to inspect evidence`}>
      <ThemeGrid history={history} kind={kind} onEvidence={onEvidence} />
    </Panel>
    {model && <Panel title="Structured language findings" subtitle={`Guidance ${model.guidance} · Hedging ${number(model.hedging, '/3')}`}>
      <div className="row-list">{[
        ...model.claims.map(c => ({ text: c.claim, evidenceIds: [c.evidenceId] })),
        ...model.themes.map(t => ({ text: `${t.theme} · severity ${t.severity}/3`, evidenceIds: t.evidenceIds })),
        ...model.repeated.map(t => ({ text: `Recurring · ${t.theme}`, evidenceIds: t.evidenceIds })),
        ...model.deferred.map(t => ({ text: `Deferred · ${t.description}`, evidenceIds: t.evidenceIds })),
        ...model.qaPressure.map(t => ({ text: `${t.topic} · directness ${t.directness}/3`, evidenceIds: t.evidenceIds })),
      ].map((item, i) => <div className="line-item" key={i}><p>{item.text}</p><EvidenceLinks ids={item.evidenceIds} onEvidence={onEvidence}/></div>)}</div>
    </Panel>}
  </>;
}

function ThemeGrid({ history, kind, onEvidence }) {
  const quarters = history.slice(-8);
  const themes = (q) => q.run?.output.layers.find(l => l.kind === kind && l.status === 'scored')?.themes ||
    q.language.find(l => l.kind === kind).themes;
  const keys = [...new Set(quarters.flatMap(q => themes(q).map(t => t.theme)))].slice(0, 10);
  if (!keys.length) return <Empty title="No coded themes in this layer" />;
  return <div className="table-scroll"><table className="heatmap"><thead><tr><th>Theme</th>
    {quarters.map(q => <th key={q.quarter}>{displayQuarter(q.quarter)}</th>)}</tr></thead>
    <tbody>{keys.map(key => <tr key={key}><td>{key}</td>{quarters.map(q => {
      const theme = themes(q).find(t => t.theme === key);
      return <td key={q.quarter}>{theme ? <button className="heat-cell" aria-label={`Inspect ${key}, ${displayQuarter(q.quarter)}`} onClick={() => onEvidence(theme.evidenceIds[0])}>●</button> : '·'}</td>;
    })}</tr>)}</tbody></table></div>;
}

export function Divergence({ row, history, onEvidence, theme, go }) {
  return <>
    <Header label={`${row.ticker} / ${displayQuarter(row.quarter)}`} title="Management vs. numbers" subtitle="Trace each management claim to its measured financial trend." />
    <Panel title="Divergence trajectory" subtitle="Highest supported mismatch each quarter · 0 aligned · 3 repeated contradiction">
      <Trend theme={theme} labels={quarterLabels(history)} min={0} max={3} lines={[{ label: 'Divergence', fill: true,
        values: history.map(q => {
          const values = q.divergence.map(c => c.score).filter(Number.isFinite);
          return values.length ? Math.max(...values) : null;
        }) }]} />
    </Panel>
    {row.divergence.length ? row.divergence.map((item, i) => <Panel key={i} title={item.topic}>
      <div className="divergence-grid">
        <div><span>Management claim · {item.origin}</span><p>{item.claim}</p><blockquote>“{item.quote}”</blockquote></div>
        <div><span>Observed metric</span><p>{metricNames[item.metric] || 'Unmapped'}</p><strong>{number(item.measured, ['revenueYoY','revenueQoQ'].includes(item.metric) ? '%' : item.metric === 'marginChange' ? ' pp' : 'M')}</strong></div>
        <div><span>Divergence</span><p>{['Aligned', 'Mixed', 'Divergent', 'Persistent divergence'][item.score] || 'Insufficient'}</p>
          <strong>{number(item.score, '/3')}</strong>{item.persistence > 1 && <small>{item.persistence} consecutive observations</small>}</div>
      </div>
      <EvidenceLinks ids={item.evidenceIds || [item.evidenceId]} onEvidence={onEvidence} />
    </Panel>) : <Panel><Empty title="No mapped claims for this quarter" detail="Add management evidence or run OpenRouter to compare documented claims with contemporaneous results."
      action={<button className="button subtle" onClick={() => go('language')}>Management language <ArrowRight size={16}/></button>} /></Panel>}
  </>;
}

export function Credit({ row, history, onEvidence, theme }) {
  const maturityFields = ['debtYear1','debtYear2','debtYear3','debtYear4','debtYear5','debtAfter5'];
  const forecast = row.forecast;
  return <>
    <Header label={`${row.ticker} / ${displayQuarter(row.quarter)}`} title="Credit & covenants" subtitle={`Financial disclosures available by ${dateLabel(row.cutoff)}.`} />
    <Tiles items={[
      ['Reported debt', money(row.metrics.debt, 1), 'Source filing basis'],
      ['Net debt', money(row.derived.netDebt, 1), 'Debt less unrestricted cash'],
      ['Covenant headroom', money(row.derived.headroom, 1), row.covenant?.label || 'No comparable threshold and actual in packet'],
      ['Cash runway', number(row.derived.cashRunway, ' qtrs'), 'Cash divided by quarterly free cash outflow'],
    ]} />
    <div className="two-grid">
      <Panel title="Credit events" subtitle="Known at the selected cutoff"><EventList events={row.eligibleEvents} /></Panel>
      <Panel title="Public debt maturities" subtitle="As tagged by the filer · annual buckets from fiscal period end">
        {maturityFields.some(k => Number.isFinite(row.metrics[k])) ?
          <div className="row-list">{maturityFields.map((k,i) => <div className="line-item" key={k}>
            <strong>{i < 5 ? `Year ${i + 1}` : 'After five years'}</strong><span>{money(row.metrics[k], 1)}</span></div>)}</div> :
          <Empty title="No tagged maturity schedule" detail="Open the debt note in the original filing for available terms." />}
        <EvidenceLinks ids={row.financialEvidenceIds} onEvidence={onEvidence} label="Debt note source" />
      </Panel>
    </div>
    <div className="two-grid">
      <Panel title="Covenant headroom trend" subtitle="Reported covenant terms, comparable actuals only">
        {history.some(q => Number.isFinite(q.derived.headroom)) ? <Trend theme={theme} labels={quarterLabels(history)}
          lines={[{ label: 'Headroom', values: history.map(q => q.derived.headroom) }]} /> : <Empty title="Headroom unavailable" detail="The historical packet needs a disclosed threshold and an actual on the same covenant basis." />}
        {row.covenant && <p>{row.covenant.label} · Threshold {money(row.covenant.threshold, 1)} · Actual {money(row.covenant.actual, 1)}</p>}
      </Panel>
      <Panel title="Forecast reliability" subtitle={forecast?.label || 'Guidance, revisions and actual performance'}>
        {forecast ? <>
          <div className="definition-grid"><div><span>Original guidance midpoint</span><strong>{money(forecast.original, 1)}</strong></div>
            <div><span>Revised midpoint</span><strong>{money(forecast.revised, 1)}</strong></div>
            <div><span>Actual</span><strong>{money(forecast.actual, 1)}</strong>
              {row.forecastMiss !== null && <small>{row.forecastMiss ? 'Below guidance range' : 'Met guidance floor'}</small>}</div>
            <div><span>Variance to original</span><strong>{changeValue('revenue', row.derived.forecastVariance)}</strong></div></div>
          <EvidenceLinks ids={forecast.evidenceIds} onEvidence={onEvidence} />
        </> : <Empty title="Comparable forecast unavailable" detail="Guidance and actuals require a matching period, measure and source." />}
      </Panel>
    </div>
  </>;
}

function EventList({ events }) {
  if (!events.length) return <Empty title="No listed credit events for this window" />;
  return <div className="timeline">{events.map(event => <article key={event.url}><span className="timeline-dot" /><div>
    <small>{dateLabel(event.published)} · {event.type}</small><h3>{event.title}</h3><p>{event.detail}</p><External url={event.url}>Source filing</External>
  </div></article>)}</div>;
}

const shockFields = [
  ['revenue','Revenue decline',50,1,'%'], ['margin','Margin compression',20,0.5,' pp'],
  ['rates','Interest-rate increase',1000,25,' bps'], ['spread','Refinancing spread',1000,25,' bps'],
  ['cashFlow','Additional cash-flow deterioration',75,1,'%'],
];
const scenarioFields = [
  ['revenue','Revenue',money], ['operatingIncome','Operating profit',money], ['interest','Interest expense',money],
  ['freeCashFlow','Free cash flow',money], ['liquidity','Ending cash (proxy)',money],
  ['coverage','Interest coverage',n => number(n,'×')], ['headroom','Covenant headroom',money], ['risk','Quant risk',n => number(n,'/100',0)],
];

export function Stress({ row, request, onEvidence, session }) {
  const [params, setParams] = useState(scenarios.Moderate);
  const [active, setActive] = useState('Moderate');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [explanation, setExplanation] = useState(null);
  const current = stress(row, params);
  async function verify() {
    setBusy(true);
    setNotice('');
    try {
      const server = await request('stress', { ticker: row.ticker, quarter: row.quarter, params });
      setNotice(JSON.stringify(server) === JSON.stringify(current) ? 'Scenario confirmed by the calculation API.' : 'The server and preview produced different results.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function explain() {
    setBusy(true); setNotice('');
    try {
      const result = await request('stress-explanation', { ticker: row.ticker, quarter: row.quarter, params });
      setExplanation({ params, output: result.output });
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  return <>
    <Header label={`${row.ticker} / ${displayQuarter(row.quarter)}`} title="Stress lab" subtitle="Apply operating and financing shocks to the selected company-quarter." />
    <div className="two-grid">
      <Panel title="Scenario inputs" actions={<span className="panel-icon"><FlaskConical size={18}/></span>}>
        <div className="segments">{Object.entries(scenarios).map(([label, value]) => <button key={label}
          aria-pressed={active === label} onClick={() => { setActive(label); setParams(value); setNotice(''); }}>{label}</button>)}</div>
        <div className="sliders">{shockFields.map(([key,label,max,step,unit]) => <label key={key}>
          <span>{label}<strong>{params[key]}{unit}</strong></span>
          <input type="range" min="0" max={max} step={step} value={params[key]} onChange={e => {
            setActive('Custom'); setParams({ ...params, [key]: Number(e.target.value) }); setNotice('');
          }} /></label>)}</div>
        <div className="field-row">
          <button className="button subtle" onClick={verify} disabled={busy}>{busy ? 'Working…' : 'Verify scenario'}</button>
          {session.aiConfigured && (session.researcher || session.localAnalysis) && <button className="button subtle" onClick={explain} disabled={busy}><Sparkles size={16}/> Explain scenario</button>}
        </div>
        {notice && <p role="status">{notice}</p>}
      </Panel>
      <Panel title={`${active} scenario`} subtitle="Deterministic calculation" actions={<Status status={current.status}/>}>
        <div className="row-list">{scenarioFields.map(([key,label,fmt]) => <div className="line-item" key={key}><span>{label}</span><strong>{fmt(current[key], 1)}</strong></div>)}</div>
        <p className="muted">Rate and spread shocks apply to reported debt for one quarter. The cash proxy adds stressed free cash flow to starting cash.</p>
        <EvidenceLinks ids={row.financialEvidenceIds} onEvidence={onEvidence} label="Base inputs"/>
      </Panel>
    </div>
    {explanation?.params === params && <Panel title="AI scenario interpretation">
      <div className="row-list">{[explanation.output.summary, ...explanation.output.factors].map((item, i) =>
        <div className="line-item" key={i}><p>{item.text}</p><EvidenceLinks ids={item.evidenceIds} onEvidence={onEvidence}/></div>)}</div>
    </Panel>}
    <Panel title="Scenario comparison">
      <div className="table-scroll"><table><thead><tr><th>Output</th>{Object.keys(scenarios).map(name => <th key={name}>{name}</th>)}</tr></thead>
        <tbody>{scenarioFields.map(([k,name,fmt]) => <tr key={k}><td>{name}</td>{Object.values(scenarios).map((p,i) => <td key={i}>{fmt(stress(row,p)[k],1)}</td>)}</tr>)}</tbody>
      </table></div>
    </Panel>
  </>;
}

export function Evaluation({ data, goBorrower }) {
  const [variant, setVariant] = useState('quant');
  const [horizon, setHorizon] = useState(4);
  const [ticker, setTicker] = useState('all');
  const rows = ticker === 'all' ? Object.values(data.series).flat() : data.series[ticker];
  const result = backtest(rows, variant, horizon);
  const methods = [...experiments, ['human','Human benchmark'], ['assisted','Human + AI']];
  return <>
    <Header label="Historical evaluation" title="Research backtest" subtitle="Compare frozen-quarter warnings with documented later events." />
    <Panel title="Evaluation filters">
      <div className="field-row">
        <label>Borrower<select value={ticker} onChange={e => setTicker(e.target.value)}><option value="all">All borrowers</option>{Object.entries(data.companies).map(([t,c]) => <option key={t} value={t}>{c.name}</option>)}</select></label>
        <label>Method<select value={variant} onChange={e => setVariant(e.target.value)}>{methods.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Outcome window<select value={horizon} onChange={e => setHorizon(Number(e.target.value))}><option value={2}>Two quarters</option><option value={4}>Four quarters</option></select></label>
      </div>
    </Panel>
    {['human','assisted'].includes(variant) && <Panel><Empty title="Human reviewer study deferred" detail="Independent and AI-assisted reviews will follow the two-borrower proof of concept." /></Panel>}
    <Tiles items={[
      ['Precision', number(result.precision, '%'), `${result.TP} true positives`], ['Recall', number(result.recall, '%'), `${result.FN} missed events`],
      ['False alarms', result.FP, `${result.TN} true negatives`], ['Mean first-warning lead', number(result.meanLeadDays, ' days',0), 'Per correctly flagged event'],
    ]} />
    <Panel title="Prediction ledger" subtitle={`Watch threshold ≥45 · monitored outcomes through ${dateLabel(data.observedThrough)}`}>
      <div className="table-scroll"><table><thead><tr><th>Observation</th><th>Cutoff</th><th>Score</th><th>Judgment</th><th>Later outcome</th><th>Result</th><th>Lead days</th></tr></thead>
        <tbody>{[...result.cases].reverse().map(c => <tr key={`${c.ticker}-${c.quarter}`}>
          <td><button className="inline-button" onClick={() => goBorrower(c.ticker,c.quarter)}>{c.ticker} · {displayQuarter(c.quarter)}</button></td>
          <td>{dateLabel(c.cutoff)}</td><td>{number(c.score,'',0)}</td><td><Status status={rating(c.score)}/></td>
          <td>{c.event || c.recovery ? <External url={(c.event || c.recovery).url}>{(c.event || c.recovery).title}</External> : c.complete ? 'No tracked event' : 'Window incomplete'}</td>
          <td>{c.result || '—'}</td><td>{number(c.leadDays,'',0)}</td>
        </tr>)}</tbody></table></div>
    </Panel>
    {variant === 'ai' && <Panel title="Confidence calibration" subtitle="Observed classification accuracy by model confidence band">
      <Tiles items={result.calibration.map(bin => [`${bin.lower}–${bin.upper}%`, number(bin.accuracy,'%'), `${bin.n} evaluated cases`])} />
    </Panel>}
    <Panel title="Outcome chronology" subtitle="Documented deterioration, credit events, and recovery case studies">
      <EventList events={data.events.filter(e => ticker === 'all' || e.ticker === ticker)} />
    </Panel>
  </>;
}

export function Evidence({ row, history, onEvidence, onSupplement, session, reviews }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [scope, setScope] = useState('quarter');
  const all = scope === 'quarter' ? row.evidence : [...history].reverse().flatMap(q => q.evidence);
  const results = all.filter(e => (!kind || e.kind === kind) && [e.excerpt,e.section,e.speaker,e.url,e.quarter,reviews[e.id]?.category]
    .filter(Boolean).some(value => value.toLowerCase().includes(query.toLowerCase().trim())));
  return <>
    <Header label={`${row.ticker} / ${displayQuarter(row.quarter)}`} title="Evidence library" subtitle="Original source passages, financial provenance, and analyst reviews.">
      {session.researcher && <button className="button primary" onClick={onSupplement}><Plus size={17}/> Add passage</button>}
    </Header>
    <Panel title="Search frozen evidence" subtitle={`Published by ${dateLabel(row.cutoff)}`}>
      <div className="field-row">
        <label className="grow">Search <span className="search-field"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Excerpt, speaker or source" /></span></label>
        <label>Type<select value={kind} onChange={e => setKind(e.target.value)}><option value="">All source types</option>
          {Object.entries(sourceKinds).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Period<select value={scope} onChange={e => setScope(e.target.value)}><option value="quarter">Selected quarter</option><option value="history">Through selected cutoff</option></select></label>
      </div>
      <p className="result-count" aria-live="polite">{results.length} passages</p>
      <div className="quote-list">{results.map(p => <button key={p.id} className="quote-button" onClick={() => onEvidence(p.id)}>
        <FileText size={17}/><span><strong>{p.excerpt}</strong><small>{sourceKinds[p.kind]} · {dateLabel(p.publicationDate)}{p.speaker ? ` · ${p.speaker}` : ''}{reviews[p.id] ? ` · ${reviews[p.id].category}` : ''}</small></span><ArrowUpRight size={16}/>
      </button>)}</div>
      {!results.length && <Empty title="No matching evidence" detail="Change the search term, source type, or period." />}
    </Panel>
  </>;
}

export function SourceRegistry({ row }) {
  const quarterSources = [...new Map(row.evidence.filter(p => ['financial','mda','release','prepared','qa'].includes(p.kind))
    .map(p => [p.kind + p.url, p])).values()];
  return <>
    <Header label="Research methods" title="Sources & methodology" subtitle="Trace the study from public disclosure to credit research." />
    <Panel title={`${row.ticker} · ${displayQuarter(row.quarter)} source links`} subtitle="The data feed and documents used for this quarter.">
      <div className="row-list">
        <div className="line-item"><div><strong>SEC Company Facts</strong><p>Machine-readable financial figures used by the importer.</p></div>
          <External url={companyFactsUrl(row.ticker)}>Open raw data</External></div>
        {quarterSources.map(p => <div className="line-item" key={p.kind + p.url}>
          <div><strong>{sourceKinds[p.kind]}</strong><p>{p.section} · {dateLabel(p.publicationDate)}</p></div>
          <External url={p.url}>Open source</External>
        </div>)}
      </div>
    </Panel>
    <div className="two-grid">
      <Panel title="Source registry" actions={<span className="panel-icon"><BookOpenText size={18}/></span>}>
        <div className="row-list">{sources.map(([name,detail,url]) => <div className="line-item" key={url}><div><strong>{name}</strong><p>{detail}</p></div><External url={url}>Open</External></div>)}</div>
      </Panel>
      <Panel title="Historical protocol" actions={<span className="panel-icon"><ShieldCheck size={18}/></span>}>
        <div className="method-list">
          <div><CalendarDays size={20}/><span><strong>Freeze the evidence</strong><p>{row.ticker} {displayQuarter(row.quarter)} is frozen at {dateLabel(row.cutoff)}. Outcomes are evaluated separately.</p></span></div>
          <div><Gauge size={20}/><span><strong>Calculate in code</strong><p>Original accession-level SEC facts feed the normalized metrics and ratios. Financial results retain their source tags and values.</p></span></div>
          <div><ScanLine size={20}/><span><strong>Audit the interpretation</strong><p>Language findings keep their evidence IDs. Analyst reviews can tag extraction, calculation, reasoning or judgment errors.</p></span></div>
          <div><Compass size={20}/><span><strong>Expand the study</strong><p>Peloton, independent human review, and the anonymized private-credit pilot follow the two-borrower release.</p><External url={alternateCompany.url}>Peloton investor relations</External></span></div>
        </div>
      </Panel>
    </div>
    <Panel title="Private-credit mapping">
      <div className="table-scroll"><table><thead><tr><th>Public evidence</th><th>Private-credit equivalent</th></tr></thead><tbody>
        {[
          ['10-Q and 10-K statements','Borrower reporting package'], ['MD&A and shareholder letter','Lender update / variance commentary'],
          ['Prepared call and analyst Q&A','Management update and direct lender questions'], ['Public guidance','Original budget and revised forecast'],
          ['Debt and covenant disclosures','Compliance certificate, covenant calculations, and debt schedule'], ['Public credit event','Watchlist, waiver, amendment, PIK, non-accrual or restructuring'],
        ].map(([a,b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}
      </tbody></table></div>
    </Panel>
  </>;
}
