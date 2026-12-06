import '@fontsource-variable/karla';
import '@fontsource-variable/karla/wght-italic.css';
import './style.css';

export const metadata = {
  title: { default: 'CreditSignal.org — Credit Intelligence', template: '%s — CreditSignal.org' },
  description: 'Evidence-linked credit research on Carvana and Beyond Meat.',
  manifest: '/site.webmanifest',
  icons: { icon: '/favicon.svg' },
};

export default function Layout({ children }) {
  return <html lang="en" suppressHydrationWarning>
    <head><script src="/theme.js" /></head>
    <body>{children}</body>
  </html>;
}
