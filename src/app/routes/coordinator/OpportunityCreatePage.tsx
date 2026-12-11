import React, { useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { OpportunityForm } from '@/components/opportunities/OpportunityForm'
import { useCoordinatorOpportunities, type OpportunityInput } from '@/features/coordinator/useCoordinatorOpportunities'
import { useLocations } from '@/features/locations/useLocations'
import { useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { CATEGORIES } from '@/lib/constants'
import { ArrowLeft, AlertCircle } from 'lucide-react'

export function OpportunityCreatePage() {
  const navigate = useNavigate()
  const { locations, loading: loadingLocations, error: locationError } = useLocations()
  const liveCategories = useCategoryNames()
  const categories = liveCategories.length > 0 ? liveCategories : [...CATEGORIES]
  const { create } = useCoordinatorOpportunities()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastAttempt = useRef<{ form: string; id: string } | null>(null)

  const handleSubmit = async (input: OpportunityInput, flexible?: boolean) => {
    setSubmitting(true)
    setError(null)
    try {
      const form = JSON.stringify({ input, flexible: Boolean(flexible) })
      if (lastAttempt.current?.form !== form) {
        lastAttempt.current = { form, id: crypto.randomUUID() }
      }
      const res = await create(input, lastAttempt.current.id, flexible)
      if (res.success) {
        navigate(flexible ? '/coordinator/heatmap' : `/coordinator/opportunities/${res.id}`)
      } else {
        setError(res.error || 'Failed to create opportunity.')
      }
    } catch {
      setError('Could not complete publishing. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
        <Link to="/coordinator/opportunities">
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities
        </Link>
      </Button>
      <PageHeader title="Create Opportunity" subtitle="Publish a new match-day Duty or fixed Job" />
      {error && (
        <div role="alert" className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}
      {loadingLocations ? <FootballLoader label="Loading locations…" /> : locationError || locations.length === 0 ? (
        <div role="alert" className="space-y-2 text-sm text-error">
          <p>{locationError ? 'Could not load locations.' : 'Add or activate a location before creating an opportunity.'}</p>
          {locationError && <Button variant="outline" size="sm" onClick={() => window.location.reload()}>Try again</Button>}
        </div>
      ) : <OpportunityForm
        allowFlexibleCoverage
        locations={locations}
        categories={categories}
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/coordinator/opportunities')}
      />}
    </div>
  )
}
