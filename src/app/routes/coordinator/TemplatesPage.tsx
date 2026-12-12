import React, { useState } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { RefreshButton } from '@/components/shared/RefreshButton'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/shared/EmptyState'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { useTemplates, type TemplateInput, type PreviewInstance } from '@/features/coordinator/useTemplates'
import { useLocations } from '@/features/locations/useLocations'
import { useAdminSeasons, useCategoryNames } from '@/features/coordinator/useAdminConfig'
import { formatDate } from '@/lib/utils'
import { Plus, Repeat, Calendar, CheckCircle, AlertCircle, X, Eye } from 'lucide-react'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function emptyForm(categories: string[], locationId: string): TemplateInput {
  return {
    title: '',
    description: '',
    type: 'duty',
    category: categories[0] || '',
    location_id: locationId,
    weekday: 6,
    start_time: '08:00',
    end_time: '10:00',
    due_time: null,
    required_volunteers: 1,
    maximum_volunteers: 1,
    valid_from: new Date().toISOString().slice(0, 10),
    valid_until: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10),
    is_active: true,
  }
}

export function TemplatesPage() {
  const { templates, loading, error, refresh, save, preview, generate } = useTemplates()
  const { locations } = useLocations()
  const categories = useCategoryNames()
  const { seasons } = useAdminSeasons()

  const [editing, setEditing] = useState<TemplateInput | null>(null)
  const [editId, setEditId] = useState<string | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [previewFor, setPreviewFor] = useState<string | null>(null)
  const [previewRange, setPreviewRange] = useState({ start: '', end: '' })
  const [previewData, setPreviewData] = useState<PreviewInstance[] | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [pending, setPending] = useState<'preview' | 'generate' | null>(null)

  const [toast, setToast] = useState<string | null>(null)
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 5000) }

  const openCreate = () => {
    setEditId(undefined)
    setEditing(emptyForm(categories, locations[0]?.id || ''))
    setFormError(null)
  }

  const openEdit = (t: (typeof templates)[number]) => {
    setEditId(t.id)
    setEditing({
      title: t.title,
      description: t.description || '',
      type: t.type,
      category: t.category,
      location_id: t.location_id || locations[0]?.id || '',
      season_id: t.season_id,
      weekday: t.weekday,
      flexible_coverage: t.flexible_coverage,
      start_time: t.start_time || '08:00',
      end_time: t.end_time || '10:00',
      due_time: t.due_time || null,
      required_volunteers: t.required_volunteers,
      maximum_volunteers: t.maximum_volunteers,
      valid_from: t.valid_from,
      valid_until: t.valid_until,
      is_active: t.is_active,
    })
    setFormError(null)
  }

  const handleSave = async () => {
    if (!editing) return
    setSaving(true)
    setFormError(null)
    const res = await save(editing, editId)
    setSaving(false)
    if (res.success) {
      setEditing(null)
      setEditId(undefined)
      showToast(editId ? 'Template updated. Previously generated instances are unchanged.' : 'Template created.')
    } else {
      setFormError(res.error || 'Failed to save template.')
    }
  }

  const openPreview = (id: string) => {
    setPreviewFor(id)
    setPreviewData(null)
    setPreviewError(null)
    const start = new Date().toISOString().slice(0, 10)
    const end = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10)
    setPreviewRange({ start, end })
  }

  const validatePreviewRange = () => {
    const message = !previewRange.start || !previewRange.end
      ? 'Choose both a Generate From and a Generate To date.'
      : previewRange.end < previewRange.start
        ? 'Generate To must be on or after Generate From.'
        : null
    setPreviewError(message)
    return !message
  }

  const runPreview = async () => {
    if (!previewFor || !validatePreviewRange()) return
    setPending('preview')
    const res = await preview(previewFor, previewRange.start, previewRange.end)
    setPending(null)
    if (res.success) setPreviewData(res.instances || [])
    else setPreviewError(res.error || 'Could not preview this date range. Please try again.')
  }

  const runGenerate = async () => {
    if (!previewFor || !validatePreviewRange()) return
    setPending('generate')
    const res = await generate(previewFor, previewRange.start, previewRange.end)
    setPending(null)
    if (res.success) {
      showToast(`Published ${res.generated ?? 0} dates. Skipped ${res.skipped ?? 0} already published dates.`)
      setPreviewFor(null)
      setPreviewData(null)
    } else {
      setPreviewError(res.error || 'Could not generate duties for this date range. Please try again.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recurring Duty Templates"
        subtitle="Define weekly recurring schedules, preview dated instances, then batch-generate idempotently"
        action={
          <div className="flex gap-2">
            <RefreshButton onClick={refresh} />
            <Button size="sm" onClick={openCreate} className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9 cursor-pointer">
              <Plus className="w-3.5 h-3.5 mr-1" /> Create Template
            </Button>
          </div>
        }
      />

      {toast && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" /><span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>Could not load templates: {error}</span></span>
          <RefreshButton onClick={refresh} variant="ghost" size="sm" className="shrink-0" aria-label="Retry loading templates" />
        </div>
      )}

      {loading ? (
        <FootballLoader />
      ) : templates.length === 0 ? (
        <EmptyState icon={Repeat} title="No recurring templates yet" description="Create a template to generate weekly duties and jobs in bulk." action={<Button onClick={openCreate} className="bg-brand-primary text-white text-xs">Create Template</Button>} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <Card key={tpl.id} className="bg-surface border-border shadow-xs flex flex-col justify-between">
              <div className="p-4 pb-2 space-y-1">
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" className="uppercase text-[10px] font-bold">{tpl.type}</Badge>
                  <span className="text-[11px] font-medium text-foreground-muted">{tpl.category}</span>
                </div>
                <h3 className="font-semibold text-sm text-foreground">{tpl.title}</h3>
              </div>
              <div className="p-4 pt-1 space-y-3">
                <div className="text-xs text-foreground-muted space-y-1 bg-surface-hover p-2.5 rounded border border-border-muted">
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-primary" />
                    Every {WEEKDAYS[tpl.weekday]} · {tpl.type === 'duty' ? `${tpl.start_time?.slice(0, 5)}–${tpl.end_time?.slice(0, 5)}` : `Due ${tpl.due_time?.slice(0, 5) || '17:00'}`}
                  </p>
                  <p>Location: {tpl.location?.name || '—'}</p>
                  <p>{tpl.required_volunteers} required (max {tpl.maximum_volunteers}){tpl.flexible_coverage ? ' per half-hour' : ''}</p>
                  <p>Valid: {formatDate(tpl.valid_from)} – {formatDate(tpl.valid_until)}</p>
                </div>
                <div className="flex gap-2 pt-1 border-t border-border">
                  <Button variant="outline" size="sm" className="flex-1 text-xs h-8 cursor-pointer" onClick={() => openEdit(tpl)}>Edit</Button>
                  <Button variant="outline" size="sm" className="flex-1 text-xs h-8 cursor-pointer" onClick={() => openPreview(tpl.id)}>
                    <Eye className="w-3 h-3 mr-1" /> Preview
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4" onClick={() => setEditing(null)}>
          <div className="w-full max-w-lg bg-surface border border-border rounded-xl shadow-lg p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={editId ? 'Edit template' : 'Create template'}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">{editId ? 'Edit Template' : 'Create Template'}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close" className="dialog-close-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            {formError && (
              <div role="alert" className="p-2.5 bg-error-bg border border-error-border rounded text-error text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /><span>{formError}</span>
              </div>
            )}

            <div className="space-y-1">
              <span className="text-xs font-medium text-foreground-muted">Title</span>
              <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="text-xs" placeholder="e.g. Saturday Canteen Staffing" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Type</span>
                <Select value={editing.type} onValueChange={(v) => setEditing({ ...editing, type: v as 'job' | 'duty' })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="duty">Duty</SelectItem><SelectItem value="job">Job</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Weekday</span>
                <Select value={String(editing.weekday)} onValueChange={(v) => setEditing({ ...editing, weekday: Number(v) })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{WEEKDAYS.map((d, i) => <SelectItem key={i} value={String(i)}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Category</span>
                <Select value={editing.category} onValueChange={(v) => setEditing({ ...editing, category: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Location</span>
                <Select value={editing.location_id} onValueChange={(v) => setEditing({ ...editing, location_id: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            {editing.type === 'duty' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-xs font-medium text-foreground-muted">Start Time</span>
                  <Input type="time" aria-label="Start Time" value={editing.start_time || ''} onChange={(e) => setEditing({ ...editing, start_time: e.target.value })} className="text-xs" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-medium text-foreground-muted">End Time</span>
                  <Input type="time" aria-label="End Time" value={editing.end_time || ''} onChange={(e) => setEditing({ ...editing, end_time: e.target.value })} className="text-xs" />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Due Time</span>
                <Input type="time" value={editing.due_time || '17:00'} onChange={(e) => setEditing({ ...editing, due_time: e.target.value })} className="text-xs" />
              </div>
            )}

            {editing.type === 'duty' && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs">Let volunteers choose coverage in half-hours</span>
                <Switch aria-label="Flexible match-day coverage" checked={editing.flexible_coverage ?? false}
                  onCheckedChange={(checked) => setEditing({ ...editing, flexible_coverage: checked })} />
              </div>
            )}
            {seasons.length > 0 && (
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Season</span>
                <Select value={editing.season_id ?? 'none'} onValueChange={(value) => setEditing({ ...editing, season_id: value === 'none' ? null : value })}>
                  <SelectTrigger aria-label="Season" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No season</SelectItem>
                    {seasons.map((season) => <SelectItem key={season.id} value={season.id}>{season.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">{editing.flexible_coverage && editing.type === 'duty' ? 'Required per half-hour' : 'Required'}</span>
                <Input type="number" min={1} value={editing.required_volunteers} onChange={(e) => setEditing({ ...editing, required_volunteers: Number(e.target.value) })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Maximum</span>
                <Input type="number" min={1} value={editing.maximum_volunteers} onChange={(e) => setEditing({ ...editing, maximum_volunteers: Number(e.target.value) })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Valid From</span>
                <Input type="date" value={editing.valid_from} onChange={(e) => setEditing({ ...editing, valid_from: e.target.value })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Valid Until</span>
                <Input type="date" value={editing.valid_until} onChange={(e) => setEditing({ ...editing, valid_until: e.target.value })} className="text-xs" />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" onClick={() => setEditing(null)} className="text-xs cursor-pointer">Cancel</Button>
              <Button size="sm" onClick={handleSave} loading={saving} className="bg-brand-primary hover:bg-brand-light text-white text-xs cursor-pointer">
                {saving ? 'Saving...' : 'Save Template'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Preview + Generate modal */}
      {previewFor && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4" onClick={() => setPreviewFor(null)}>
          <div className="w-full max-w-lg bg-surface border border-border rounded-xl shadow-lg p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Preview and generate duties">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Preview & Generate Duties</h3>
              <button type="button" onClick={() => setPreviewFor(null)} aria-label="Close" className="dialog-close-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Generate From</span>
                <Input type="date" aria-label="Generate From" disabled={pending !== null} value={previewRange.start} onChange={(e) => {
                  setPreviewRange({ ...previewRange, start: e.target.value })
                  setPreviewData(null)
                  setPreviewError(null)
                }} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Generate To</span>
                <Input type="date" aria-label="Generate To" disabled={pending !== null} value={previewRange.end} onChange={(e) => {
                  setPreviewRange({ ...previewRange, end: e.target.value })
                  setPreviewData(null)
                  setPreviewError(null)
                }} className="text-xs" />
              </div>
            </div>

            {previewError && <p role="alert" className="text-xs text-error">{previewError}</p>}

            <Button variant="outline" size="sm" onClick={runPreview} loading={pending === 'preview'} disabled={pending !== null} className="w-full text-xs cursor-pointer">
              {pending !== 'preview' && <Eye className="w-3.5 h-3.5 mr-1.5" />} {pending === 'preview' ? 'Working...' : 'Preview Instances'}
            </Button>

            {previewData && (
              <div className="space-y-2">
                {previewData.length === 0 ? (
                  <p className="text-xs text-foreground-muted">No dates in this range match the template's weekday and validity window.</p>
                ) : (
                  <ul className="space-y-1.5 max-h-64 overflow-y-auto">
                    {previewData.map((inst) => (
                      <li key={inst.date} className="flex items-center justify-between p-2 rounded bg-surface-hover border border-border text-xs">
                        <span className="font-medium text-foreground">{formatDate(inst.date)}</span>
                        {inst.already_exists ? (
                          <span className="px-2 py-0.5 rounded bg-surface-muted text-foreground-muted border border-border-muted text-[10px] font-semibold">Already exists (skip)</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-success-bg text-success border border-success-border text-[10px] font-semibold">Will generate</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" onClick={() => setPreviewFor(null)} className="text-xs cursor-pointer">Close</Button>
              <Button size="sm" onClick={runGenerate} loading={pending === 'generate'} disabled={pending !== null} className="bg-brand-primary hover:bg-brand-light text-white text-xs cursor-pointer">
                <Repeat className="w-3 h-3 mr-1" /> Generate Duties
              </Button>
            </div>
            <p className="text-[11px] text-foreground-muted">
              Generation is idempotent — running it again never creates duplicates. Existing instances remain independently editable and are not rewritten by template changes.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
