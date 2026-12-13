import React, { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Opportunity, Location } from '@/types'
import type { OpportunityInput } from '@/features/coordinator/useCoordinatorOpportunities'
import { ErrorDialog } from '@/components/shared/ErrorDialog'
import { clubWallClockToUtc, utcToClubInput } from '@/lib/utils'
import { DateTimeField } from '@/components/shared/DateTimeField'
import { useSkillBadges } from '@/features/skills/useSkillBadges'

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={`text-xs font-medium text-foreground-muted block ${className || ''}`}>{children}</span>
}

interface OpportunityFormProps {
  initial?: Opportunity
  locations: Location[]
  categories: string[]
  submitting: boolean
  onSubmit: (input: OpportunityInput, flexible?: boolean) => void
  allowFlexibleCoverage?: boolean
  onCancel: () => void
}

function splitDateTime(iso?: string | null): { date: string; time: string } {
  const [date = '', time = ''] = utcToClubInput(iso).split('T')
  return { date, time }
}

function combineDateTime(date: string, time: string): string {
  if (!date || !time) return ''
  return `${date}T${time}`
}

export function OpportunityForm({ initial, locations, categories, submitting, onSubmit, onCancel, allowFlexibleCoverage }: OpportunityFormProps) {
  const [type, setType] = useState<'job' | 'duty'>(initial?.type ?? 'duty')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState(initial?.category ?? categories[0] ?? '')
  const [selectedLocationId, setLocationId] = useState(initial?.location_id ?? '')
  const locationId = selectedLocationId || locations[0]?.id || ''
  const [required, setRequired] = useState(String(initial?.required_volunteers ?? 1))
  const [maximum, setMaximum] = useState(String(initial?.maximum_volunteers ?? 1))
  
  // Separate date/time states for better UX
  const [startDate, setStartDate] = useState(() => splitDateTime(initial?.start_time).date)
  const [startTime, setStartTime] = useState(() => splitDateTime(initial?.start_time).time)
  const [endDate, setEndDate] = useState(() => splitDateTime(initial?.end_time).date)
  const [endTime, setEndTime] = useState(() => splitDateTime(initial?.end_time).time)
  const [dueDate, setDueDate] = useState(() => splitDateTime(initial?.due_date).date)
  const [dueTime, setDueTime] = useState(() => splitDateTime(initial?.due_date).time)
  
  const [estimated, setEstimated] = useState(String(initial?.estimated_minutes ?? 60))
  const [enableWaitlist, setEnableWaitlist] = useState(initial?.enable_waitlist ?? false)
  const [flexibleCoverage, setFlexibleCoverage] = useState(false)
  const [requiresApproval, setRequiresApproval] = useState(initial?.requires_approval ?? false)
  const [requiredBadge, setRequiredBadge] = useState(initial?.required_badge?.trim().toLowerCase() ?? '')
  const { catalogue, loading: badgesLoading, error: badgesError } = useSkillBadges()
  const [error, setError] = useState<string | null>(null)

  // Re-derive combined ISO strings for submission
  const startDateTime = useMemo(() => combineDateTime(startDate, startTime), [startDate, startTime])
  const endDateTime = useMemo(() => combineDateTime(endDate, endTime), [endDate, endTime])
  const dueDateTime = useMemo(() => combineDateTime(dueDate, dueTime), [dueDate, dueTime])

  useEffect(() => {
    if (initial) {
      setType(initial.type)
      setTitle(initial.title)
      setDescription(initial.description ?? '')
      setCategory(initial.category)
      setLocationId(initial.location_id ?? '')
      setRequired(String(initial.required_volunteers))
      setMaximum(String(initial.maximum_volunteers))
      const s = splitDateTime(initial.start_time)
      const e = splitDateTime(initial.end_time)
      const d = splitDateTime(initial.due_date)
      setStartDate(s.date)
      setStartTime(s.time)
      setEndDate(e.date)
      setEndTime(e.time)
      setDueDate(d.date)
      setDueTime(d.time)
      setEstimated(String(initial.estimated_minutes ?? 60))
      setEnableWaitlist(initial.enable_waitlist)
      setRequiresApproval(initial.requires_approval ?? false)
      setRequiredBadge(initial.required_badge?.trim().toLowerCase() ?? '')
    }
  }, [initial])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const req = Number(required)
    const max = Number(maximum)

    if (!title.trim()) return setError('Please enter a title.')
    if (!category) return setError('Please select a category.')
    if (!locationId || (!locations.some((location) => location.id === locationId) && locationId !== initial?.location_id)) {
      return setError('Please select an active location.')
    }
    if (!Number.isInteger(req) || req < 1) return setError('Enter a whole number of required volunteers, at least 1.')
    if (!Number.isInteger(max) || max < req) return setError('Enter a whole number for maximum volunteers, at least as large as the required number.')

    const startUtc = type === 'duty' ? clubWallClockToUtc(startDateTime) : null
    const endUtc = type === 'duty' ? clubWallClockToUtc(endDateTime) : null
    const dueUtc = type === 'job' && dueDateTime ? clubWallClockToUtc(dueDateTime) : null
    const estimatedMinutes = estimated.trim() ? Number(estimated) : null

    if (type === 'duty' && !initial?.coverage_group_id) {
      if (!startUtc || !endUtc) return setError('Choose a start and end date and time.')
      if (utcToClubInput(startUtc.toISOString()) !== startDateTime ||
          utcToClubInput(endUtc.toISOString()) !== endDateTime) {
        return setError('Choose a valid Sydney date and time for both the start and end.')
      }
      if (endUtc <= startUtc) return setError('End time must be after the start time.')
      if (flexibleCoverage && (![startTime, endTime].every((time) => /:00$/.test(time)))) {
        return setError('Choose start and end times on the hour.')
      }
      if (flexibleCoverage && startUtc.getTime() <= Date.now()) {
        return setError('Choose a future start time for flexible coverage.')
      }
      if (flexibleCoverage && endUtc.getTime() - startUtc.getTime() > 86_400_000) {
        return setError('A flexible coverage window can be up to 24 hours long.')
      }
    }
    if (type === 'job') {
      if (!dueUtc || utcToClubInput(dueUtc.toISOString()) !== dueDateTime) {
        return setError('Choose a valid Sydney due date and time.')
      }
      if (estimatedMinutes !== null && (!Number.isInteger(estimatedMinutes) || estimatedMinutes < 1)) {
        return setError('Enter estimated minutes as a whole number of at least 1.')
      }
    }

    const input: OpportunityInput = {
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      category,
      location_id: locationId,
      required_volunteers: req,
      maximum_volunteers: max,
      enable_waitlist: type === 'duty' && enableWaitlist,
      requires_approval: !(type === 'duty' && flexibleCoverage) && requiresApproval,
      required_badge: !(type === 'duty' && flexibleCoverage) && requiresApproval
        ? (initial?.required_badge?.trim().toLowerCase() === requiredBadge ? initial.required_badge : requiredBadge || null)
        : null,
      due_date: dueUtc ? dueUtc.toISOString() : null,
      start_time: initial?.coverage_group_id ? initial.start_time : startUtc?.toISOString() ?? null,
      end_time: initial?.coverage_group_id ? initial.end_time : endUtc?.toISOString() ?? null,
      estimated_minutes: type === 'job' ? estimatedMinutes : null,
    }

    onSubmit(input, type === 'duty' && flexibleCoverage)
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="grid w-full min-w-0 gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:items-start">
      <ErrorDialog message={error} title="Check the opportunity details" onDismiss={() => setError(null)} />

      <Card className="min-w-0 border-border bg-surface shadow-xs xl:col-span-2">
        <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
          <CardTitle className="text-base font-semibold">Opportunity Type</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          <div className="grid grid-cols-2 gap-3">
            {(['duty', 'job'] as const).map((t) => (
              <button
                key={t}
                type="button"
                disabled={Boolean(initial?.coverage_group_id)}
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  type === t ? 'border-brand-primary bg-brand-primary/5 ring-1 ring-brand-primary' : 'border-border bg-surface hover:bg-surface-hover'
                }`}
              >
                <span className="text-sm font-semibold text-foreground block capitalize">{t}</span>
                <span className="text-[11px] text-foreground-muted">
                  {t === 'duty' ? 'Time-window role (start/end)' : 'Fixed task with a due date'}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 border-border bg-surface shadow-xs">
        <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
          <CardTitle className="text-base font-semibold">Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          <div className="space-y-1">
            <Label className="text-xs font-medium text-foreground-muted">Title</Label>
            <Input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Saturday Morning Marshalling" className="h-11" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-foreground-muted">Description</Label>
            <textarea
              aria-label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="What does the volunteer need to do?"
              className="field-control block w-full resize-y rounded-md border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="Category" className="h-11"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">Location</Label>
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger aria-label="Location" className="h-11"><SelectValue placeholder="Select location" /></SelectTrigger>
                <SelectContent>
                  {locations.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 border-border bg-surface shadow-xs">
        <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
          <CardTitle className="text-base font-semibold">Scheduling & Capacity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          {type === 'duty' ? (
            <div className="space-y-3">
              <DateTimeField
                label="Start"
                wholeHoursOnly={flexibleCoverage}
                disabled={Boolean(initial?.coverage_group_id)}
                dateValue={startDate}
                timeValue={startTime}
                onDateChange={setStartDate}
                onTimeChange={setStartTime}
                required
              />
              <DateTimeField
                label="End"
                wholeHoursOnly={flexibleCoverage}
                disabled={Boolean(initial?.coverage_group_id)}
                dateValue={endDate}
                timeValue={endTime}
                onDateChange={setEndDate}
                onTimeChange={setEndTime}
                required
              />
            </div>
          ) : (
            <div className="space-y-3">
              <DateTimeField
                label="Due Date"
                dateValue={dueDate}
                timeValue={dueTime}
                onDateChange={setDueDate}
                onTimeChange={setDueTime}
                required
              />
              <div className="space-y-1">
                <Label className="text-xs font-medium text-foreground-muted">Estimated Minutes</Label>
                <Input type="number" min={1} value={estimated} onChange={(e) => setEstimated(e.target.value)} className="text-xs h-9" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">{flexibleCoverage && type === 'duty' ? 'Required per hour' : 'Required Volunteers'}</Label>
              <Input type="number" min={1} value={required} onChange={(e) => setRequired(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">{flexibleCoverage && type === 'duty' ? 'Maximum per hour' : 'Maximum Volunteers'}</Label>
              <Input type="number" min={1} value={maximum} onChange={(e) => setMaximum(e.target.value)} className="text-xs" />
            </div>
          </div>

          {type === 'duty' && allowFlexibleCoverage && <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="pr-4">
              <span className="text-xs font-semibold text-foreground block">Flexible match-day coverage</span>
              <span className="text-[11px] text-foreground-muted">Start and end on the hour. Volunteers can book one or more consecutive one-hour slots.</span>
            </div>
            <Switch aria-label="Flexible match-day coverage" checked={flexibleCoverage} onCheckedChange={setFlexibleCoverage} />
          </div>}
          {type === 'duty' && !flexibleCoverage && !initial?.coverage_group_id && <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="pr-4">
              <span className="text-xs font-semibold text-foreground block">Enable Waitlist</span>
              <span className="text-[11px] text-foreground-muted">Offer open spots to a FIFO queue when full.</span>
            </div>
            <Switch aria-label="Enable waitlist" checked={enableWaitlist} onCheckedChange={setEnableWaitlist} />
          </div>}
          {!(type === 'duty' && flexibleCoverage) && !initial?.coverage_group_id && <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="pr-4">
              <span className="text-xs font-semibold text-foreground block">Require coordinator approval</span>
              <span className="text-[11px] text-foreground-muted">Volunteers can apply. Staff review eligibility before they can book.</span>
            </div>
            <Switch aria-label="Require coordinator approval" checked={requiresApproval} onCheckedChange={setRequiresApproval} />
          </div>}
          {requiresApproval && !(type === 'duty' && flexibleCoverage) && !initial?.coverage_group_id && (
            <label className="block space-y-1 text-xs font-medium">
              <span>Skill badge (optional)</span>
              <select value={requiredBadge} onChange={(event) => setRequiredBadge(event.target.value)}
                disabled={badgesLoading || badgesError}
                className="field-control h-11 w-full rounded-md border border-border bg-surface px-3 text-sm">
                <option value="">{badgesLoading ? 'Loading skill badges…' : badgesError ? 'Could not load skill badges' : 'No named badge'}</option>
                {catalogue.filter((badge) => badge.is_active || badge.badge_key === requiredBadge).map((badge) => (
                  <option key={badge.badge_key} value={badge.badge_key}>{badge.name}{badge.is_active ? '' : ' (archived)'}</option>
                ))}
              </select>
              <span className="block text-foreground-muted">Staff can see whether applicants hold this badge before deciding.</span>
            </label>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4 xl:col-span-2">
        <Button type="button" variant="outline" onClick={onCancel} className="h-11 flex-1 sm:flex-none">Cancel</Button>
        <Button type="submit" loading={submitting} className="h-11 flex-1 font-semibold sm:flex-none">
          {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Create Opportunity'}
        </Button>
      </div>
    </form>
  )
}
