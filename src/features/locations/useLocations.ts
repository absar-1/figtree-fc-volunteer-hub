import { useState, useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Location } from '@/types'
import { sampleLocations } from '@/lib/sample-data'

export function useLocations() {
  const [locations, setLocations] = useState<Location[]>(sampleLocations)
  const [loading, setLoading] = useState(true)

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
        if (!error && data) {
          setLocations(data as Location[])
        }
        setLoading(false)
      })
  }, [])

  return { locations, loading }
}
