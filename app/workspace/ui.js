'use client';

import { useEffect, useState } from 'react';
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, ExternalLink, FileText, Moon, Sun } from 'lucide-react';

export const money = (n, digits = 0) => Number.isFinite(n)
  ? `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: digits })}M` : '—';
export const number = (n, unit = '', digits = 1) => Number.isFinite(n)
  ? `${n.toLocaleString('en-US', { maximumFractionDigits: digits })}${unit}` : '—';
export const signed = (n, unit = '') => Number.isFinite(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + number(Math.abs(n), unit) : '—';
export const displayQuarter = (q) => q ? `${q.slice(5)} ${q.slice(0, 4)}` : '';
export const dateLabel = (date) => date ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}) : '—';

export function useTheme() {
  const [theme, setTheme] = useState('dark');
  useEffect(() => setTheme(document.documentElement.dataset.theme || 'dark'), []);
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('creditsignal-theme', next); } catch {}
  }
  return { theme, toggle };
}

export function ThemeButton({ preference }) {
  const { theme, toggle } = preference;
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  return <button className="icon-button theme-toggle" aria-label={label} title={label} onClick={toggle}>
    {theme === 'dark' ? <Sun size={19}/> : <Moon size={19}/>}
  </button>;
}

export function SiteThemeButton() {
  return <ThemeButton preference={useTheme()} />;
}

export function Brand({ link = '/' }) {
  return <a className="brand" href={link}>
    <span className="brand-mark"><Activity size={20} strokeWidth={1.8} /></span>
    <span>CreditSignal<span className="brand-domain">.org</span></span>
  </a>;
}

export function External({ url, children, className = 'text-link' }) {
  return <a className={className} href={url} target="_blank" rel="noreferrer">{children}<ExternalLink size={14} aria-hidden="true" /></a>;
}

export function Status({ status }) {
  return <span className={`status ${status.toLowerCase()}`}><i />{status}</span>;
}

export function Movement({ value }) {
  const Icon = value < 0 ? ArrowDownRight : value > 0 ? ArrowUpRight : ArrowRight;
  return <span className={`movement ${value < 0 ? 'good' : value > 0 ? 'bad' : ''}`}><Icon size={14} />{signed(value)} pts</span>;
}

export function Header({ title, label, subtitle, children }) {
  return <div className="view-header">
    <div>{label && <div className="eyebrow">{label}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {children}
  </div>;
}

export function Panel({ title, subtitle, children, actions, className = '' }) {
  return <section className={`panel ${className}`}>
    {(title || actions) && <header className="panel-head"><div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>{actions}</header>}
    {children}
  </section>;
}

export function Tiles({ items }) {
  return <div className="tiles">{items.map(([label, value, note]) => <div className="tile" key={label}>
    <span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}
  </div>)}</div>;
}

export function EvidenceLinks({ ids, onEvidence, label = 'Evidence' }) {
  if (!ids?.length) return null;
  return <div className="evidence-links">{ids.map((id, index) =>
    <button key={id} className="pill-button" onClick={() => onEvidence(id)} title={id}><FileText size={13} />{label}{ids.length > 1 ? ` ${index + 1}` : ''}</button>
  )}</div>;
}

export function Empty({ title, detail, action }) {
  return <div className="empty"><span className="empty-icon"><FileText size={21}/></span>
    <strong>{title}</strong>{detail && <p>{detail}</p>}{action}</div>;
}
