import Dashboard from './workspace/dashboard';
import records from '../data/quarters.json';
import { companies, events, observedThrough } from '../data/registry.mjs';
import { buildSeries } from '../lib/engine.mjs';
import { hasDatabase, hasModel } from '../lib/store.js';

export const dynamic = 'force-dynamic';

export default function Home() {
  const initial = hasDatabase() || hasModel() ? null : {
    companies, events, observedThrough, reviews: {}, series: buildSeries(records),
    session: { database: 'snapshot', aiConfigured: false, researcher: false, email: null },
  };
  return <Dashboard initial={initial} />;
}
