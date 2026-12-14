import { useState } from 'react'
import { ErrorDialog } from '@/components/shared/ErrorDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { requestAction, requestStatus, type VolunteerRequest } from './skillRequests'

export function ApplicationForm({ badgeKey, opportunityId, request, onChange, canApply = true }: {
  badgeKey?: string
  opportunityId?: string
  request?: VolunteerRequest | null
  onChange: () => Promise<void>
  canApply?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isPending = request?.status === 'pending'

  const submit = async (withdraw = false) => {
    setSaving(true)
    setError('')
    try {
      if (withdraw && request) {
        await requestAction('withdraw_volunteer_request', { p_request_id: request.id })
      } else {
        await requestAction('submit_volunteer_request', {
          p_badge_key: badgeKey ?? null, p_opportunity_id: opportunityId ?? null, p_note: note.trim(),
        })
      }
      setEditing(false)
      setNote('')
      await onChange()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col items-start gap-3 sm:gap-2">
      <ErrorDialog message={error} onDismiss={() => setError('')} />
      {request && <Badge variant={request.status === 'approved' ? 'success' : 'secondary'}>{requestStatus[request.status]}</Badge>}
      {request?.decision_note && <p className="break-words text-sm text-foreground-muted">{request.decision_note}</p>}
      {isPending ? (
        <Button type="button" size="sm" variant="outline" loading={saving} onClick={() => void submit(true)}>Withdraw request</Button>
      ) : canApply && (editing ? (
        <form className="w-full space-y-3 sm:space-y-2" onSubmit={(event) => { event.preventDefault(); void submit() }}>
          <label className="block space-y-1 text-sm">
            <span>{badgeKey ? 'Training or experience (optional)' : 'Why you’re a good fit (optional)'}</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3}
              className="field-control block w-full rounded-md border border-border bg-surface p-2 text-sm" />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={saving}>Submit request</Button>
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button type="button" size="sm" onClick={() => setEditing(true)}>
          {request ? 'Apply again' : badgeKey ? 'Request badge' : 'Apply for this opportunity'}
        </Button>
      ))}
    </div>
  )
}
