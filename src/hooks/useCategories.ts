import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Category } from '@/types/database'

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('name')

    if (error) {
      console.error('Error al cargar categorías:', error)
    } else {
      setCategories(data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  const createCategory = async (name: string, description?: string) => {
    const { error } = await (supabase
      .from('categories') as any)
      .insert({ name, description: description || null })

    if (error) {
      console.error('Error al crear categoría:', error)
      throw error
    }
    await fetch()
  }

  const deleteCategory = async (id: string) => {
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Error al eliminar categoría:', error)
      throw error
    }
    await fetch()
  }

  return { categories, loading, refetch: fetch, createCategory, deleteCategory }
}
