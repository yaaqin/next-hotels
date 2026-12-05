// Meta Pixel (browser): PageView / ViewContent / InitiateCheckout / Purchase,
// plus pengumpulan data atribusi (fbp, fbc, fbclid, utm_*) untuk dikirim saat booking.

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fbq?: (...args: any[]) => void
  }
}

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID

export type PixelEvent = 'PageView' | 'ViewContent' | 'InitiateCheckout' | 'Purchase'

const READY_POLL_MS = 250
const READY_TIMEOUT_MS = 10_000

// Base code Pixel (next/script afterInteractive) bisa jalan SETELAH effect komponen
// halaman, mis. saat halaman kamar / reservasi dibuka langsung. Tunggu sampai fbq ada
// (fbq sudah init saat itu, karena base code membuat fbq dan memanggil init bersamaan).
// Menyerah setelah 10 detik: Pixel tidak dipasang (env kosong) atau diblokir adblock.
function whenPixelReady(run: () => void) {
  if (typeof window === 'undefined' || !META_PIXEL_ID) return
  if (typeof window.fbq === 'function') return run()
  const startedAt = Date.now()
  const timer = setInterval(() => {
    if (typeof window.fbq === 'function') {
      clearInterval(timer)
      run()
    } else if (Date.now() - startedAt > READY_TIMEOUT_MS) {
      clearInterval(timer)
    }
  }, READY_POLL_MS)
}

export function trackPixel(event: PixelEvent, params?: Record<string, unknown>, eventId?: string) {
  whenPixelReady(() => {
    if (eventId) window.fbq!('track', event, params ?? {}, { eventID: eventId })
    else window.fbq!('track', event, params ?? {})
  })
}

// ─── Atribusi ────────────────────────────────────────────────────────────────

// Parameter landing yang disimpan (first-touch dari iklan / kampanye)
const ATTRIBUTION_KEYS = ['fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const
const ATTRIBUTION_COOKIE = 'mbs_attr'
const FBC_COOKIE = '_fbc'
// Masa berlaku klik Meta: 90 hari
const MAX_AGE = 60 * 60 * 24 * 90

type LandingParams = Partial<Record<(typeof ATTRIBUTION_KEYS)[number], string>> & { landing_url?: string }

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null
}

function writeCookie(name: string, value: string) {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${secure}`
}

// Dipanggil di setiap halaman. Kalau URL membawa fbclid / utm_*, simpan ke cookie
// (menimpa yang lama: klik iklan terbaru yang dihitung). fbc dibuat sendiri kalau
// Pixel belum sempat menulis _fbc (mis. Pixel diblokir).
export function captureLandingAttribution() {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  const found: LandingParams = {}
  for (const key of ATTRIBUTION_KEYS) {
    const value = params.get(key)
    if (value) found[key] = value.slice(0, 500)
  }
  if (Object.keys(found).length === 0) return

  found.landing_url = `${location.origin}${location.pathname}${location.search}`.slice(0, 1000)
  writeCookie(ATTRIBUTION_COOKIE, JSON.stringify(found))

  if (found.fbclid && !readCookie(FBC_COOKIE)) {
    writeCookie(FBC_COOKIE, `fb.1.${Date.now()}.${found.fbclid}`)
  }
}

export type MetaAttribution = {
  fbp: string | null
  fbc: string | null
  eventSourceUrl: string
  fbclid?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmTerm?: string
  utmContent?: string
  landingUrl?: string
}

// Data yang dikirim bersama booking (Confirm & Pay). IP & user agent tidak dikirim
// dari sini: BE membacanya dari request (x-forwarded-for / user-agent) supaya akurat.
export function getMetaAttribution(): MetaAttribution {
  let landing: LandingParams = {}
  try {
    landing = JSON.parse(readCookie(ATTRIBUTION_COOKIE) ?? '{}')
  } catch {
    landing = {}
  }

  let fbc = readCookie(FBC_COOKIE)
  if (!fbc && landing.fbclid) fbc = `fb.1.${Date.now()}.${landing.fbclid}`

  return {
    fbp: readCookie('_fbp'),
    fbc,
    eventSourceUrl: `${location.origin}${location.pathname}`,
    fbclid: landing.fbclid,
    utmSource: landing.utm_source,
    utmMedium: landing.utm_medium,
    utmCampaign: landing.utm_campaign,
    utmTerm: landing.utm_term,
    utmContent: landing.utm_content,
    landingUrl: landing.landing_url,
  }
}

// ─── Purchase (browser) ──────────────────────────────────────────────────────

const PURCHASE_SENT_KEY = 'mbs_meta_purchase_sent'
// Booking yang dibayar lebih lama dari ini tidak dihitung lagi (mis. dibuka dari riwayat)
const PURCHASE_WINDOW_MS = 24 * 60 * 60 * 1000

type PurchaseInput = {
  bookingCode: string
  value: number // IDR
  paidAt?: string | null
  createdAt?: string | null
  contentName?: string
  contentIds?: string[]
  numItems?: number
}

function readSent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(PURCHASE_SENT_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// Sekali per booking per browser. eventID = bookingCode, jadi Meta juga membuang
// duplikat dari browser lain / tab lain (dan nanti dari CAPI kalau ditambah di BE).
export function trackPurchaseOnce(input: PurchaseInput) {
  whenPixelReady(() => sendPurchaseOnce(input))
}

function sendPurchaseOnce(input: PurchaseInput) {
  if (!input.bookingCode || !(input.value > 0)) return

  const paidTime = Date.parse(input.paidAt ?? input.createdAt ?? '')
  if (!Number.isNaN(paidTime) && Date.now() - paidTime > PURCHASE_WINDOW_MS) return

  const sent = readSent()
  if (sent.includes(input.bookingCode)) return

  trackPixel(
    'Purchase',
    {
      value: input.value,
      currency: 'IDR',
      content_type: 'product',
      content_ids: input.contentIds,
      content_name: input.contentName,
      num_items: input.numItems,
      order_id: input.bookingCode,
    },
    input.bookingCode,
  )
  try {
    localStorage.setItem(PURCHASE_SENT_KEY, JSON.stringify([...sent, input.bookingCode].slice(-50)))
  } catch {
    // localStorage penuh / diblokir: dedup tetap jalan lewat eventID di Meta
  }
}
