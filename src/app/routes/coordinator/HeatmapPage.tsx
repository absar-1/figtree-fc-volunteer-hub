import React, { useMemo, useState, useCallback } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/shared/EmptyState'
import { CardSkeleton } from '@/components/shared/LoadingSkeleton'
import { useCoverage, type CoverageCell } from '@/features/coordinator/useCoverage'
import { useLocations } from '@/features/locations/useLocations'
import { useAdminSeasons, useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { formatDate } from '@/lib/utils'
import type { Opportunity } from '@/types'
import { AlertCircle, RefreshCw, Calendar, X } from 'lucide-react'

const HOUR_LABELS: Record<number, string> = {
  6: '6–8 AM',
  7: '7–9 AM',
  8: '8–10 AM',
  9: '9–11 AM',
  10: '10 AM–12 PM',
  11: '11 AM–1 PM',
  12: '12–2 PM',
  13: '1–3 PM',
  14: '2–4 PM',
  15: '3–5 PM',
  16: '4–6 PM',
  17: '5–7 PM',
  18: '6–8 PM',
  19: '7–9 PM',
}

function hourLabel(h: number): string {
  return HOUR_LABELS[h] || `${h}:00`
}

function gapBadge(cell: CoverageCell) {
  if (cell.remaining_gap <= 0) {
    return (
      <span className="px-2 py-0.5 bg-success-bg text-success border border-success-border rounded text-[10px] font-bold whitespace-nowrap">
        Fully Staffed
      </span>
    )
  }
  if (cell.remaining_gap === 1) {
    return (
      <span className="px-2 py-0.5 bg-warning-bg text-warning border border-warning-border rounded text-[10px] font-bold whitespace-nowrap">
        Gap: 1
      </span>
    )
  }
  return (
    <span className="px-2 py-0.5 bg-error-bg text-error border border-error-border rounded text-[10px] font-bold whitespace-nowrap">
      Gap: {cell.remaining_gap}
    </span>
  )
}

interface DrillOpps {
  title: string
  subtitle: string
  opportunities: Opportunity[]
  loading: boolean
}

export function HeatmapPage() {
  const [seasonId, setSeasonId] = useState<string>('all')
  const [locationId, setLocationId] = useState<string>('all')
  const [category, setCategory] = useState<string>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [drill, setDrill] = useState<DrillOpps | null>(null)

  const { locations } = useLocations()
  const { seasons } = useAdminSeasons()
  const categories = useCategoryNames()

  const { cells, loading, error, refresh } = useCoverage({
    seasonId: seasonId === 'all' ? undefined : seasonId,
    locationId,
    category: category === 'all' ? undefined : category,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  })

  // Group cells by date for the matrix layout
  const byDate = useMemo(() => {
    const map = new Map<string, CoverageCell[]>()
    for (const c of cells) {
      const list = map.get(c.duty_date) || []
      list.push(c)
      map.set(c.duty_date, list)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [cells])

  const hourSlots = useMemo(() => {
    const set = new Set<number>()
    cells.forEach((c) => set.add(c.hour_slot))
    return Array.from(set).sort((a, b) => a - b)
  }, [cells])

  const cellKey = (date: string, hour: number, loc: string | null, cat: string) => `${date}|${hour}|${loc}|${cat}`

  // Build a lookup: most cells are per (date,hour,location,category). For the
  // matrix we aggregate across the filtered dimension not shown as a column.
  const cellLookup = useMemo(() => {
    const map = new Map<string, CoverageCell>()
    for (const c of cells) {
      const key = cellKey(c.duty_date, c.hour_slot, c.location_id, c.category)
      map.set(key, c)
    }
    return map
  }, [cells])

  const openDrilldown = useCallback(
    async (cell: CoverageCell) => {
      setDrill({
        title: `${cell.location_name || 'Venue'} · ${cell.category}`,
        subtitle: `${formatDate(cell.duty_date)} · ${hourLabel(cell.hour_slot)}`,
        opportunities: [],
        loading: true,
      })
      if (!isSupabaseConfigured) {
        setDrill((d) => (d ? { ...d, loading: false } : d))
        return
      }
      const startH = cell.hour_slot
      let query = supabase
        .from('opportunity_with_counts')
        .select('*')
        .eq('type', 'duty')
        .eq('category', cell.category)
      if (cell.location_id) query = query.eq('location_id', cell.location_id)
      const { data } = await query
      const mapped: Opportunity[] = (data as any[] || [])
        .filter((d) => {
          if (!d.start_time) return false
          const dt = new Date(d.start_time)
          return dt.getHours() === startH && formatDate(d.start_time) === formatDate(cell.duty_date)
        })
        .map((d) => ({
          id: d.id,
          title: d.title,
          description: d.description,
          type: d.type,
          category: d.category,
          location_id: d.location_id,
          location: d.location_id ? { id: d.location_id, name: d.location_name || 'Venue', is_active: true } : undefined,
          required_volunteers: d.required_volunteers,
          maximum_volunteers: d.maximum_volunteers,
          start_time: d.start_time,
          end_time: d.end_time,
          status: d.status,
          enable_waitlist: d.enable_waitlist,
          created_by: d.created_by,
          created_at: d.created_at,
          updated_at: d.updated_at,
          filled_count: Number(d.filled_count || 0),
          remaining_places: Number(d.remaining_places || 0),
          is_understaffed: Boolean(d.is_understaffed),
          is_full: Boolean(d.is_full),
        }))
      setDrill((d) => (d ? { ...d, opportunities: mapped, loading: false } : d))
    },
    []
  )

  const upcomingCount = cells.filter((c) => c.is_upcoming && c.remaining_gap > 0).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coordinator Coverage Heatmap"
        subtitle="Aggregated staffing coverage by date, time, category and venue — select a cell to see the underlying duties"
        action={
          <Button variant="outline" size="sm" onClick={() => refresh()} className="text-xs h-8 cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
          </Button>
        }
      />

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-surface p-4 rounded-xl border border-border shadow-xs">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-foreground-muted uppercase tracking-wider">Season</span>
          <Select value={seasonId} onValueChange={setSeasonId}>
            <SelectTrigger className="h-9 text-xs bg-surface border-border"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Seasons</SelectItem>
              {seasons.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-foreground-muted uppercase tracking-wider">Location</span>
          <Select value={locationId} onValueChange={setLocationId}>
            <SelectTrigger className="h-9 text-xs bg-surface border-border"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Venues</SelectItem>
              {locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-foreground-muted uppercase tracking-wider">Category</span>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-9 text-xs bg-surface border-border"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-foreground-muted uppercase tracking-wider">Date Range</span>
          <div className="flex items-center gap-1.5">
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date"
              className="h-9 px-2 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary w-full" />
            <span className="text-xs text-foreground-muted">–</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date"
              className="h-9 px-2 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary w-full" />
          </div>
        </div>
      </div>

      {/* Legend + upcoming gap summary */}
      <div className="flex flex-wrap items-center gap-5 p-3.5 bg-surface rounded-lg border border-border text-xs text-foreground-muted shadow-xs">
        <span className="font-semibold text-foreground">Legend:</span>
        <div className="flex items-center gap-2"><div className="w-3.5 h-3.5 rounded bg-success border border-success" /><span>Fully Staffed</span></div>
        <div className="flex items-center gap-2"><div className="w-3.5 h-3.5 rounded bg-warning border border-warning" /><span>Partial Gap (1)</span></div>
        <div className="flex items-center gap-2"><div className="w-3.5 h-3.5 rounded bg-error border border-error" /><span>Critical Shortfall (2+)</span></div>
        {upcomingCount > 0 && (
          <span className="ml-auto px-2.5 py-1 rounded bg-warning-bg text-warning border border-warning-border font-semibold">
            {upcomingCount} upcoming staffing {upcomingCount === 1 ? 'gap' : 'gaps'}
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>Could not load coverage: {error}</span></span>
          <button type="button" onClick={() => refresh()} className="text-xs font-semibold underline cursor-pointer shrink-0">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3"><CardSkeleton /><CardSkeleton /></div>
      ) : byDate.length === 0 ? (
        <EmptyState icon={Calendar} title="No duties in this range" description="Adjust the season, location, category or date filters to see coverage." />
      ) : (
        <Card className="bg-surface border-border shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3 w-28">Date</th>
                  {hourSlots.map((h) => <th key={h} className="p-3 text-center whitespace-nowrap">{hourLabel(h)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {byDate.map(([date, dayCells]) => (
                  <tr key={date} className="hover:bg-surface-hover transition-colors">
                    <td className="p-3 font-semibold text-foreground whitespace-nowrap">{formatDate(date)}</td>
                    {hourSlots.map((h) => {
                      const cell = cellLookup.get(cellKey(date, h, locationId === 'all' ? null : locationId, category === 'all' ? '' : category))
                      // When filtering by all locations/categories, a single date+hour may map to multiple cells; pick the first for display.
                      const fallback = !cell ? dayCells.find((c) => c.hour_slot === h) : undefined
                      const shown = cell || fallback
                      return (
                        <td key={h} className="p-2 text-center">
                          {shown ? (
                            <button type="button" onClick={() => openDrilldown(shown)} className="cursor-pointer hover:opacity-80 transition-opacity" title="View duties">
                              {gapBadge(shown)}
                            </button>
                          ) : (
                            <span className="text-[10px] text-foreground-subtle">—</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Drilldown panel */}
      {drill && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4" onClick={() => setDrill(null)}>
          <div className="w-full max-w-lg bg-surface border border-border rounded-xl shadow-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Duty coverage details">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">{drill.title}</h3>
                <p className="text-xs text-foreground-muted">{drill.subtitle}</p>
              </div>
              <button type="button" onClick={() => setDrill(null)} className="text-foreground-muted hover:text-foreground cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {drill.loading ? (
              <CardSkeleton />
            ) : drill.opportunities.length === 0 ? (
              <p className="text-xs text-foreground-muted">No individual duties matched this cell.</p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto">
                {drill.opportunities.map((o) => (
                  <li key={o.id} className="p-3 rounded-lg bg-surface-hover border border-border text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{o.title}</span>
                      {gapBadge({ remaining_gap: Math.max(0, o.required_volunteers - o.filled_count) } as CoverageCell)}
                    </div>
                    <p className="text-[11px] text-foreground-muted mt-1">
                      {o.filled_count}/{o.maximum_volunteers} filled · {o.remaining_places} place(s) available
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}