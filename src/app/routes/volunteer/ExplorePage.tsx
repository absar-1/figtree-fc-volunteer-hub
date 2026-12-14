import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useState, useMemo } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchBar } from '@/components/shared/SearchBar'
import { FilterChips } from '@/components/shared/FilterChips'
import { OpportunityCard } from '@/components/shared/OpportunityCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { NoticeDialog } from '@/components/shared/NoticeDialog'
import { BoldText } from '@/components/shared/BoldText'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { useOpportunities } from '@/features/opportunities/useOpportunities'
import { useLocations } from '@/features/locations/useLocations'
import { useSkillBadges } from '@/features/skills/useSkillBadges'
import { useVolunteerInterests } from '@/features/volunteer/useVolunteerInterests'
import { useClaims } from '@/features/claims/useClaims'
import { useMyShifts } from '@/features/volunteer/useMyShifts'
import { CATEGORIES } from '@/lib/constants'
import { selectSuggestions, activeDutyWindows } from '@/lib/business-rules'
import { formatDate } from '@/lib/utils'
import type { Opportunity } from '@/types'
import { Compass, Sparkles, RefreshCw, Search, ChevronDown } from 'lucide-react'
import { Link } from 'react-router'
import { RefreshButton } from '@/components/shared/RefreshButton'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export function ExplorePage() {
  const [search, setSearch] = useState('')
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [selectedLocation, setSelectedLocation] = useState<string>('all')
  const [selectedBadge, setSelectedBadge] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState<string[]>([])
  const [schedule, setSchedule] = useState<string[]>([])
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [confirmOpp, setConfirmOpp] = useState<Opportunity | null>(null)
  const [dialog, setDialog] = useState<{ variant: 'success' | 'error' | 'info'; message: string } | null>(null)
  const flexible = schedule.length ? schedule[0] === 'flexible' : undefined
  const setToastMessage = (msg: string | null) => { if (msg) setDialog({ variant: 'success', message: msg }) }
  const setErrorMessage = (msg: string | null) => { if (msg) setDialog({ variant: 'error', message: msg }) }

  // Live Supabase hooks
  const { locations } = useLocations()
  const { catalogue, error: badgeError, refresh: refreshBadges } = useSkillBadges()
  const { interests: userInterests } = useVolunteerInterests()
  const { activeClaims, refresh: refreshMyShifts } = useMyShifts()
  const { claim, loading: claimLoading } = useClaims()

  const {
    opportunities,
    allOpportunities,
    loading,
    error,
    refresh: refreshOpps,
  } = useOpportunities({
    search,
    types: selectedTypes,
    categories: selectedCategories,
    locationId: selectedLocation,
    badgeKey: selectedBadge,
    availability: availabilityFilter,
    flexible,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  })

  const badgeOptions = useMemo(() => {
    const badges = new Map(catalogue.filter((badge) => badge.is_active).map((badge) => [badge.badge_key, badge.name]))
    for (const opportunity of allOpportunities) {
      const badge = opportunity.required_badge?.trim()
      if (badge && !badges.has(badge.toLowerCase())) {
        badges.set(badge.toLowerCase(), opportunity.required_badge_name || badge)
      }
    }
    return [...badges].sort(([, left], [, right]) => left.localeCompare(right))
  }, [allOpportunities, catalogue])

  const refreshExplore = async () => {
    await Promise.all([refreshOpps(), refreshBadges()])
  }

  // List of opportunity IDs currently claimed by active user
  const claimedOpportunityIds = useMemo(() => {
    return activeClaims.map((c) => c.opportunity_id)
  }, [activeClaims])

  // Suggested opportunities matching volunteer's self-declared preferences.
  // Respects: open status, available capacity, not already claimed, future
  // date/time, and no overlapping active Duty commitment. Preference-based
  // only — not verified qualifications.
  const suggestedOpportunities = useMemo(() => {
    if (!userInterests || userInterests.length === 0) return []
    return selectSuggestions({
      opportunities: allOpportunities.filter((opportunity) =>
        (flexible === undefined || Boolean(opportunity.coverage_group_id) === flexible)
        && (!selectedBadge || opportunity.required_badge?.trim().toLowerCase() === selectedBadge)),
      interests: userInterests,
      claimedIds: claimedOpportunityIds,
      dutyWindows: activeDutyWindows(activeClaims),
    })
  }, [allOpportunities, userInterests, claimedOpportunityIds, activeClaims, flexible, selectedBadge])

  const handleClaimInitiate = (opp: Opportunity) => {
    setErrorMessage(null)
    setConfirmOpp(opp)
  }

  const handleClaimConfirm = async () => {
    if (!confirmOpp) return

    const res = await claim(confirmOpp.id)
    if (res.success) {
      setToastMessage(`Commitment confirmed for "${confirmOpp.title}". Notification queued in email outbox.`)
      refreshOpps()
      refreshMyShifts()
      setTimeout(() => setToastMessage(null), 5000)
    } else {
      setErrorMessage(res.error || 'Failed to claim shift.')
      setTimeout(() => setErrorMessage(null), 7000)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explore Opportunities"
        subtitle="Browse and sign up for match-day duties and club tasks"
        action={
          <RefreshButton onClick={refreshExplore} />
        }
      />

      <ErrorDialog message={error ? 'Could not load opportunities.' : badgeError ? 'Could not load the skill badge catalogue.' : null}
        retry={refreshExplore} />

      {/* Search and Filters */}
      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setFiltersOpen(!filtersOpen)}
          className="w-full px-4 py-3 flex items-center justify-between text-left bg-surface hover:bg-surface-hover transition-colors cursor-pointer"
          aria-expanded={filtersOpen}
          aria-controls="opportunity-filters"
        >
          <span className="flex items-center gap-2 font-semibold text-sm text-foreground">
            <Search className="w-5 h-5 text-foreground-muted" />
            Filters
          </span>
          <ChevronDown className={`w-5 h-5 text-foreground-muted transition-transform duration-200 ${filtersOpen ? 'rotate-180' : ''}`} />
        </button>

        <div id="opportunity-filters" hidden={!filtersOpen}>
          <div className="space-y-4 border-t border-border p-3 sm:p-4">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search by role title, keyword or category..."
            />

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <FilterChips
                label="Type"
                options={[
                  { value: 'duty', label: 'Match-Day Duties' },
                  { value: 'job', label: 'Fixed Jobs' },
                ]}
                selected={selectedTypes}
                onChange={setSelectedTypes}
              />

              <FilterChips
                label="Availability"
                options={[
                  { value: 'has_places', label: 'Available Places' },
                  { value: 'understaffed', label: 'Urgent Help Needed' },
                ]}
                selected={availabilityFilter}
                onChange={setAvailabilityFilter}
              />

              <FilterChips
                label="Schedule"
                options={[
                  { value: 'flexible', label: 'Flexible coverage' },
                  { value: 'fixed', label: 'Fixed schedule' },
                ]}
                selected={schedule}
                singleSelect
                onChange={setSchedule}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <label className="min-w-0 space-y-1.5">
                <span className="block text-xs font-semibold text-foreground">Ground / Venue</span>
                <span className="relative block">
                  <select
                    value={selectedLocation}
                    onChange={(event) => setSelectedLocation(event.target.value)}
                    className="field-control h-11 w-full min-w-0 appearance-none truncate rounded-md border border-border bg-surface pl-3 pr-9 text-sm text-foreground"
                  >
                    <option value="all">All grounds</option>
                    {locations.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground-muted" />
                </span>
              </label>

              <div className="min-w-0 space-y-1.5">
                <span id="category-filter-label" className="block text-xs font-semibold text-foreground">Categories</span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    type="button"
                    aria-labelledby="category-filter-label category-filter-value"
                    className="field-control flex h-11 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 text-sm text-foreground"
                  >
                    <span id="category-filter-value" className="truncate">
                      {selectedCategories.length === 0 ? 'All categories' : selectedCategories.length === 1
                        ? selectedCategories[0] : `${selectedCategories.length} selected`}
                    </span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" collisionPadding={12} className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto overscroll-contain">
                    <DropdownMenuItem onSelect={() => setSelectedCategories([])}>All categories</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {CATEGORIES.map((category) => (
                      <DropdownMenuCheckboxItem
                        key={category}
                        checked={selectedCategories.includes(category)}
                        onSelect={(event) => event.preventDefault()}
                        onCheckedChange={(checked) => setSelectedCategories((current) =>
                          checked ? [...current, category] : current.filter((item) => item !== category))}
                      >
                        {category}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <label className="min-w-0 space-y-1.5">
                <span className="block text-xs font-semibold text-foreground">Required skill badge</span>
                <span className="relative block">
                  <select
                    value={selectedBadge}
                    onChange={(event) => setSelectedBadge(event.target.value)}
                    className="field-control h-11 w-full min-w-0 appearance-none truncate rounded-md border border-border bg-surface pl-3 pr-9 text-sm text-foreground"
                  >
                    <option value="">All badges</option>
                    {selectedBadge && !badgeOptions.some(([key]) => key === selectedBadge) && (
                      <option value={selectedBadge}>Previously selected badge</option>
                    )}
                    {badgeOptions.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground-muted" />
                </span>
              </label>
            </div>

            {/* Date Range Filter */}
            <fieldset className="min-w-0 space-y-2 rounded-lg border border-border p-3 sm:max-w-md">
              <legend className="px-1 text-xs font-semibold text-foreground">Date range</legend>
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <label className="min-w-0 space-y-1 text-xs font-medium text-foreground-muted">
                  <span>From</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(event) => setDateFrom(event.target.value)}
                    className="field-control block h-10 w-full min-w-0 rounded-md border border-border bg-surface px-1.5 text-xs text-foreground sm:px-3"
                  />
                </label>
                <label className="min-w-0 space-y-1 text-xs font-medium text-foreground-muted">
                  <span>To</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                    className="field-control block h-10 w-full min-w-0 rounded-md border border-border bg-surface px-1.5 text-xs text-foreground sm:px-3"
                  />
                </label>
              </div>
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom('')
                    setDateTo('')
                  }}
                  className="min-h-8 cursor-pointer text-xs font-medium text-brand-primary hover:underline"
                >
                  Clear dates
                </button>
              )}
            </fieldset>
          </div>
        </div>
      </div>

      {/* Suggested for You Section based on self-declared volunteer preferences */}
      {suggestedOpportunities.length > 0 && (
        <section className="bg-surface p-4 rounded-xl border border-border shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-warning" />
              <h2 className="text-sm font-bold text-brand-deep uppercase tracking-wider">
                Suggested For You
              </h2>
            </div>
            <Link
              to="/volunteer/interests"
              className="text-xs text-brand-primary hover:underline font-medium"
            >
              Update preferences
            </Link>
          </div>
          <p className="text-xs text-foreground-muted">
            Preference-based recommendations from your self-declared interests in <strong>{userInterests.join(', ')}</strong>. These are suggestions only, not verified qualifications. See all opportunities below.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {suggestedOpportunities.map((opp) => (
              <OpportunityCard
                key={opp.id}
                opportunity={opp}
                onClaim={handleClaimInitiate}
                isClaimed={claimedOpportunityIds.includes(opp.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Opportunity Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs text-foreground-muted px-1">
          <span>Showing <strong>{opportunities.length}</strong> available commitments</span>
        </div>

        {loading ? (
          <FootballLoader />
        ) : error ? null : opportunities.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="No opportunities found"
            description="Try changing your search or clearing a filter."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {opportunities.map((opp) => (
              <OpportunityCard
                key={opp.id}
                opportunity={opp}
                onClaim={handleClaimInitiate}
                isClaimed={claimedOpportunityIds.includes(opp.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Atomic Claim Confirmation Dialog */}
      <ConfirmDialog
        open={!!confirmOpp}
        onOpenChange={(open) => !open && setConfirmOpp(null)}
        title="Confirm Shift Sign-Up"
        description={<BoldText>You are about to claim <strong>{confirmOpp?.title}</strong> on {formatDate(confirmOpp?.start_time || confirmOpp?.due_date || '')}. The system will verify capacity and check for any conflicting duties.</BoldText>}
        confirmLabel={claimLoading ? 'Confirming...' : 'Confirm Sign-Up'}
        onConfirm={handleClaimConfirm}
      />

      <NoticeDialog
        open={!!dialog}
        onClose={() => setDialog(null)}
        variant={dialog?.variant}
        message={dialog?.message || ''}
      />
    </div>
  )
}
