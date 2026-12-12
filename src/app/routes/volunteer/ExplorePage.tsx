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

export function ExplorePage() {
  const [search, setSearch] = useState('')
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [selectedLocation, setSelectedLocation] = useState<string>('all')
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
    availability: availabilityFilter,
    flexible,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  })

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
        flexible === undefined || Boolean(opportunity.coverage_group_id) === flexible),
      interests: userInterests,
      claimedIds: claimedOpportunityIds,
      dutyWindows: activeDutyWindows(activeClaims),
    })
  }, [allOpportunities, userInterests, claimedOpportunityIds, activeClaims, flexible])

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
          <RefreshButton onClick={refreshOpps} />
        }
      />

      <ErrorDialog message={error ? "Could not load opportunities." : null} retry={refreshOpps} />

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

            {/* Location Filter */}
            <FilterChips
              label="Ground / Venue"
              options={[
                { value: 'all', label: 'All Grounds' },
                ...locations.map((l) => ({ value: l.id, label: l.name })),
              ]}
              selected={[selectedLocation]}
              singleSelect
              onChange={(sel) => setSelectedLocation(sel[0] || 'all')}
            />

            {/* Category Filter */}
            <FilterChips
              label="Categories"
              options={CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
              selected={selectedCategories}
              onChange={setSelectedCategories}
            />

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
            description="Try loosening your search terms or clearing selected category filters."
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
