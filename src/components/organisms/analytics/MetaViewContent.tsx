'use client'

import { useEffect, useRef } from 'react'
import { trackPixel } from '@/src/libs/metaPixel'

type Props = {
  contentId: string
  contentName: string
  // Total IDR untuk tanggal yang dipilih (atau harga acuan); kosong kalau harga belum ada
  value?: number | null
}

// ViewContent sekali per kamar yang dibuka (aman dari double effect StrictMode)
export default function MetaViewContent({ contentId, contentName, value }: Props) {
  const sentFor = useRef<string | null>(null)

  useEffect(() => {
    if (sentFor.current === contentId) return
    sentFor.current = contentId
    trackPixel('ViewContent', {
      content_ids: [contentId],
      content_name: contentName,
      content_type: 'product',
      ...(value ? { value, currency: 'IDR' } : {}),
    })
  }, [contentId])

  return null
}
