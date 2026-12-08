import React, { useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RefreshButton } from '@/components/shared/RefreshButton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/shared/EmptyState'
import { CardSkeleton } from '@/components/shared/LoadingSkeleton'
import { useCoverage, type CoverageCell } from '@/features/coordinator/useCoverage'
import { useLocations } from '@/features/locations/useLocations'
import { useAdminSeasons, useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { formatDate, utcToClubInput } from '@/lib/utils'
import type { Database } from '@/types/database'
import { AlertCircle, Calendar } from 'lucide-react'

function gapBadge(cell: Pick<CoverageCell, 'remaining_gap'>) {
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
  slotAt: string
  title: string
  subtitle: string
  opportunities: Pick<Database['public']['Views']['opportunity_with_counts']['Row'],
    'id' | 'title' | 'status' | 'required_volunteers' | 'maximum_volunteers' | 'filled_count' | 'remaining_places'>[]
  loading: boolean
  error?: string
}

export function HeatmapPage() {
  const [seasonId, setSeasonId] = useState<string>('all')
  const [locationId, setLocationId] = useState<string>('all')
  const [category, setCategory] = useState<string>('all')
  const [dateFrom, setDateFrom] = useState(() => utcToClubInput(new Date().toISOString()).slice(0, 10))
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

  const halfHours = useMemo(() => {
    const set = new Set<string>()
    cells.forEach((c) => set.add(c.slot_time))
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [cells])

  const openDrilldown = useCallback(
    async (cell: CoverageCell) => {
      setDrill({
        slotAt: cell.slot_at,
        title: 'Duties in this time slot',
        subtitle: `${formatDate(cell.duty_date)} · ${cell.slot_time}`,
        opportunities: [],
        loading: true,
      })
      if (!isSupabaseConfigured) {
        setDrill((d) => (d ? { ...d, loading: false } : d))
        return
      }
      const slotEnd = new Date(Date.parse(cell.slot_at) + 30 * 60 * 1000).toISOString()
      let query = supabase
        .from('opportunity_with_counts')
        .select('id,title,status,required_volunteers,maximum_volunteers,filled_count,remaining_places')
        .eq('type', 'duty')
        .in('status', ['open', 'full', 'completed'])
        .lt('start_time', slotEnd).gt('end_time', cell.slot_at)
      if (category !== 'all') query = query.eq('category', category)
      if (locationId !== 'all') query = query.eq('location_id', locationId)
      if (seasonId !== 'all') query = query.eq('season_id', seasonId)
      const { data, error } = await query
      setDrill((d) => d?.slotAt === cell.slot_at
        ? { ...d, opportunities: data ?? [], loading: false, error: error?.message }
        : d)
    },
    [category, locationId, seasonId]
  )

  const upcomingCount = cells.filter((c) => c.is_upcoming && c.remaining_gap > 0).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coordinator Coverage Heatmap"
        subtitle="Staffing for Duties that overlap each half-hour in Sydney time. Select a cell to inspect the roster."
        action={
          <RefreshButton onClick={refresh} />
        }
      />

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 bg-surface p-4 rounded-xl border border-border shadow-xs">
        <div className="min-w-0 space-y-1">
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
          <div className="grid grid-cols-2 gap-1.5">
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date"
              className="h-9 min-w-0 w-full px-2 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary" />
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date"
              className="h-9 min-w-0 w-full px-2 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary" />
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
          <RefreshButton onClick={refresh} variant="ghost" size="sm" className="shrink-0" aria-label="Retry loading coverage" />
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
                  {halfHours.map((h) => <th key={h} className="p-3 text-center whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {byDate.map(([date, dayCells]) => (
                  <tr key={date} className="hover:bg-surface-hover transition-colors">
                    <td className="p-3 font-semibold text-foreground whitespace-nowrap">{formatDate(date)}</td>
                    {halfHours.map((h) => {
                      const intervals = dayCells.filter((cell) => cell.slot_time === h)
                      const distinctStarts = [...new Set(intervals.map((cell) => cell.slot_at))]
                      return (
                        <td key={h} className="p-2 text-center">
                          {distinctStarts.length === 0 ? (
                            <span className="text-[10px] text-foreground-subtle">—</span>
                          ) : distinctStarts.map((slotAt, index) => {
                            const matching = intervals.filter((cell) => cell.slot_at === slotAt)
                            return (
                              <button key={slotAt} type="button" onClick={() => openDrilldown(matching[0])}
                                className="block mx-auto p-1 cursor-pointer hover:opacity-80" title="View duties">
                                {distinctStarts.length > 1 && <span className="block text-[10px]">{index === 0 ? 'First occurrence' : 'Second occurrence'}</span>}
                                {gapBadge({ remaining_gap: matching.reduce((total, cell) => total + cell.remaining_gap, 0) })}
                                <span className="block whitespace-nowrap text-[10px] text-foreground-muted mt-1">
                                  {matching.reduce((total, cell) => total + cell.staffing_count, 0)} staffed / {matching.reduce((total, cell) => total + cell.required_count, 0)} needed
                                </span>
                              </button>
                            )
                          })}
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
      <Dialog open={!!drill} onOpenChange={(open) => { if (!open) setDrill(null) }}>
        {drill && (
          <DialogContent aria-label="Duty coverage details">
            <DialogHeader>
              <DialogTitle>{drill.title}</DialogTitle>
              <DialogDescription>{drill.subtitle}</DialogDescription>
            </DialogHeader>
            {drill.loading ? (
              <CardSkeleton />
            ) : drill.error ? (
              <p role="alert" className="text-xs text-error">Could not load the roster.</p>
            ) : drill.opportunities.length === 0 ? (
              <p className="text-xs text-foreground-muted">No individual duties matched this cell.</p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto">
                {drill.opportunities.map((o) => (
                  <li key={o.id} className="p-3 rounded-lg bg-surface-hover border border-border text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <Link className="font-semibold text-foreground underline" to={`/coordinator/opportunities/${o.id}`}>{o.title}</Link>
                      {o.status === 'completed'
                        ? <span className="text-foreground-muted">Completed</span>
                        : gapBadge({ remaining_gap: Math.max(0, o.required_volunteers - o.filled_count) })}
                    </div>
                    {o.status !== 'completed' && <p className="text-[11px] text-foreground-muted mt-1">
                      {o.filled_count}/{o.maximum_volunteers} filled · {o.remaining_places} place(s) available
                    </p>}
                  </li>
                ))}
              </ul>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
