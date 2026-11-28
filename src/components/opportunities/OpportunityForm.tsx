import React, { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Opportunity, Location } from '@/types'
import type { OpportunityInput } from '@/features/coordinator/useCoordinatorOpportunities'
import { AlertCircle } from 'lucide-react'

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={`text-xs font-medium text-foreground-muted block ${className || ''}`}>{children}</span>
}

interface OpportunityFormProps {
  initial?: Opportunity
  locations: Location[]
  categories: string[]
  submitting: boolean
  onSubmit: (input: OpportunityInput) => void
  onCancel: () => void
}

function toLocalInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function OpportunityForm({ initial, locations, categories, submitting, onSubmit, onCancel }: OpportunityFormProps) {
  const [type, setType] = useState<'job' | 'duty'>(initial?.type ?? 'duty')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState(initial?.category ?? categories[0] ?? '')
  const [locationId, setLocationId] = useState(initial?.location_id ?? locations[0]?.id ?? '')
  const [required, setRequired] = useState(String(initial?.required_volunteers ?? 1))
  const [maximum, setMaximum] = useState(String(initial?.maximum_volunteers ?? 1))
  const [startDate, setStartDate] = useState(toLocalInput(initial?.start_time))
  const [endDate, setEndDate] = useState(toLocalInput(initial?.end_time))
  const [dueDate, setDueDate] = useState(toLocalInput(initial?.due_date))
  const [estimated, setEstimated] = useState(String(initial?.estimated_minutes ?? 60))
  const [enableWaitlist, setEnableWaitlist] = useState(initial?.enable_waitlist ?? false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initial) {
      setType(initial.type)
      setTitle(initial.title)
      setDescription(initial.description ?? '')
      setCategory(initial.category)
      setLocationId(initial.location_id ?? '')
      setRequired(String(initial.required_volunteers))
      setMaximum(String(initial.maximum_volunteers))
      setStartDate(toLocalInput(initial.start_time))
      setEndDate(toLocalInput(initial.end_time))
      setDueDate(toLocalInput(initial.due_date))
      setEstimated(String(initial.estimated_minutes ?? 60))
      setEnableWaitlist(initial.enable_waitlist)
    }
  }, [initial])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const req = Number(required)
    const max = Number(maximum)

    if (!title.trim()) return setError('Please enter a title.')
    if (!category) return setError('Please select a category.')
    if (!locationId) return setError('Please select a location.')
    if (!Number.isFinite(req) || req < 1) return setError('Required volunteers must be at least 1.')
    if (!Number.isFinite(max) || max < req) return setError('Maximum volunteers must be greater than or equal to required.')

    const input: OpportunityInput = {
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      category,
      location_id: locationId,
      required_volunteers: req,
      maximum_volunteers: max,
      enable_waitlist: enableWaitlist,
      due_date: type === 'job' ? (dueDate ? new Date(dueDate).toISOString() : null) : null,
      start_time: type === 'duty' ? (startDate ? new Date(startDate).toISOString() : null) : null,
      end_time: type === 'duty' ? (endDate ? new Date(endDate).toISOString() : null) : null,
      estimated_minutes: type === 'job' ? Number(estimated) || null : null,
    }

    if (type === 'duty') {
      if (!startDate || !endDate) return setError('Duties require a start and end time.')
      if (new Date(endDate) <= new Date(startDate)) return setError('End time must be after start time.')
    }
    if (type === 'job' && !dueDate) return setError('Jobs require a due date.')

    onSubmit(input)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium flex items-center gap-2">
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
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-brand-primary"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium text-foreground-muted">Start</Label>
                <Input type="datetime-local" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium text-foreground-muted">End</Label>
                <Input type="datetime-local" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="text-xs" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium text-foreground-muted">Due Date</Label>
                <Input type="datetime-local" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium text-foreground-muted">Estimated Minutes</Label>
                <Input type="number" min={1} value={estimated} onChange={(e) => setEstimated(e.target.value)} className="text-xs" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">Required Volunteers</Label>
              <Input type="number" min={1} value={required} onChange={(e) => setRequired(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-foreground-muted">Maximum Volunteers</Label>
              <Input type="number" min={1} value={maximum} onChange={(e) => setMaximum(e.target.value)} className="text-xs" />
            </div>
          </div>

          <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="pr-4">
              <span className="text-xs font-semibold text-foreground block">Enable Waitlist</span>
              <span className="text-[11px] text-foreground-muted">Offer open spots to a FIFO queue when full.</span>
            </div>
            <Switch checked={enableWaitlist} onCheckedChange={setEnableWaitlist} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} className="text-xs h-9">Cancel</Button>
        <Button type="submit" disabled={submitting} className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9 font-semibold">
          {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Create Opportunity'}
        </Button>
      </div>
    </form>
  )
}