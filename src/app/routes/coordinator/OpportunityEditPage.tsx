import React, { useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { OpportunityForm } from '@/components/opportunities/OpportunityForm'
import { useCoordinatorOpportunities, type OpportunityInput } from '@/features/coordinator/useCoordinatorOpportunities'
import { useLocations } from '@/features/locations/useLocations'
import { useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { CATEGORIES } from '@/lib/constants'
import { ArrowLeft, AlertCircle } from 'lucide-react'
import { FootballLoader } from '@/components/shared/FootballLoader'

export function OpportunityEditPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { locations } = useLocations()
  const liveCategories = useCategoryNames()
  const categories = liveCategories.length > 0 ? liveCategories : [...CATEGORIES]
  const { opportunities, loading, update } = useCoordinatorOpportunities()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const opportunity = opportunities.find((o) => o.id === id)

  const handleSubmit = async (input: OpportunityInput) => {
    if (!id) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await update(id, input)
      if (res.success) navigate(`/coordinator/opportunities/${id}`)
      else setError(res.error || 'Could not save this opportunity. Please try again.')
    } catch {
      setError('Could not save this opportunity. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="max-w-2xl mx-auto"><FootballLoader /></div>
  }

  if (!opportunity) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/coordinator/opportunities"><ArrowLeft className="w-4 h-4 mr-1" /> Back</Link>
        </Button>
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> Opportunity not found.
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
        <Link to={`/coordinator/opportunities/${id}`}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunity
        </Link>
      </Button>
      <PageHeader title="Edit Opportunity" subtitle={opportunity.title} />
      {error && (
        <div role="alert" className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}
      <OpportunityForm
        initial={opportunity}
        locations={locations}
        categories={categories}
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/coordinator/opportunities/${id}`)}
      />
    </div>
  )
}
