import { useState, useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Location } from '@/types'
import { sampleLocations } from '@/lib/sample-data'

export function useLocations() {
  const [locations, setLocations] = useState<Location[]>(isSupabaseConfigured ? [] : sampleLocations)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    supabase
      .from('locations')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        if (error) setError(true)
        if (!error && data) {
          setLocations(data as Location[])
        }
        setLoading(false)
      })
  }, [])

  return { locations, loading, error }
}
