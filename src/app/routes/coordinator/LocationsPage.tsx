import React, { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { CardSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { useAdminLocations } from '@/features/coordinator/useAdminConfig';
import type { Location } from '@/types';
import { Plus, MapPin, CheckCircle, AlertCircle, X } from 'lucide-react';

export function LocationsPage() {
  const { locations, loading, error, canEdit, save } = useAdminLocations();
  const [editing, setEditing] = useState<Location | 'new' | null>(null);
  const [form, setForm] = useState({ name: '', description: '', is_active: true });
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setForm({ name: '', description: '', is_active: true });
    setFormError(null);
    setEditing('new');
  };
  const openEdit = (loc: Location) => {
    setForm({ name: loc.name, description: loc.description || '', is_active: loc.is_active });
    setFormError(null);
    setEditing(loc);
  };
  const handleSave = async () => {
    if (!form.name.trim()) return setFormError('Name is required.');
    setSaving(true);
    const payload = editing === 'new' ? form : { ...form, id: (editing as Location).id };
    const res = await save(payload);
    setSaving(false);
    if (res.success) {
      setToast('Location saved.');
      setEditing(null);
      setTimeout(() => setToast(null), 3000);
    } else {
      setFormError(res.error || 'Failed to save.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Club Grounds & Facilities"
        subtitle="Manage official game-day pitches, canteens and equipment sheds"
        action={canEdit ? (
          <Button size="sm" className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9" onClick={openNew}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Add Venue
          </Button>
        ) : undefined}
      />

      {!canEdit && (
        <div className="p-3 bg-info-bg border border-info-border rounded-lg text-info text-xs font-medium">
          You can view venues. Only administrators can add or edit them.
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
              <h3 className="text-sm font-semibold">{editing === 'new' ? 'Add Venue' : 'Edit Venue'}</h3>
              <button onClick={() => setEditing(null)} className="text-foreground-muted hover:text-foreground cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {formError && <p className="text-xs text-error">{formError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Name</span>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="text-xs" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground-muted">Description</span>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="text-xs" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" className="text-xs h-8" onClick={() => setEditing(null)}>Cancel</Button>
              <Button size="sm" className="bg-brand-primary text-white text-xs h-8" disabled={saving} onClick={handleSave}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Card className="bg-surface border-border overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-4 space-y-2"><CardSkeleton /><CardSkeleton /></div>
        ) : locations.length === 0 ? (
          <EmptyState icon={MapPin} title="No venues" description="Add the club's grounds and facilities." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Location Name</th>
                  <th className="p-3">Description</th>
                  <th className="p-3">Status</th>
                  {canEdit && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {locations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-surface-hover">
                    <td className="p-3 font-semibold text-foreground flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-brand-primary" /> {loc.name}
                    </td>
                    <td className="p-3 text-foreground-muted">{loc.description || '—'}</td>
                    <td className="p-3">
                      <Badge variant={loc.is_active ? 'success' : 'secondary'} className="text-[10px]">
                        {loc.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    {canEdit && (
                      <td className="p-3 text-right">
                        <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => openEdit(loc)}>Edit</Button>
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