import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useState, useMemo } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { SearchBar } from '@/components/shared/SearchBar';
import { FilterChips } from '@/components/shared/FilterChips';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { FootballLoader } from '@/components/shared/FootballLoader';
import { EmptyState } from '@/components/shared/EmptyState';
import { useCoordinatorOpportunities } from '@/features/coordinator/useCoordinatorOpportunities';
import { formatDate } from '@/lib/utils';
import { buildCsv } from '@/lib/business-rules';
import { Plus, Download, ArrowRight, ClipboardList } from 'lucide-react';
import { Link } from 'react-router';

export function OpportunityListPage() {
  const { opportunities, loading, error, attendance, attendanceUnavailable, refresh } = useCoordinatorOpportunities(true);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
  const [selectedType, setSelectedType] = useState<string[]>([]);

  const filtered = useMemo(() => {
    return opportunities.filter((opp) => {
      if (search && !opp.title.toLowerCase().includes(search.toLowerCase()) && !opp.category.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (selectedStatus.length > 0 && !selectedStatus.includes(opp.status)) {
        return false;
      }
      if (selectedType.length > 0 && !selectedType.includes(opp.type)) {
        return false;
      }
      return true;
    });
  }, [opportunities, search, selectedStatus, selectedType]);

  const handleExportCSV = () => {
    const headers = ['Title', 'Type', 'Category', 'Date', 'Location', 'Filled', 'Required', 'Maximum', 'Status'];
    const rows = filtered.map((o) => [
      o.title,
      o.type,
      o.category,
      o.start_time || o.due_date || '',
      o.location?.name || '',
      o.filled_count,
      o.required_volunteers,
      o.maximum_volunteers,
      o.status,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + encodeURI(buildCsv(headers, rows));
    const link = document.createElement('a');
    link.setAttribute('href', csvContent);
    link.setAttribute('download', `figtree_fc_opportunities_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities & Duty Roster"
        subtitle="Create, configure and monitor all match-day duties and club tasks"
        action={
          <div className="flex items-center gap-2">
            <Button onClick={handleExportCSV} variant="outline" size="sm" className="text-xs h-9">
              <Download className="w-3.5 h-3.5 mr-1.5" /> Export CSV
            </Button>
            <Button asChild size="sm" className="bg-brand-primary hover:bg-brand-light text-white text-xs h-9">
              <Link to="/coordinator/opportunities/new">
                <Plus className="w-3.5 h-3.5 mr-1" /> New Opportunity
              </Link>
            </Button>
          </div>
        }
      />

      <ErrorDialog message={error ? "Could not load opportunities." : null} retry={refresh} />

      <div className="bg-surface p-4 rounded-xl border border-border shadow-xs space-y-3">
        <SearchBar value={search} onChange={setSearch} placeholder="Filter by title, duty or category..." />

        <div className="flex flex-wrap gap-4 pt-1">
          <FilterChips
            label="Status"
            options={[
              { value: 'open', label: 'Open' },
              { value: 'full', label: 'Full' },
              { value: 'completed', label: 'Completed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            selected={selectedStatus}
            onChange={setSelectedStatus}
          />

          <FilterChips
            label="Type"
            options={[
              { value: 'duty', label: 'Duty' },
              { value: 'job', label: 'Job' },
            ]}
            selected={selectedType}
            onChange={setSelectedType}
          />
        </div>
      </div>

      <Card className="bg-surface border-border overflow-hidden shadow-xs">
        {loading ? (
          <FootballLoader />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No opportunities"
            description="Create your first duty or job, or adjust your filters."
            action={
              <Button asChild size="sm" className="bg-brand-primary text-white text-xs">
                <Link to="/coordinator/opportunities/new">Create Opportunity</Link>
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Title</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Date / Window</th>
                  <th className="p-3">Venue</th>
                  <th className="p-3">Staffing Ratio</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((opp) => (
                  <tr key={opp.id} className="hover:bg-surface-hover transition-colors">
                    <td className="p-3 font-semibold text-foreground">{opp.title}</td>
                    <td className="p-3">
                      <Badge variant="secondary" className="uppercase text-[10px] font-bold">
                        {opp.type}
                      </Badge>
                    </td>
                    <td className="p-3 text-foreground-muted">{opp.category}</td>
                    <td className="p-3 text-foreground-muted">
                      {opp.start_time ? formatDate(opp.start_time) : opp.due_date ? formatDate(opp.due_date) : 'TBD'}
                    </td>
                    <td className="p-3 text-foreground-muted truncate">{opp.location?.name}</td>
                    <td className="p-3">
                      <span className={`font-medium ${opp.is_understaffed ? 'text-warning' : 'text-success'}`}>
                        {opp.filled_count} / {opp.required_volunteers}
                      </span>
                    </td>
                    <td className="p-3">
                      <StatusBadge status={opp.status === 'open' && opp.is_understaffed ? 'understaffed' : opp.status} />
                      {opp.status === 'completed' && (
                        <div className="mt-1 min-w-28 space-y-0.5 text-[11px] text-foreground-muted">
                          {attendance[opp.id] ? (
                            <>
                              <p>{attendance[opp.id].attended} attended · {attendance[opp.id].no_show} no-show</p>
                              {attendance[opp.id].pending > 0 && <p className="font-medium text-warning">{attendance[opp.id].pending} pending review</p>}
                              {attendance[opp.id].previously_credited > 0 && <p>{attendance[opp.id].previously_credited} previously credited</p>}
                            </>
                          ) : <p>{attendanceUnavailable ? 'Attendance unavailable' : 'No attendance records'}</p>}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <Button asChild size="sm" variant="ghost" className="text-xs h-7">
                        <Link to={`/coordinator/opportunities/${opp.id}`}>
                          Manage <ArrowRight className="w-3 h-3 ml-1" />
                        </Link>
                      </Button>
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
