export const companies = {
  CVNA: {
    name: 'Carvana', sector: 'Automotive retail', exchange: 'NYSE', cik: '1690820',
    thesis: 'Restructuring and recovery', ir: 'https://investors.carvana.com/financial-reports/quarterly-results',
  },
  BYND: {
    name: 'Beyond Meat', sector: 'Consumer staples', exchange: 'NASDAQ', cik: '1655210',
    thesis: 'Liquidity and refinancing pressure', ir: 'https://investors.beyondmeat.com/financial-information/quarterly-results',
  },
};

export const alternateCompany = {
  name: 'Peloton', ticker: 'PTON', cik: '1639825', url: 'https://investor.onepeloton.com/',
};

export function companyFactsUrl(ticker) {
  return `https://data.sec.gov/api/xbrl/companyfacts/CIK${companies[ticker].cik.padStart(10, '0')}.json`;
}

export function filingIndexUrl(ticker, accession) {
  return `https://www.sec.gov/Archives/edgar/data/${companies[ticker].cik}/${accession.replaceAll('-', '')}/${accession}-index.htm`;
}

export const sources = [
  ['SEC EDGAR', 'SEC company filings, original financial statements and exhibits', 'https://www.sec.gov/edgar/search/'],
  ['Carvana Investor Relations', 'Quarterly reports, shareholder letters and webcasts', companies.CVNA.ir],
  ['Beyond Meat Investor Relations', 'Quarterly results and earnings materials', companies.BYND.ir],
  ['Quartr', 'Transcript and audio access depends on subscription and permissions', 'https://quartr.com/features/live-calls-and-transcripts'],
  ['New York Fed', 'Effective federal funds rate and publication methodology', 'https://www.newyorkfed.org/markets/reference-rates/effr'],
  ['Federal Reserve', 'Policy rates and meeting materials', 'https://www.federalreserve.gov/monetarypolicy.htm'],
  ['FRED', 'U.S. high-yield option-adjusted spread', 'https://fred.stlouisfed.org/series/BAMLH0A0HYM2'],
  ['FRED', 'Civilian unemployment rate', 'https://fred.stlouisfed.org/series/UNRATE'],
];

// Published date is the first source included in this curated registry.
export const events = [
  {
    ticker: 'CVNA', date: '2023-09-01', published: '2023-09-01', type: 'Credit event',
    title: 'Senior note exchange completed',
    detail: 'Tendered senior unsecured notes were exchanged for newly issued senior secured notes.',
    url: 'https://www.sec.gov/Archives/edgar/data/1690820/000169082023000273/cvna-20230830.htm',
  },
  {
    ticker: 'CVNA', date: '2025-02-19', published: '2025-02-19', type: 'Recovery',
    title: 'Full-year operating recovery reported',
    detail: 'The 2024 annual report shows positive operating income and $918 million in operating cash flow.',
    url: 'https://www.sec.gov/Archives/edgar/data/1690820/000169082025000074/cvna-20241231.htm',
  },
  {
    ticker: 'BYND', date: '2025-05-07', published: '2025-05-07', type: 'Financing',
    title: 'Secured term loan facility signed',
    detail: 'The company agreed to a $100 million senior secured delayed-draw facility with a minimum liquidity covenant.',
    url: 'https://www.sec.gov/Archives/edgar/data/1655210/000119312525115042/d917100d8k.htm',
  },
  {
    ticker: 'BYND', date: '2025-10-15', published: '2025-10-15', type: 'Credit event',
    title: 'Convertible note exchange settled',
    detail: 'Early tenders of the 2027 notes were exchanged for common shares and secured PIK-toggle notes.',
    url: 'https://www.sec.gov/Archives/edgar/data/1655210/000119312525240364/d60690d8k.htm',
  },
];

export const observedThrough = '2026-03-05';
