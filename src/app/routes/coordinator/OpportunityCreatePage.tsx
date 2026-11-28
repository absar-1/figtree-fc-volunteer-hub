import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { OpportunityForm } from '@/components/opportunities/OpportunityForm'
import { useCoordinatorOpportunities } from '@/features/coordinator/useCoordinatorOpportunities'
import { useLocations } from '@/features/locations/useLocations'
import { useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { CATEGORIES } from '@/lib/constants'
import { ArrowLeft, CheckCircle, AlertCircle } from 'lucide-react'

export function OpportunityCreatePage() {
  const navigate = useNavigate()
  const { locations } = useLocations()
  const liveCategories = useCategoryNames()
  const categories = liveCategories.length > 0 ? liveCategories : [...CATEGORIES]
  const { create } = useCoordinatorOpportunities()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (input: any) => {
    setSubmitting(true)
    setError(null)
    const res = await create(input)
    setSubmitting(false)
    if (res.success) {
      navigate(`/coordinator/opportunities/${res.id}`)
    } else {
      setError(res.error || 'Failed to create opportunity.')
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
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}
      <OpportunityForm
        locations={locations}
        categories={categories}
        submitting={submitting}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/coordinator/opportunities')}
      />
    </div>
  )
}