import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Opportunity } from '@/types'
import { sampleOpportunities } from '@/lib/sample-data'
import { utcToClubInput } from '@/lib/utils'

export interface OpportunityFilters {
  search?: string
  types?: string[]
  categories?: string[]
  locationId?: string
  badgeKey?: string
  availability?: string[]
  flexible?: boolean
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
      const now = new Date().toISOString()
      const query = supabase
        .from('opportunity_with_counts')
        .select('*')
        .in('status', ['open', 'full'])
        .or(`start_time.gte.${now},due_date.gte.${now}`)
        .order('start_time', { ascending: true, nullsFirst: false })
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('id')

      const data: unknown[] = []
      const pageSize = 500
      for (let offset = 0; ; offset += pageSize) {
        const { data: page, error: err } = await query.range(offset, offset + pageSize - 1)
        if (err) throw err
        data.push(...page)
        if (page.length < pageSize) break
      }

      setOpportunities(data.map((d: any) => ({
        id: d.id,
        title: d.title,
        description: d.description,
        type: d.type,
        category: d.category,
        location_id: d.location_id,
        location: d.location_id ? { id: d.location_id, name: d.location_name || 'Location to be confirmed', is_active: true } : undefined,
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
        required_badge: d.required_badge,
        required_badge_name: d.required_badge_name,
        coverage_group_id: d.coverage_group_id,
        template_id: d.template_id,
        template_date: d.template_date,
        created_by: d.created_by,
        created_at: d.created_at,
        updated_at: d.updated_at,
        filled_count: Number(d.filled_count || 0),
        remaining_places: Number(d.remaining_places || 0),
        is_understaffed: Boolean(d.is_understaffed),
        is_full: Boolean(d.is_full),
      })))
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
    if (filters.flexible !== undefined && Boolean(opp.coverage_group_id) !== filters.flexible) return false
    if (filters.badgeKey && opp.required_badge?.trim().toLowerCase() !== filters.badgeKey) return false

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
      const clubDate = utcToClubInput(effective).slice(0, 10)
      if (filters.dateFrom && clubDate < filters.dateFrom) return false
      if (filters.dateTo && clubDate > filters.dateTo) return false
    }

    // Availability filter
    if (filters.availability && filters.availability.length > 0) {
      if (filters.availability.includes('has_places') && opp.remaining_places <= 0) return false
      if (filters.availability.includes('understaffed') && !opp.is_understaffed) return false
    }

    return true
  })

  const coverageGroups = new Map<string, Opportunity>()
  const visible = filteredOpportunities.filter((opportunity) => {
    const group = opportunity.coverage_group_id
    if (!group) return true
    const first = coverageGroups.get(group)
    if (!first || (first.remaining_places <= 0 && opportunity.remaining_places > 0)) {
      coverageGroups.set(group, opportunity)
    }
    return !first
  }).map((opportunity) => coverageGroups.get(opportunity.coverage_group_id ?? '') ?? opportunity)

  return {
    opportunities: visible,
    allOpportunities: opportunities,
    loading,
    error,
    refresh: fetchOpportunities,
  }
}
