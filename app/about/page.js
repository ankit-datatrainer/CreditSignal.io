import { ArrowUpRight, AudioLines, ChartNoAxesCombined, GitCompareArrows } from 'lucide-react';
import { Brand, SiteThemeButton } from '../workspace/ui';

export const metadata = { title: 'About CreditSignal' };

export default function About() {
  return <main className="brand-site">
    <header className="brand-site-header"><Brand link="/about"/><div className="topbar-actions"><SiteThemeButton/><a href="/" className="button subtle">Open workspace <ArrowUpRight size={16}/></a></div></header>
    <section className="brand-hero">
      <div>
        <div className="eyebrow"><span className="eyebrow-line"/> CREDIT RESEARCH</div>
        <h1>Follow the <em>credit signal.</em></h1>
        <p>Study how financial performance and management communication change before a credit event.</p>
        <a className="button primary" href="/">Open the dashboard <ArrowUpRight size={17}/></a>
      </div>
    </section>
    <section className="brand-methods">
      <h2>Three ways to read a borrower.</h2>
      <div className="three-grid">{[
        [ChartNoAxesCombined, 'Financial performance', 'Follow cash generation, coverage, and reported debt across original filings.'],
        [AudioLines, 'Management language', 'Compare formal disclosures, prepared statements, and evidence from analyst questions.'],
        [GitCompareArrows, 'Words vs. numbers', 'Map management claims to financial measures and inspect the source passages.'],
      ].map(([Icon,title,description]) => <article className="panel" key={title}><Icon size={24}/><h3>{title}</h3><p>{description}</p></article>)}</div>
    </section>
    <footer className="workspace-footer"><span>CreditSignal.org</span><span>Carvana and Beyond Meat</span></footer>
  </main>;
}
