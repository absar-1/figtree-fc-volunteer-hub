import React, { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchBar } from '@/components/shared/SearchBar';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CardSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { useCoordinatorVolunteers } from '@/features/coordinator/useCoordinatorVolunteers';
import { Users } from 'lucide-react';

export function VolunteerListPage() {
  const { volunteers, loading, error } = useCoordinatorVolunteers();
  const [search, setSearch] = useState('');

  const filtered = volunteers.filter((v) =>
    v.full_name.toLowerCase().includes(search.toLowerCase()) ||
    v.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volunteer Directory"
        subtitle="Registered club volunteers, self-declared interests and recognition settings"
      />

      {error && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs font-medium">
          Could not load volunteers: {error}
        </div>
      )}

      <div className="bg-surface p-4 rounded-xl border border-border shadow-xs">
        <SearchBar value={search} onChange={setSearch} placeholder="Search volunteers by name or email..." />
      </div>

      <Card className="bg-surface border-border overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-4 space-y-2"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={Users} title="No volunteers" description="No registered volunteers match your search." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Volunteer</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Preferred Areas</th>
                  <th className="p-3">Completed</th>
                  <th className="p-3">Leaderboard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((v) => (
                  <tr key={v.id} className="hover:bg-surface-hover">
                    <td className="p-3 font-semibold text-foreground">{v.full_name}</td>
                    <td className="p-3 text-foreground-muted">{v.email}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {v.interests.length === 0 ? (
                          <span className="text-foreground-subtle text-[11px]">None set</span>
                        ) : (
                          v.interests.map((i) => (
                            <Badge key={i} variant="secondary" className="text-[10px]">{i}</Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-foreground-muted">{v.completed_shifts}</td>
                    <td className="p-3">
                      {v.show_on_leaderboard ? (
                        <Badge variant="success" className="text-[10px]">Opted In</Badge>
                      ) : (
                        <span className="text-foreground-muted text-[11px]">Private</span>
                      )}
                    </td>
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