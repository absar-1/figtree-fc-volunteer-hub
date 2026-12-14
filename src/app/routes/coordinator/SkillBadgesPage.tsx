import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { Award, ClipboardCheck, Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { ErrorDialog } from '@/components/shared/ErrorDialog'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { RefreshButton } from '@/components/shared/RefreshButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { useAuth } from '@/features/auth/useAuth'
import { useSkillBadges } from '@/features/skills/useSkillBadges'
import { requestAction, requestStatus, skillsTable, type SkillBadge, type VolunteerRequest } from '@/features/skills/skillRequests'
import { formatDate, formatTime } from '@/lib/utils'
import { supabase } from '@/lib/supabase'

type ReviewRequest = VolunteerRequest & {
  volunteer_name: string
  opportunity_title: string | null
  starts_at: string | null
  badge_name: string | null
  duty_badge_key: string | null
  holds_required_badge: boolean | null
  can_approve: boolean
}
const PAGE_SIZE = 20

export function CoordinatorSkillBadgesPage() {
  const { role, isConfigured } = useAuth()
  const shell = useOutletContext<{ refreshPendingReviews: () => Promise<void> } | undefined>()
  const [params, setParams] = useSearchParams()
  const opportunityId = params.get('opportunity')
  const [view, setView] = useState<'requests' | 'catalogue'>('requests')
  const [kind, setKind] = useState<'all' | 'badge' | 'opportunity'>('all')
  const [pendingOnly, setPendingOnly] = useState(true)
  const [queue, setQueue] = useState<ReviewRequest[]>([])
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(isConfigured)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [catalogueIssueDismissed, setCatalogueIssueDismissed] = useState(false)
  const [editing, setEditing] = useState<{ key?: string; name: string; description: string } | null>(null)
  const [archive, setArchive] = useState<SkillBadge | null>(null)
  const [decision, setDecision] = useState<{ request: ReviewRequest; approve: boolean } | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const skills = useSkillBadges()

  const loadQueue = useCallback(async () => {
    if (!isConfigured) return
    setLoading(true)
    try {
      let query = skillsTable('coordinator_volunteer_requests').select('*')
      if (opportunityId) query = query.eq('opportunity_id', opportunityId)
      else if (kind !== 'all') query = query.not(kind === 'badge' ? 'badge_key' : 'opportunity_id', 'is', null)
      if (pendingOnly) query = query.eq('status', 'pending')
      const { data, error } = await query.order('submitted_at', { ascending: !pendingOnly ? false : true }).order('id')
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
      if (error) throw error
      setQueue(data as ReviewRequest[])
    } catch {
      setQueue([])
      setError('Could not load the review queue. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, kind, opportunityId, page, pendingOnly])
  useEffect(() => { void loadQueue() }, [loadQueue])

  const saveBadge = async () => {
    if (!editing?.name.trim()) {
      setError('Enter a badge name.')
      return
    }
    setSaving(true)
    try {
      const values = { name: editing.name.trim(), description: editing.description.trim() }
      const result = editing.key
        ? await skillsTable('skill_badges').update(values).eq('badge_key', editing.key).select('badge_key').single()
        : await skillsTable('skill_badges').insert(values).select('badge_key').single()
      if (result.error) throw result.error
      setMessage(editing.key ? 'Skill badge updated.' : 'Skill badge added.')
      setEditing(null)
      await skills.refresh()
    } catch (cause) {
      const duplicate = typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505'
      setError(duplicate ? 'A skill badge with that name already exists.' : 'Could not save the skill badge.')
    } finally {
      setSaving(false)
    }
  }

  const setBadgeActive = async (badge: SkillBadge, active: boolean) => {
    setSaving(true)
    try {
      if (active) {
        const { error } = await skillsTable('skill_badges').update({ is_active: true })
          .eq('badge_key', badge.badge_key).select('badge_key').single()
        if (error) throw error
        setMessage('Skill badge restored.')
      } else {
        const { data, error } = await (supabase.rpc as any)('remove_skill_badge', { p_badge_key: badge.badge_key })
        if (error) throw error
        setMessage(data === 'deleted' ? 'Skill badge deleted.' : 'Skill badge archived to preserve existing records.')
      }
      await Promise.all([skills.refresh(), loadQueue()])
    } catch {
      setError('Could not update the skill badge.')
    } finally {
      setSaving(false)
    }
  }

  const review = async () => {
    if (!decision) return
    setSaving(true)
    try {
      await requestAction('review_volunteer_request', {
        p_request_id: decision.request.id, p_approve: decision.approve, p_note: note.trim(),
      })
      setMessage(decision.approve
        ? decision.request.opportunity_id
          ? 'Volunteer booked. A confirmation email has been queued.'
          : 'Skill badge approved. A notice has been queued.'
        : 'Request declined. A notice has been queued.')
      setDecision(null)
      void shell?.refreshPendingReviews()
      if (queue.length === 1 && page > 0) setPage(page - 1)
      else await loadQueue()
    } catch (cause) {
      setDecision(null)
      setError(cause instanceof Error ? cause.message : 'Could not save your decision.')
      await loadQueue()
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-4">
      <PageHeader title="Skills & Approvals" subtitle="Review badge requests and applications for restricted opportunities."
        action={<RefreshButton onClick={() => { setCatalogueIssueDismissed(false); void skills.refresh(); void loadQueue() }} />} />
      <ErrorDialog message={error || (skills.error && !catalogueIssueDismissed ? 'Could not load the badge catalogue.' : null)}
        onDismiss={() => { setError(''); setCatalogueIssueDismissed(true) }} />
      {message && <p role="status" className="rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success">{message}</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Skills and approvals views">
        <Button type="button" aria-pressed={view === 'requests'} variant={view === 'requests' ? 'default' : 'outline'} onClick={() => setView('requests')}>
          <ClipboardCheck aria-hidden="true" /> Review requests
        </Button>
        <Button type="button" aria-pressed={view === 'catalogue'} variant={view === 'catalogue' ? 'default' : 'outline'} onClick={() => setView('catalogue')}>
          <Award aria-hidden="true" /> Badge catalogue
        </Button>
      </div>

      {view === 'requests' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {opportunityId ? (
              <Button type="button" variant="outline" size="sm" onClick={() => { setPage(0); setParams({}) }}>Show all opportunities</Button>
            ) : (
              <label className="flex flex-wrap items-center gap-2 text-sm">
                Request type
                <select value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); setPage(0) }}
                  className="field-control h-9 rounded-md border border-border bg-surface px-2">
                  <option value="all">All requests</option>
                  <option value="badge">Skill badges</option>
                  <option value="opportunity">Restricted opportunities</option>
                </select>
              </label>
            )}
            <label className="flex min-h-9 items-center gap-2 px-2 text-sm">
              <input type="checkbox" checked={pendingOnly} className="accent-brand-primary"
                onChange={(event) => { setPendingOnly(event.target.checked); setPage(0) }} /> Pending only
            </label>
          </div>
          {loading ? <FootballLoader label="Loading requests…" /> : queue.length === 0 ? (
            <p className="text-sm text-foreground-muted">No requests match these filters.</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {queue.slice(0, PAGE_SIZE).map((row) => (
                <Card key={row.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <CardTitle className="break-words text-base">{row.volunteer_name}</CardTitle>
                      <Badge variant={row.status === 'approved' ? 'success' : 'secondary'}>{requestStatus[row.status]}</Badge>
                    </div>
                    <p className="text-xs text-foreground-muted">Submitted {formatDate(row.submitted_at)}</p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {row.opportunity_id ? (
                      <div className="space-y-1">
                        <Link className="break-words font-medium text-brand-primary underline" to={`/coordinator/opportunities/${row.opportunity_id}`}>{row.opportunity_title}</Link>
                        {row.starts_at && <p className="text-xs text-foreground-muted">{formatDate(row.starts_at)} · {formatTime(row.starts_at)} Sydney time</p>}
                        <p className="text-sm">{row.duty_badge_key ? `Required badge: ${row.badge_name}` : 'No named badge required'}</p>
                        {row.duty_badge_key && <Badge variant={row.holds_required_badge ? 'success' : 'warning'}>{row.holds_required_badge ? 'Badge verified' : 'Badge not held'}</Badge>}
                      </div>
                    ) : <p className="break-words text-sm font-medium">{row.badge_name}</p>}
                    {row.note && <p className="whitespace-pre-wrap break-words text-sm text-foreground-muted">{row.note}</p>}
                    {row.decision_note && <p className="break-words text-sm text-foreground-muted">Decision note: {row.decision_note}</p>}
                    {row.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" disabled={saving || !row.can_approve} onClick={() => { setNote(''); setDecision({ request: row, approve: true }) }}>Approve</Button>
                        <Button size="sm" variant="outline" disabled={saving} onClick={() => { setNote(''); setDecision({ request: row, approve: false }) }}>Decline</Button>
                        {!row.can_approve && <span className="text-xs text-foreground-muted">Closed for approval</span>}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          {(page > 0 || queue.length > PAGE_SIZE) && <nav className="flex items-center gap-2" aria-label="Request pages">
            <Button size="sm" variant="outline" disabled={loading || page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-sm">Page {page + 1}</span>
            <Button size="sm" variant="outline" disabled={loading || queue.length <= PAGE_SIZE} onClick={() => setPage(page + 1)}>Next</Button>
          </nav>}
        </>
      ) : (
        <>
          {role === 'admin' && <Button onClick={() => setEditing({ name: '', description: '' })}><Plus aria-hidden="true" /> Add badge</Button>}
          {skills.loading ? <FootballLoader label="Loading badge catalogue…" /> : (
            <div className="grid gap-3 lg:grid-cols-2">
              {skills.catalogue.map((badge) => (
                <Card key={badge.badge_key} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words font-semibold">{badge.name}</h2>
                    {!badge.is_active && <Badge variant="outline">Archived</Badge>}
                  </div>
                  {badge.description && <p className="break-words text-sm text-foreground-muted">{badge.description}</p>}
                  {role === 'admin' && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={saving}
                        onClick={() => setEditing({ key: badge.badge_key, name: badge.name, description: badge.description })}>Edit</Button>
                      <Button size="sm" variant="outline" disabled={saving}
                        onClick={() => badge.is_active ? setArchive(badge) : void setBadgeActive(badge, true)}>
                        {badge.is_active ? 'Remove' : 'Restore'}
                      </Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open && !saving) setEditing(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.key ? 'Edit skill badge' : 'Add skill badge'}</DialogTitle>
            <DialogDescription>Describe what club staff should verify before they award this badge.</DialogDescription>
          </DialogHeader>
          {editing && <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void saveBadge() }}>
            <label className="block space-y-1 text-sm"><span>Badge name</span>
              <Input required maxLength={80} value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
            </label>
            <label className="block space-y-1 text-sm"><span>Description</span>
              <textarea maxLength={1000} rows={3} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })}
                className="field-control block w-full rounded-md border border-border bg-surface p-2 text-sm" />
            </label>
            <Button type="submit" loading={saving}>Save badge</Button>
          </form>}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={archive !== null} onOpenChange={(open) => { if (!open) setArchive(null) }}
        title="Remove skill badge?" description="Unused badges are deleted. Badges with requests, awards or linked opportunities are archived to preserve those records."
        confirmLabel="Remove badge" variant="destructive" onConfirm={() => { if (archive) void setBadgeActive(archive, false) }} />

      <Dialog open={decision !== null} onOpenChange={(open) => { if (!open && !saving) setDecision(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{decision?.approve ? 'Approve request?' : 'Decline request?'}</DialogTitle>
            <DialogDescription>
              {decision?.approve
                ? decision.request.badge_key ? 'Confirm the volunteer meets the badge requirements.' : 'Approval books the volunteer into an available place and queues a confirmation email.'
                : 'The volunteer can view this decision and your note in the portal.'}
            </DialogDescription>
            {decision?.approve && decision.request.duty_badge_key && !decision.request.holds_required_badge && (
              <p className="text-sm font-medium">
                This volunteer does not hold {decision.request.badge_name}. You can approve this application as an exception for this opportunity.
              </p>
            )}
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void review() }}>
            <label className="block space-y-1 text-sm"><span>Note for the volunteer (optional)</span>
              <textarea maxLength={500} rows={3} value={note} onChange={(event) => setNote(event.target.value)}
                className="field-control block w-full rounded-md border border-border bg-surface p-2 text-sm" />
            </label>
            <Button type="submit" loading={saving}>{decision?.approve ? decision.request.opportunity_id ? 'Approve and book' : 'Confirm approval' : 'Confirm decline'}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
