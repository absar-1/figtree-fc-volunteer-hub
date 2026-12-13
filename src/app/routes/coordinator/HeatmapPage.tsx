import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RefreshButton } from '@/components/shared/RefreshButton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/shared/EmptyState'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { useCoverage, type CoverageCell } from '@/features/coordinator/useCoverage'
import { useAdminLocations, useAdminSeasons, useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { formatDate, formatTimeRange, utcToClubInput } from '@/lib/utils'
import type { Database } from '@/types/database'
import { ArrowRight, Calendar, Grid3x3, List } from 'lucide-react'
import { Button } from '@/components/ui/button'

const endOfHour = (slotAt: string) => new Date(Date.parse(slotAt) + 60 * 60 * 1000).toISOString()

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
        1 unfilled
      </span>
    )
  }
  return (
    <span className="px-2 py-0.5 bg-error-bg text-error border border-error-border rounded text-[10px] font-bold whitespace-nowrap">
      {cell.remaining_gap} unfilled
    </span>
  )
}

interface DrillOpps {
  cell: CoverageCell
  exact: boolean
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
  const [view, setView] = useState<'gaps' | 'grid'>('gaps')
  const [drill, setDrill] = useState<DrillOpps | null>(null)

  const { locations } = useAdminLocations()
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

  const hours = useMemo(() => {
    const set = new Set<string>()
    cells.forEach((c) => set.add(c.slot_time))
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [cells])

  const openDrilldown = useCallback(
    async (cell: CoverageCell, exact = false) => {
      const pending: DrillOpps = {
        cell,
        exact,
        title: exact ? `Staffing gap · ${cell.category}` : 'Duties in this hour',
        subtitle: `${formatDate(cell.duty_date)} · ${formatTimeRange(cell.slot_at, endOfHour(cell.slot_at))} Sydney time`,
        opportunities: [],
        loading: true,
      }
      setDrill(pending)
      if (!isSupabaseConfigured) {
        setDrill((d) => (d ? { ...d, loading: false } : d))
        return
      }
      const slotEnd = endOfHour(cell.slot_at)
      let query = supabase
        .from('opportunity_with_counts')
        .select('id,title,status,required_volunteers,maximum_volunteers,filled_count,remaining_places')
        .eq('type', 'duty')
        .in('status', ['open', 'full', 'completed'])
        .lt('start_time', slotEnd).gt('end_time', cell.slot_at)
      if (exact) {
        query = query.eq('category', cell.category)
        query = cell.location_id ? query.eq('location_id', cell.location_id) : query.is('location_id', null)
        query = cell.season_id ? query.eq('season_id', cell.season_id) : query.is('season_id', null)
      } else {
        if (category !== 'all') query = query.eq('category', category)
        if (locationId !== 'all') query = query.eq('location_id', locationId)
        if (seasonId !== 'all') query = query.eq('season_id', seasonId)
      }
      const { data, error } = await query
      const opportunities: DrillOpps['opportunities'] = data ?? []
      setDrill((d) => d === pending
        ? { ...d, opportunities: exact ? opportunities.filter((o) => o.status !== 'completed' && o.filled_count < o.required_volunteers) : opportunities, loading: false, error: error?.message }
        : d)
    },
    [category, locationId, seasonId]
  )

  const gapsByDate = byDate.map(([date, slots]) => ({
    date,
    gaps: slots.filter((slot) => slot.is_upcoming && slot.remaining_gap > 0),
  })).filter(({ gaps }) => gaps.length > 0)
  const upcomingGaps = gapsByDate.flatMap(({ gaps }) => gaps)
  const openPlaces = upcomingGaps.reduce((total, slot) => total + slot.remaining_gap, 0)
  const affectedHours = new Set(upcomingGaps.map((slot) => slot.slot_at)).size

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coverage"
        subtitle="Find upcoming staffing shortages by date, hour and venue. Times are Sydney local."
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
              className="h-9 min-w-0 w-full px-2 text-xs rounded-md border border-border bg-surface text-foreground field-control" />
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date"
              className="h-9 min-w-0 w-full px-2 text-xs rounded-md border border-border bg-surface text-foreground field-control" />
          </div>
        </div>
      </div>

      <ErrorDialog message={error ? "Could not load coverage." : null} retry={refresh} />

      {!loading && !error && cells.length > 0 && (
        <Card className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-brand-deep">Upcoming staffing gaps</h2>
              <p className="mt-1 text-sm font-medium text-foreground">
                {openPlaces} unfilled {openPlaces === 1 ? 'place' : 'places'} across {affectedHours} {affectedHours === 1 ? 'hour' : 'hours'}
              </p>
            </div>
            <div aria-label="Coverage view" role="group" className="flex flex-wrap gap-2">
              <Button size="sm" type="button" aria-pressed={view === 'gaps'} variant={view === 'gaps' ? 'default' : 'outline'}
                onClick={() => setView('gaps')}><List aria-hidden="true" /> Upcoming gaps</Button>
              <Button size="sm" type="button" aria-pressed={view === 'grid'} variant={view === 'grid' ? 'default' : 'outline'}
                onClick={() => setView('grid')}><Grid3x3 aria-hidden="true" /> Hourly grid</Button>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-foreground-muted">
            Totals follow the filters above. Each duty’s shortfall is counted for every hour it overlaps.
            A duty that needs one more volunteer for two hours contributes two unfilled places.
          </p>
        </Card>
      )}

      {loading ? (
        <FootballLoader />
      ) : error ? null : byDate.length === 0 ? (
        <EmptyState icon={Calendar} title="No duties in this range" description="Adjust the season, location, category or date filters to see coverage." />
      ) : view === 'gaps' ? (
        upcomingGaps.length === 0 ? (
          <EmptyState icon={Calendar} title="No upcoming staffing gaps" description="Upcoming duties in these filters have met their staffing targets. Use the hourly grid to review all coverage." />
        ) : (
          <div className="space-y-4">
            {gapsByDate.map(({ date, gaps }) => (
              <Card key={date} className="overflow-hidden">
                <h3 className="border-b border-border bg-surface-muted px-4 py-3 text-sm font-semibold text-brand-deep">
                  {formatDate(date)}
                </h3>
                <ul className="divide-y divide-border">
                  {gaps.map((cell) => {
                    const venue = locations.find((item) => item.id === cell.location_id)?.name
                      ?? (cell.location_id ? 'Venue unavailable' : 'Venue not set')
                    const season = seasons.find((item) => item.id === cell.season_id)?.name
                    return (
                      <li key={JSON.stringify([cell.slot_at, cell.location_id, cell.category, cell.season_id])}
                        className="grid min-w-0 gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{formatTimeRange(cell.slot_at, endOfHour(cell.slot_at))} · {venue}</p>
                          <p className="mt-0.5 text-xs text-foreground-muted">{cell.category}{season && ` · ${season}`}</p>
                          <p className="mt-1 text-xs text-foreground-muted">{cell.staffing_count} filled · {cell.required_count} target</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          {gapBadge(cell)}
                          <Button size="sm" type="button" variant="outline" onClick={() => void openDrilldown(cell, true)}>
                            View duties <ArrowRight aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card className="bg-surface border-border shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3 w-28">Date</th>
                  {hours.map((h) => <th key={h} className="p-3 text-center whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {byDate.map(([date, dayCells]) => (
                  <tr key={date} className="hover:bg-surface-hover transition-colors">
                    <td className="p-3 font-semibold text-foreground whitespace-nowrap">{formatDate(date)}</td>
                    {hours.map((h) => {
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
                                  {matching.reduce((total, cell) => total + cell.staffing_count, 0)} filled / {matching.reduce((total, cell) => total + cell.required_count, 0)} target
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
              <FootballLoader />
            ) : drill.error ? (
              <ErrorDialog message="Could not load duties for this hour." retry={() => void openDrilldown(drill.cell, drill.exact)} />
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
                      {o.filled_count} filled · {o.required_volunteers} target · {o.maximum_volunteers} maximum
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
