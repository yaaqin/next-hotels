import Script from 'next/script'
import { GA4_ID } from '@/src/libs/ga4'

// gtag.js GA4. Dipasang di layout publik saja, jadi halaman admin
// (/dashboard, /config-panel, /login, dst.) tidak ikut terhitung.
export default function GoogleAnalytics() {
  if (!GA4_ID) return null

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        window.gtag = gtag;
        gtag('js', new Date());
        gtag('config', '${GA4_ID}');
      `}</Script>
    </>
  )
}
