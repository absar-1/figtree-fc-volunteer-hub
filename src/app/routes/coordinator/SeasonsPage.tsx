import React, { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FootballLoader } from '@/components/shared/FootballLoader';
import { EmptyState } from '@/components/shared/EmptyState';
import { useAdminSeasons } from '@/features/coordinator/useAdminConfig';
import type { Season } from '@/types';
import { Plus, Calendar, CheckCircle, AlertCircle, X } from 'lucide-react';

const STATUSES: Season['status'][] = ['upcoming', 'active', 'archived'];

export function SeasonsPage() {
  const { seasons, loading, error, canEdit, save } = useAdminSeasons();
  const [editing, setEditing] = useState<Season | 'new' | null>(null);
  const [form, setForm] = useState<{ name: string; start_date: string; end_date: string; status: Season['status'] }>({
    name: '', start_date: '', end_date: '', status: 'upcoming',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setForm({ name: '', start_date: '', end_date: '', status: 'upcoming' });
    setFormError(null);
    setEditing('new');
  };
  const openEdit = (s: Season) => {
    setForm({ name: s.name, start_date: s.start_date, end_date: s.end_date, status: s.status });
    setFormError(null);
    setEditing(s);
  };
  const handleSave = async () => {
    if (!form.name.trim()) return setFormError('Name is required.');
    if (!form.start_date || !form.end_date) return setFormError('Start and end dates are required.');
    setFormError(null);
    setSaving(true);
    const payload = editing === 'new' ? form : { ...form, id: (editing as Season).id };
    const res = await save(payload);
    setSaving(false);
    if (res.success) {
      setToast('Season saved.');
      setEditing(null);
      setTimeout(() => setToast(null), 3000);
    } else {
      setFormError(res.error || 'Failed to save.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Seasons & Competition Calendars"
        subtitle="Configure seasonal schedules and active club timeframes"
        action={canEdit ? (
          <Button size="sm" className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9" onClick={openNew}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Add Season
          </Button>
        ) : undefined}
      />

      {!canEdit && (
        <div className="p-3 bg-info-bg border border-info-border rounded-lg text-info text-xs font-medium">
          You can view seasons. Only administrators can add or edit them.
        </div>
      )}
      {toast && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4" /> {toast}
        </div>
      )}
      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {editing && (
        <Card className="bg-surface border-border shadow-xs">
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{editing === 'new' ? 'Add Season' : 'Edit Season'}</h3>
              <button onClick={() => setEditing(null)} className="text-foreground-muted hover:text-foreground cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Name</span>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Status</span>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Season['status'] })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => <SelectItem key={s} value={s} className="text-xs capitalize">{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Start Date</span>
                <Input type="date" aria-label="Start Date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">End Date</span>
                <Input type="date" aria-label="End Date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="text-xs" />
              </div>
            </div>
            {formError && <p role="alert" className="text-xs text-error">{formError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" className="text-xs h-8" onClick={() => setEditing(null)}>Cancel</Button>
              <Button size="sm" className="bg-brand-primary text-white text-xs h-8" loading={saving} onClick={handleSave}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Card className="bg-surface border-border overflow-hidden shadow-xs">
        {loading ? (
          <FootballLoader />
        ) : seasons.length === 0 ? (
          <EmptyState icon={Calendar} title="No seasons" description="Add the club's competition seasons." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Season</th>
                  <th className="p-3">Start Date</th>
                  <th className="p-3">End Date</th>
                  <th className="p-3">Status</th>
                  {canEdit && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {seasons.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-hover">
                    <td className="p-3 font-semibold text-foreground flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-brand-primary" /> {s.name}
                    </td>
                    <td className="p-3 text-foreground-muted">{s.start_date}</td>
                    <td className="p-3 text-foreground-muted">{s.end_date}</td>
                    <td className="p-3">
                      <Badge variant={s.status === 'active' ? 'success' : 'secondary'} className="text-[10px] capitalize">{s.status}</Badge>
                    </td>
                    {canEdit && (
                      <td className="p-3 text-right">
                        <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => openEdit(s)}>Edit</Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
