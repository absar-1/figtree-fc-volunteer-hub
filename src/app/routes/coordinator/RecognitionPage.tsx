import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useCallback, useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/shared/EmptyState'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { RefreshButton } from '@/components/shared/RefreshButton'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { formatAwardMonth } from '@/lib/business-rules'

interface Award {
  award_month: string
  volunteer_id: string
  full_name: string
  completed_sessions: number
}

export function RecognitionPage() {
  const [awards, setAwards] = useState<Award[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (isSupabaseConfigured) {
        const { data, error } = await (supabase.rpc as any)('list_monthly_volunteers')
        if (error) throw error
        setAwards(data ?? [])
      }
    } catch {
      setError('Could not load the monthly awards.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])
  const byMonth = new Map<string, Award[]>()
  for (const award of awards) {
    const group = byMonth.get(award.award_month) ?? []
    group.push(award)
    byMonth.set(award.award_month, group)
  }

  return (
    <section className="space-y-5">
      <PageHeader title="Volunteer of the Month"
        subtitle="Awarded on the first day of each month to every volunteer tied for the most completed sessions in the previous month."
        action={<RefreshButton onClick={refresh} />} />
      {loading ? <FootballLoader label="Loading monthly awards…" /> : error ? (
        <ErrorDialog message={error} retry={refresh} />
      ) : awards.length === 0 ? (
        <EmptyState icon={Trophy} title="No monthly awards yet"
          description="Recipients appear here after the first scheduled award." />
      ) : (
        [...byMonth].map(([month, recipients]) => (
          <Card key={month} className="space-y-3 p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <Trophy className="size-4 text-brand-primary" aria-hidden="true" /> {formatAwardMonth(month)}
            </h2>
            <ul className="divide-y divide-border">
              {recipients.map((award) => (
                <li key={award.volunteer_id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <span>{award.full_name}</span>
                  <span className="text-foreground-muted">{award.completed_sessions} completed {award.completed_sessions === 1 ? 'session' : 'sessions'}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
    </section>
  )
}
