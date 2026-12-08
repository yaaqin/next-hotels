// Google Analytics 4 (gtag.js langsung, tanpa GTM): event ecommerce standar
// view_item → begin_checkout → purchase, supaya funnel & laporan pendapatan
// di GA4 (Reports → Monetization) terisi otomatis.
//
// Page view tidak dikirim manual: Enhanced Measurement GA4 ("Page changes based
// on browser history events", aktif default) sudah menghitung pindah halaman App Router.
//
// Jangan kirim data pribadi (email, no HP, nama, userId) ke GA4: dilarang kebijakan Google.

declare global {
  interface Window {
    dataLayer?: unknown[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    gtag?: (...args: any[]) => void
  }
}

export const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID

export type GaItem = {
  item_id: string // roomTypeId
  item_name?: string // nama tipe kamar
  item_brand?: string // siteCode
  item_variant?: string // roomId / nomor kamar bila spesifik
  price?: number // harga per malam IDR
  discount?: number // originalPrice - price per malam, bila ada diskon
  quantity?: number // jumlah malam
}

type GaEventMap = {
  view_item: { currency: 'IDR'; value?: number; items: GaItem[] }
  begin_checkout: { currency: 'IDR'; value: number; items: GaItem[] }
  purchase: { transaction_id: string; currency: 'IDR'; value: number; items: GaItem[] }
}

const READY_POLL_MS = 250
const READY_TIMEOUT_MS = 10_000

// Script gtag (afterInteractive) bisa termuat setelah effect halaman jalan
function whenGtagReady(run: () => void) {
  if (typeof window === 'undefined' || !GA4_ID) return
  if (typeof window.gtag === 'function') return run()
  const startedAt = Date.now()
  const timer = setInterval(() => {
    if (typeof window.gtag === 'function') {
      clearInterval(timer)
      run()
    } else if (Date.now() - startedAt > READY_TIMEOUT_MS) {
      clearInterval(timer)
    }
  }, READY_POLL_MS)
}

export function trackGa<E extends keyof GaEventMap>(event: E, params: GaEventMap[E]) {
  whenGtagReady(() => window.gtag!('event', event, params))
}

// ─── Purchase ────────────────────────────────────────────────────────────────

const PURCHASE_SENT_KEY = 'mbs_ga_purchase_sent'
// Booking yang dibayar lebih lama dari ini tidak dihitung lagi (mis. dibuka dari riwayat)
const PURCHASE_WINDOW_MS = 24 * 60 * 60 * 1000

type GaPurchaseInput = {
  bookingCode: string
  value: number // IDR
  paidAt?: string | null
  createdAt?: string | null
  items: GaItem[]
}

function readSent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(PURCHASE_SENT_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// Sekali per booking per browser. GA4 juga membuang purchase dengan
// transaction_id yang sama, jadi refresh / tab lain tidak menggandakan pendapatan.
export function trackGaPurchaseOnce(input: GaPurchaseInput) {
  whenGtagReady(() => {
    if (!input.bookingCode || !(input.value > 0)) return

    const paidTime = Date.parse(input.paidAt ?? input.createdAt ?? '')
    if (!Number.isNaN(paidTime) && Date.now() - paidTime > PURCHASE_WINDOW_MS) return

    const sent = readSent()
    if (sent.includes(input.bookingCode)) return

    window.gtag!('event', 'purchase', {
      transaction_id: input.bookingCode,
      currency: 'IDR',
      value: input.value,
      items: input.items,
    })
    try {
      localStorage.setItem(PURCHASE_SENT_KEY, JSON.stringify([...sent, input.bookingCode].slice(-50)))
    } catch {
      // localStorage penuh / diblokir: dedup tetap jalan lewat transaction_id di GA4
    }
  })
}
