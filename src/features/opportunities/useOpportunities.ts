import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Opportunity } from '@/types'
import { sampleOpportunities } from '@/lib/sample-data'

export interface OpportunityFilters {
  search?: string
  types?: string[]
  categories?: string[]
  locationId?: string
  availability?: string[]
  dateFrom?: string
  dateTo?: string
}

export function useOpportunities(filters?: OpportunityFilters) {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchOpportunities = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (!isSupabaseConfigured) {
      // In local fallback mode
      const data = [...sampleOpportunities]
      setOpportunities(data)
      setLoading(false)
      return
    }

    try {
      const query = supabase
        .from('opportunity_with_counts')
        .select('*')
        .order('start_time', { ascending: true, nullsFirst: false })
        .order('due_date', { ascending: true, nullsFirst: false })

      const { data, error: err } = await query

      if (err) {
        console.error('Error fetching opportunities from Supabase:', err)
        setError(err.message)
        setOpportunities([])
      } else if (data) {
        // Map to Opportunity type
        const mapped: Opportunity[] = data.map((d: any) => ({
          id: d.id,
          title: d.title,
          description: d.description,
          type: d.type,
          category: d.category,
          location_id: d.location_id,
          location: d.location_id ? { id: d.location_id, name: d.location_name || 'Figtree Oval', is_active: true } : undefined,
          season_id: d.season_id,
          season: d.season_id ? { id: d.season_id, name: d.season_name || 'Winter 2026', start_date: '2026-04-01', end_date: '2026-09-30', status: 'active' } : undefined,
          required_volunteers: d.required_volunteers,
          maximum_volunteers: d.maximum_volunteers,
          due_date: d.due_date,
          start_time: d.start_time,
          end_time: d.end_time,
          estimated_minutes: d.estimated_minutes,
          status: d.status,
          cancellation_deadline: d.cancellation_deadline,
          enable_waitlist: d.enable_waitlist,
          requires_approval: d.requires_approval,
          template_id: d.template_id,
          template_date: d.template_date,
          created_by: d.created_by,
          created_at: d.created_at,
          updated_at: d.updated_at,
          filled_count: Number(d.filled_count || 0),
          remaining_places: Number(d.remaining_places || 0),
          is_understaffed: Boolean(d.is_understaffed),
          is_full: Boolean(d.is_full),
        }))
        setOpportunities(mapped)
      }
    } catch (exc: any) {
      console.error('Opportunity fetch exception:', exc)
      setError(exc.message)
      setOpportunities([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOpportunities()
  }, [fetchOpportunities])

  // Filter logic applied to loaded data
  const filteredOpportunities = opportunities.filter((opp) => {
    // Only show claimable, upcoming opportunities (hide cancelled/completed/past).
    if (opp.status === 'cancelled' || opp.status === 'completed') return false
    const effective = opp.start_time || opp.due_date
    if (effective && new Date(effective).getTime() < Date.now()) return false

    if (!filters) return true

    // Text search
    if (filters.search) {
      const q = filters.search.toLowerCase()
      const titleMatch = opp.title.toLowerCase().includes(q)
      const descMatch = opp.description?.toLowerCase().includes(q) ?? false
      const catMatch = opp.category.toLowerCase().includes(q)
      if (!titleMatch && !descMatch && !catMatch) return false
    }

    // Type filter
    if (filters.types && filters.types.length > 0 && !filters.types.includes(opp.type)) {
      return false
    }

    // Category filter
    if (filters.categories && filters.categories.length > 0 && !filters.categories.includes(opp.category)) {
      return false
    }

    // Location filter
    if (filters.locationId && filters.locationId !== 'all' && opp.location_id !== filters.locationId) {
      return false
    }

    // Date-range filter (Duty start_time or Job due_date)
    if (filters.dateFrom || filters.dateTo) {
      const effective = opp.start_time || opp.due_date
      if (!effective) return false
      const effectiveMs = new Date(effective).getTime()
      if (filters.dateFrom) {
        const fromMs = new Date(`${filters.dateFrom}T00:00:00`).getTime()
        if (effectiveMs < fromMs) return false
      }
      if (filters.dateTo) {
        const toMs = new Date(`${filters.dateTo}T23:59:59`).getTime()
        if (effectiveMs > toMs) return false
      }
    }

    // Availability filter
    if (filters.availability && filters.availability.length > 0) {
      if (filters.availability.includes('has_places') && opp.remaining_places <= 0) return false
      if (filters.availability.includes('understaffed') && !opp.is_understaffed) return false
    }

    return true
  })

  return {
    opportunities: filteredOpportunities,
    allOpportunities: opportunities,
    loading,
    error,
    refresh: fetchOpportunities,
  }
}
