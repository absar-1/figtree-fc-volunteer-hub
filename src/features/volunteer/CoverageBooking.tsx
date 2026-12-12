import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useEffect, useState } from 'react'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { formatDate, formatTime } from '@/lib/utils'

type Slot = {
  id: string
  start_time: string | null
  end_time: string | null
  status: string
  remaining_places: number
}

export function CoverageBooking({ groupId, volunteerId, onBooked }: {
  groupId: string
  volunteerId: string
  onBooked: () => void
}) {
  const [slots, setSlots] = useState<Slot[]>([])
  const [booked, setBooked] = useState<string[]>([])
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let current = true
    Promise.all([
      supabase.from('opportunity_with_counts').select('id,start_time,end_time,status,remaining_places')
        .eq('coverage_group_id', groupId).order('start_time'),
      supabase.from('claims').select('opportunity_id').eq('volunteer_id', volunteerId).eq('status', 'active'),
    ]).then(([coverage, claims]) => {
      if (!current) return
      setSlots(coverage.data ?? [])
      setBooked((claims.data as { opportunity_id: string }[] | null)?.map((claim) => claim.opportunity_id) ?? [])
      if (coverage.error || claims.error) setError('Could not load coverage. Refresh the page to try again.')
      setLoading(false)
    })
    return () => { current = false }
  }, [groupId, volunteerId, revision])

  const claimable = slots.filter((slot) =>
    slot.status === 'open' && slot.remaining_places > 0 && !booked.includes(slot.id) &&
    Date.parse(slot.start_time ?? '') > Date.now()
  )
  const ends: string[] = []
  let boundary = start
  for (const slot of claimable) {
    if (slot.start_time !== boundary || !slot.end_time) continue
    ends.push(slot.end_time)
    boundary = slot.end_time
  }

  const book = async (event: React.FormEvent) => {
    event.preventDefault()
    if (loading || saving || !ends.includes(end)) return
    setSaving(true)
    setError('')
    const { data, error: bookingError } = await (supabase.rpc as any)('claim_coverage_window', {
      p_group_id: groupId, p_start_time: start, p_end_time: end,
    })
    setSaving(false)
    if (!bookingError && data?.success) {
      setStart('')
      setEnd('')
      onBooked()
    } else {
      setError(data?.error || 'Could not book this window. Please try again.')
    }
    setLoading(true)
    setRevision((value) => value + 1)
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Choose your coverage time</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-foreground-muted">
          Pick a start and end time from adjacent half-hours with places left. Times are Sydney local.
        </p>
        <ErrorDialog message={error} onDismiss={() => setError('')} />
        {loading ? <FootballLoader label="Checking coverage…" className="py-4" />
          : claimable.length === 0 ? <p className="text-sm">There are no more times available to book.</p>
            : (
              <form onSubmit={book} className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Start time
                  <select required className="mt-1 block w-full rounded-md border border-border bg-surface p-2"
                    value={claimable.some((slot) => slot.start_time === start) ? start : ''}
                    onChange={(event) => { setStart(event.target.value); setEnd('') }}>
                    <option value="">Choose start time</option>
                    {claimable.map((slot) => slot.start_time && (
                      <option key={slot.id} value={slot.start_time}>
                        {formatDate(slot.start_time)} · {formatTime(slot.start_time)} · {slot.remaining_places} left
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium">
                  End time
                  <select required disabled={!ends.length} className="mt-1 block w-full rounded-md border border-border bg-surface p-2"
                    value={ends.includes(end) ? end : ''} onChange={(event) => setEnd(event.target.value)}>
                    <option value="">Choose end time</option>
                    {ends.map((time) => <option key={time} value={time}>{formatDate(time)} · {formatTime(time)}</option>)}
                  </select>
                </label>
                <Button type="submit" loading={saving} disabled={!ends.includes(end)} className="sm:col-span-2">
                  {saving ? 'Booking…' : 'Book coverage'}
                </Button>
              </form>
            )}
        <Link className="text-sm underline" to="/volunteer/my-shifts">Manage booked half-hours in My Shifts</Link>
      </CardContent>
    </Card>
  )
}
