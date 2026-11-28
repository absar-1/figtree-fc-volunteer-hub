import React, { useMemo } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/shared/EmptyState'
import { CardSkeleton } from '@/components/shared/LoadingSkeleton'
import { useLeaderboard } from '@/features/recognition/useLeaderboard'
import { buildRecognitionTiers } from '@/lib/business-rules'
import { HeartHandshake, AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function RecognitionPage() {
  const { entries, loading, error, refresh } = useLeaderboard()

  const tiers = useMemo(() => buildRecognitionTiers(entries), [entries])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volunteer Recognition"
        subtitle="A non-competitive celebration of community volunteers who have opted in to share their contribution"
        action={
          <Button variant="outline" size="sm" onClick={() => refresh()} className="text-xs h-8 cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
          </Button>
        }
      />

      <div className="p-4 bg-surface rounded-xl border border-border shadow-xs text-xs text-foreground-muted flex items-start gap-3">
        <HeartHandshake className="w-5 h-5 text-brand-primary shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Figtree FC values every contribution on the sideline, in the canteen, and behind the scenes. This board
          celebrates volunteers who have opted in to display their completed commitments. There are no points, prizes,
          streaks or rankings — volunteers with the same number of completed shifts are simply listed together.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Could not load recognition board: {error}</span>
          </span>
          <button type="button" onClick={() => refresh()} className="text-xs font-semibold underline cursor-pointer shrink-0">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : tiers.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title="No contributions to show yet"
          description="Volunteers appear here once they have completed a commitment and opted in via their profile."
        />
      ) : (
        <div className="space-y-4">
          {tiers.map((tier) => (
            <Card key={tier.count} className="bg-surface border-border shadow-xs p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="px-2.5 py-1 rounded bg-brand-primary/10 text-brand-primary font-bold text-xs">
                  {tier.count} completed {tier.count === 1 ? 'shift' : 'shifts'}
                </span>
                <span className="text-[11px] text-foreground-muted">
                  {tier.names.length} {tier.names.length === 1 ? 'volunteer' : 'volunteers'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {tier.names.map((name) => (
                  <span
                    key={name}
                    className="px-3 py-1.5 rounded-lg bg-surface-hover border border-border text-xs font-medium text-foreground"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}