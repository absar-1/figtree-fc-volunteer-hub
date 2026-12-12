import React, { useState, useEffect, useMemo, useRef, useId } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Opportunity, Location } from '@/types'
import type { OpportunityInput } from '@/features/coordinator/useCoordinatorOpportunities'
import { AlertCircle } from 'lucide-react'
import { clubWallClockToUtc, utcToClubInput } from '@/lib/utils'
import { DateTimeField } from '@/components/shared/DateTimeField'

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
  const [requiredBadge, setRequiredBadge] = useState(initial?.required_badge ?? '')
  const [error, setError] = useState<string | null>(null)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const scheduleErrorRef = useRef<HTMLParagraphElement>(null)
  const scheduleErrorId = useId()

  useEffect(() => {
    if (scheduleError) scheduleErrorRef.current?.focus()
  }, [scheduleError])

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
      setRequiredBadge(initial.required_badge ?? '')
    }
  }, [initial])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setScheduleError(null)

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
      if (!startUtc || !endUtc) return setScheduleError('Choose a start and end date and time.')
      if (utcToClubInput(startUtc.toISOString()) !== startDateTime ||
          utcToClubInput(endUtc.toISOString()) !== endDateTime) {
        return setScheduleError('Choose a valid Sydney date and time for both the start and end.')
      }
      if (endUtc <= startUtc) return setScheduleError('End time must be after the start time.')
      if (flexibleCoverage && (![startTime, endTime].every((time) => /:(00|30)$/.test(time)))) {
        return setScheduleError('Choose start and end times on the hour or half-hour.')
      }
      if (flexibleCoverage && startUtc.getTime() <= Date.now()) {
        return setScheduleError('Choose a future start time for flexible coverage.')
      }
      if (flexibleCoverage && endUtc.getTime() - startUtc.getTime() > 86_400_000) {
        return setScheduleError('A flexible coverage window can be up to 24 hours long.')
      }
    }
    if (type === 'job') {
      if (!dueUtc || utcToClubInput(dueUtc.toISOString()) !== dueDateTime) {
        return setScheduleError('Choose a valid Sydney due date and time.')
      }
      if (estimatedMinutes !== null && (!Number.isInteger(estimatedMinutes) || estimatedMinutes < 1)) {
        return setScheduleError('Enter estimated minutes as a whole number of at least 1.')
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
      requires_approval: type === 'duty' && !flexibleCoverage && requiresApproval,
      required_badge: type === 'duty' && !flexibleCoverage && requiresApproval ? requiredBadge.trim() || null : null,
      due_date: dueUtc ? dueUtc.toISOString() : null,
      start_time: initial?.coverage_group_id ? initial.start_time : startUtc?.toISOString() ?? null,
      end_time: initial?.coverage_group_id ? initial.end_time : endUtc?.toISOString() ?? null,
      estimated_minutes: type === 'job' ? estimatedMinutes : null,
    }

    onSubmit(input, type === 'duty' && flexibleCoverage)
  }

  return (
    <form noValidate onSubmit={handleSubmit} onChange={() => setScheduleError(null)} className="space-y-4 max-w-2xl">
      {error && (
        <div role="alert" className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-2">
          <CardTitle className="text-sm font-semibold">Opportunity Type</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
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

      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-2">
          <CardTitle className="text-sm font-semibold">Details</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs font-medium text-foreground-muted">Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Saturday Morning Marshalling" className="text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-foreground-muted">Description</Label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="What does the volunteer need to do?"
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs field-control"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">Location</Label>
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select location" /></SelectTrigger>
                <SelectContent>
                  {locations.map((l) => <SelectItem key={l.id} value={l.id} className="text-xs">{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-2">
          <CardTitle className="text-sm font-semibold">Scheduling & Capacity</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0 space-y-3">
          {type === 'duty' ? (
            <div className="space-y-3">
              <DateTimeField
                label="Start"
                halfHoursOnly={flexibleCoverage}
                disabled={Boolean(initial?.coverage_group_id)}
                dateValue={startDate}
                timeValue={startTime}
                onDateChange={setStartDate}
                onTimeChange={setStartTime}
                required
              />
              <DateTimeField
                label="End"
                describedBy={scheduleError ? scheduleErrorId : undefined}
                halfHoursOnly={flexibleCoverage}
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
                describedBy={scheduleError ? scheduleErrorId : undefined}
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
          {scheduleError && (
            <p ref={scheduleErrorRef} id={scheduleErrorId} role="alert" tabIndex={-1}
              className="scroll-m-24 rounded-md border border-error-border bg-error-bg p-2.5 text-xs font-medium text-error">
              {scheduleError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">{flexibleCoverage && type === 'duty' ? 'Required per half-hour' : 'Required Volunteers'}</Label>
              <Input type="number" min={1} value={required} onChange={(e) => setRequired(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">{flexibleCoverage && type === 'duty' ? 'Maximum per half-hour' : 'Maximum Volunteers'}</Label>
              <Input type="number" min={1} value={maximum} onChange={(e) => setMaximum(e.target.value)} className="text-xs" />
            </div>
          </div>

          {type === 'duty' && allowFlexibleCoverage && <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="pr-4">
              <span className="text-xs font-semibold text-foreground block">Flexible match-day coverage</span>
              <span className="text-[11px] text-foreground-muted">Use half-hour boundaries. Volunteers choose a start and end time. Staffing limits apply to each half-hour.</span>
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
          {type === 'duty' && !flexibleCoverage && !initial?.coverage_group_id && <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="pr-4">
              <span className="text-xs font-semibold text-foreground block">Require coordinator approval</span>
              <span className="text-[11px] text-foreground-muted">A coordinator must confirm eligibility before this Duty can be claimed or assigned.</span>
            </div>
            <Switch aria-label="Require coordinator approval" checked={requiresApproval} onCheckedChange={setRequiresApproval} />
          </div>}
          {type === 'duty' && requiresApproval && !flexibleCoverage && !initial?.coverage_group_id && (
            <label className="block space-y-1 text-xs font-medium">
              <span>Training badge (optional)</span>
              <Input value={requiredBadge} maxLength={80} onChange={(event) => setRequiredBadge(event.target.value)}
                placeholder="e.g. Match Day Supervisor induction" />
              <span className="block text-foreground-muted">Reuse the same badge name for Duties that accept the same training.</span>
            </label>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} className="text-xs h-9">Cancel</Button>
        <Button type="submit" loading={submitting} className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9 font-semibold">
          {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Create Opportunity'}
        </Button>
      </div>
    </form>
  )
}
