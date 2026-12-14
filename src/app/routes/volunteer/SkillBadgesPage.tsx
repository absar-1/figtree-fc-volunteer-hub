import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Award } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { ErrorDialog } from '@/components/shared/ErrorDialog'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth/useAuth'
import { ApplicationForm } from '@/features/skills/ApplicationForm'
import { useSkillBadges } from '@/features/skills/useSkillBadges'
import { requestStatus, skillsTable, type VolunteerRequest } from '@/features/skills/skillRequests'
import { supabase } from '@/lib/supabase'

export function SkillBadgesPage() {
  const { user, role, isConfigured } = useAuth()
  const skills = useSkillBadges(user?.id)
  const [requests, setRequests] = useState<VolunteerRequest[]>([])
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(isConfigured)
  const [error, setError] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  const refresh = useCallback(async () => {
    if (!isConfigured || !user?.id) return
    setError(false)
    try {
      const { data, error } = await skillsTable('volunteer_requests').select('*').eq('volunteer_id', user.id)
        .order('submitted_at', { ascending: false })
      if (error) throw error
      const rows = data as VolunteerRequest[]
      setRequests(rows)
      const ids = rows.flatMap(({ opportunity_id }) => opportunity_id ? [opportunity_id] : [])
      const names: Record<string, string> = {}
      for (let start = 0; start < ids.length; start += 100) {
        const result = await supabase.from('opportunity_with_counts').select('id,title').in('id', ids.slice(start, start + 100))
        if (result.error) throw result.error
        for (const row of result.data as { id: string; title: string }[]) names[row.id] = row.title
      }
      setTitles(names)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id])
  useEffect(() => { void refresh() }, [refresh])

  return (
    <section className="space-y-5">
      <PageHeader title="Skill Badges" subtitle="Request club verification for skills and see your application decisions." />
      <ErrorDialog message={(error || skills.error) && !dismissed ? 'Could not load skill badges or requests.' : null}
        onDismiss={() => setDismissed(true)} retry={() => { setDismissed(false); void refresh(); void skills.refresh() }} />
      {skills.loading || loading ? <FootballLoader label="Loading skill badges…" /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {skills.catalogue.filter((badge) => badge.is_active || requests.some((request) => request.badge_key === badge.badge_key)
              || skills.verified.some((item) => item.badge_key === badge.badge_key)).map((badge) => {
              const earned = skills.verified.some((item) => item.badge_key === badge.badge_key)
              return (
                <Card key={badge.badge_key} className="min-w-0">
                  <CardHeader>
                    <CardTitle className="flex items-start gap-2 text-base"><Award className="size-5 shrink-0 text-brand-primary" aria-hidden="true" /><span className="min-w-0 break-words">{badge.name}</span></CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {badge.description && <p className="break-words text-sm text-foreground-muted">{badge.description}</p>}
                    {!badge.is_active && <div><Badge variant="outline">Archived</Badge></div>}
                    {earned ? <Badge variant="success">Verified</Badge> : (
                      <ApplicationForm badgeKey={badge.badge_key} request={requests.find((row) => row.badge_key === badge.badge_key)}
                        canApply={role === 'volunteer' && badge.is_active && !error && !skills.error} onChange={refresh} />
                    )}
                  </CardContent>
                </Card>
              )
            })}
            {!skills.catalogue.length && <p className="text-sm text-foreground-muted">No skill badges available.</p>}
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">Restricted opportunity applications</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {requests.filter((row) => row.opportunity_id).map((row) => (
                <div key={row.id} className="space-y-1 border-b border-border pb-3 last:border-0 last:pb-0">
                  <div className="flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                    <Link className="min-w-0 max-w-full break-words font-medium text-brand-primary underline" to={`/volunteer/opportunity/${row.opportunity_id}`}>
                      {titles[row.opportunity_id!] ?? 'View opportunity'}
                    </Link>
                    <Badge variant={row.status === 'approved' ? 'success' : 'secondary'}>{requestStatus[row.status]}</Badge>
                  </div>
                  {row.status === 'approved' && <p className="text-sm text-foreground-muted">Open the opportunity to view your booking status.</p>}
                  {row.decision_note && <p className="break-words text-sm text-foreground-muted">{row.decision_note}</p>}
                </div>
              ))}
              {!requests.some((row) => row.opportunity_id) && <p className="text-sm text-foreground-muted">No restricted opportunity applications yet.</p>}
            </CardContent>
          </Card>
        </>
      )}
    </section>
  )
}
