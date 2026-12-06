import React, { useState, useMemo } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchBar } from '@/components/shared/SearchBar'
import { FilterChips } from '@/components/shared/FilterChips'
import { OpportunityCard } from '@/components/shared/OpportunityCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { NoticeDialog } from '@/components/shared/NoticeDialog'
import { BoldText } from '@/components/shared/BoldText'
import { CardSkeleton } from '@/components/shared/LoadingSkeleton'
import { useOpportunities } from '@/features/opportunities/useOpportunities'
import { useLocations } from '@/features/locations/useLocations'
import { useVolunteerInterests } from '@/features/volunteer/useVolunteerInterests'
import { useClaims } from '@/features/claims/useClaims'
import { useMyShifts } from '@/features/volunteer/useMyShifts'
import { CATEGORIES } from '@/lib/constants'
import { selectSuggestions, activeDutyWindows } from '@/lib/business-rules'
import { formatDate } from '@/lib/utils'
import type { Opportunity } from '@/types'
import { Compass, Sparkles, AlertCircle, RefreshCw, Search, ChevronDown } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function ExplorePage() {
  const [search, setSearch] = useState('')
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [selectedLocation, setSelectedLocation] = useState<string>('all')
  const [availabilityFilter, setAvailabilityFilter] = useState<string[]>([])
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [confirmOpp, setConfirmOpp] = useState<Opportunity | null>(null)
  const [dialog, setDialog] = useState<{ variant: 'success' | 'error' | 'info'; message: string } | null>(null)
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
      opportunities: allOpportunities,
      interests: userInterests,
      claimedIds: claimedOpportunityIds,
      dutyWindows: activeDutyWindows(activeClaims),
    })
  }, [allOpportunities, userInterests, claimedOpportunityIds, activeClaims])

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
          <Button
            variant="outline"
            size="sm"
            onClick={() => refreshOpps()}
            className="text-xs h-8 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
          </Button>
        }
      />

      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center justify-between gap-2 shadow-xs">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Could not load opportunities: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => refreshOpps()}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search and Filters */}
      <div className="bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setFiltersOpen(!filtersOpen)}
          className="w-full px-4 py-3 flex items-center justify-between text-left bg-surface hover:bg-surface-hover transition-colors cursor-pointer"
          aria-expanded={filtersOpen}
        >
          <span className="flex items-center gap-2 font-semibold text-sm text-foreground">
            <Search className="w-5 h-5 text-foreground-muted" />
            Filters
          </span>
          <ChevronDown className={`w-5 h-5 text-foreground-muted transition-transform duration-200 ${filtersOpen ? 'rotate-180' : ''}`} />
        </button>

        <div className={`overflow-hidden transition-all duration-300 ease-in-out ${filtersOpen ? 'max-h-[600px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="p-4 space-y-3 border-t border-border">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search by role title, keyword or category..."
            />

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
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
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">Date Range</span>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  aria-label="From date"
                  className="h-9 px-3 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                <span className="text-xs text-foreground-muted hidden sm:inline">to</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  aria-label="To date"
                  className="h-9 px-3 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('')
                      setDateTo('')
                    }}
                    className="text-xs text-brand-primary hover:underline font-medium cursor-pointer h-9 flex items-center"
                  >
                    Clear dates
                  </button>
                )}
              </div>
            </div>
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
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
