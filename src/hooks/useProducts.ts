import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { ProductWithCategory } from '@/types/database'

export function useProducts() {
  const [products, setProducts] = useState<ProductWithCategory[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('products')
      .select('*, categories(*)')
      .order('name')

    if (error) {
      console.error('Error al cargar productos:', error)
    } else {
      setProducts((data as unknown as ProductWithCategory[]) ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  return { products, loading, refetch: fetch }
}
