'use client'

import { useEffect, useRef } from 'react'
import { trackGa, type GaItem } from '@/src/libs/ga4'

type Props = {
  item: GaItem
  // Total IDR untuk tanggal yang dipilih; kosong kalau harga belum ada
  value?: number | null
}

// GA4 view_item sekali per kamar yang dibuka (aman dari double effect StrictMode)
export default function GaViewItem({ item, value }: Props) {
  const sentFor = useRef<string | null>(null)
  const key = `${item.item_id}:${item.item_variant ?? ''}`

  useEffect(() => {
    if (sentFor.current === key) return
    sentFor.current = key
    trackGa('view_item', {
      currency: 'IDR',
      ...(value ? { value } : {}),
      items: [item],
    })
  }, [key])

  return null
}
