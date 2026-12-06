const bynd2024q3 = 'https://investors.beyondmeat.com/news-releases/news-release-details/beyond-meatr-reports-third-quarter-2024-financial-results/';
const bynd2024q1 = 'https://beyondmeat.gcs-web.com/news-releases/news-release-details/beyond-meatr-reports-first-quarter-2024-financial-results/';
const bynd2024q4 = 'https://www.sec.gov/Archives/edgar/data/1655210/000165521025000020/ex991pressrelease-q4andful.htm';
const cvna2024q4 = 'https://www.sec.gov/Archives/edgar/data/1690820/000169082025000073/a9918-k123124.htm';
const cvnaCall = 'https://stockanalysis.com/stocks/cvna/transcripts/237526-q4-2024/';
const byndCall = 'https://stockanalysis.com/stocks/bynd/transcripts/249483-q4-2024/';

function evidence(row, id, kind, publicationDate, url, section, excerpt, speaker = null) {
  if (publicationDate > row.cutoff) throw new Error(`Future source in ${id}`);
  const record = { id, ticker: row.ticker, quarter: row.quarter, kind, publicationDate, url, section, excerpt, speaker, timestamp: null };
  row.evidence.push(record);
  return record;
}

function reviewed(row, source, text, topic, direction, basis = 'unknown') {
  row.reviewedClaims ??= [];
  row.reviewedClaims.push({ claim: text, topic, direction, basis, quote: source.excerpt, evidenceId: source.id, origin: 'Source-coded' });
}

export function annotate(rows) {
  const get = (ticker, quarter) => rows.find(r => r.ticker === ticker && r.quarter === quarter);
  const q3 = get('BYND', '2024-Q3');
  const q4 = get('BYND', '2024-Q4');
  const cvna = get('CVNA', '2024-Q4');
  const quote3 = evidence(q3, 'BYND-2024-Q3-release-reviewed', 'release', '2024-11-06', bynd2024q3,
    'Q3 release · CEO remarks', 'increasing net revenues on a year-over-year basis', 'Ethan Brown');
  reviewed(q3, quote3, 'Management reported year-over-year revenue growth in Q3.', 'revenue', 'improving', 'year-over-year');
  const quote4 = evidence(q4, 'BYND-2024-Q4-release-reviewed', 'release', '2025-02-26', bynd2024q4,
    'Q4 release · results highlights', 'second consecutive quarter of year-over-year net revenue growth');
  reviewed(q4, quote4, 'The Q4 release reports a second consecutive quarter of year-over-year revenue growth.', 'revenue', 'improving', 'year-over-year');
  const cvnaQuote = evidence(cvna, 'CVNA-2024-Q4-release-reviewed', 'release', '2025-02-19', cvna2024q4,
    'Q4 shareholder letter · highlights', 'Grow Retail Units and Revenue');
  // Keep the stated objective distinct from an assertion about the quarter's realized trend.
  reviewed(cvna, cvnaQuote, 'The letter frames unit and revenue growth as a business objective.', 'demand', 'unknown');

  evidence(cvna, 'CVNA-2024-Q4-prepared-reviewed', 'prepared', '2025-02-19', cvnaCall,
    'Prepared remarks · ADESA capacity', 'In 2024, we integrated six of the 56 ADESA sites.', 'Ernie Garcia · CEO');
  evidence(cvna, 'CVNA-2024-Q4-qa-question', 'qa', '2025-02-19', cvnaCall,
    'Q&A · Retail gross profit per unit', 'commercial marketplace ramp', 'Chris Bottiglieri · Analyst');
  evidence(cvna, 'CVNA-2024-Q4-qa-answer', 'qa', '2025-02-19', cvnaCall,
    'Q&A · Retail gross profit per unit', 'we have seen sort of a normal seasonal pattern in Retail GPU', 'Mark Jenkins · CFO');
  evidence(q4, 'BYND-2024-Q4-prepared-reviewed', 'prepared', '2025-02-26', byndCall,
    'Prepared remarks · Capital structure', 'evaluate alternatives to improve our liquidity and address our capital structure', 'Lubi Kutua · CFO');
  evidence(q4, 'BYND-2024-Q4-qa-question', 'qa', '2025-02-26', byndCall,
    'Q&A · Pricing and volumes', 'shed a little bit more light on the elasticities', 'Ben Theurer · Analyst');
  evidence(q4, 'BYND-2024-Q4-qa-answer', 'qa', '2025-02-26', byndCall,
    'Q&A · Pricing and volumes', 'volume is only down 4.5%', 'Ethan Brown · CEO');

  const addGuidance = (row, actual) => {
    const original = evidence(row, `BYND-${row.quarter}-forecast-original`, 'forecast', '2024-05-08', bynd2024q1,
      'Fiscal 2024 outlook · Q1 reiteration', 'Company affirmed a full-year net revenue range of $315–345 million.');
    const revised = evidence(row, `BYND-${row.quarter}-forecast-revised`, 'forecast', '2024-11-06', bynd2024q3,
      'Fiscal 2024 outlook · Q3 update', 'Company revised its full-year net revenue range to $320–330 million.');
    row.forecast = {
      label: 'Fiscal 2024 net revenue · management range midpoints',
      original: 330, originalRange: [315,345], revised: 325, revisedRange: [320,330], actual,
      evidenceIds: [original.id, revised.id, ...(actual === null ? [] : [row.evidence[0].id])],
    };
  };
  addGuidance(q3, null);
  addGuidance(q4, Math.round(rows.filter(r => r.ticker === 'BYND' && r.quarter.startsWith('2024')).reduce((sum,q) => sum + q.metrics.revenue, 0) * 1000) / 1000);
  return rows;
}
