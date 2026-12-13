import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useState } from 'react';
import { useParams, Link } from 'react-router';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { CapacityIndicator } from '@/components/shared/CapacityIndicator';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FootballLoader } from '@/components/shared/FootballLoader';
import { useCoordinatorOpportunities } from '@/features/coordinator/useCoordinatorOpportunities';
import { useRoster } from '@/features/coordinator/useRoster';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { formatDate, formatTimeRange } from '@/lib/utils';
import { buildCsv } from '@/lib/business-rules';
import { ArrowLeft, UserX, CheckCircle, Pencil, XCircle, CheckCheck } from 'lucide-react';
import { useEffect } from 'react';

export function CoordinatorOpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { opportunities, loading, error: loadError, setStatus, refresh: refreshOpportunity } = useCoordinatorOpportunities();
  const {
    claims, loading: rosterLoading, error: rosterError, attendanceHistory, historyUnavailable,
    removeClaim, recordAttendance, refresh: refreshRoster,
  } = useRoster(id);
  const opportunity = opportunities.find((o) => o.id === id);

  const [removeClaimId, setRemoveClaimId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'complete' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [waitlistCount, setWaitlistCount] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  const [volunteers, setVolunteers] = useState<{ id: string; full_name: string }[]>([]);
  const [selectedVolunteer, setSelectedVolunteer] = useState('');
  const [badgeAction, setBadgeAction] = useState<'verify' | 'remove' | null>(null);

  useEffect(() => {
    if (!opportunity?.requires_approval || !isSupabaseConfigured) return;
    let active = true;
    void supabase.from('profiles').select('id, full_name').eq('role', 'volunteer').order('full_name').then(({ data, error }) => {
      if (!active) return;
      if (error) setErrorMessage('Could not load volunteers for this duty.');
      else setVolunteers(data ?? []);
    });
    return () => { active = false; };
  }, [opportunity?.requires_approval]);

  useEffect(() => {
    if (!isSupabaseConfigured || !id) return;
    supabase
      .from('waitlist_entries')
      .select('id', { count: 'exact', head: true })
      .eq('opportunity_id', id)
      .eq('status', 'waiting')
      .then(({ count }) => setWaitlistCount(count || 0));
  }, [id, loading]);

  if (loading) {
    return <div className="max-w-3xl mx-auto"><FootballLoader /></div>;
  }

  if (!opportunity) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/coordinator/opportunities"><ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities</Link>
        </Button>
        <ErrorDialog message={loadError ? 'Could not load the opportunity.' : 'This opportunity does not exist or may have been removed.'}
          retry={loadError ? refreshOpportunity : undefined} />
      </div>
    );
  }

  const rosterClaims = claims.filter((c) => c.status !== 'cancelled');
  const canRecordAttendance = opportunity.status === 'completed' &&
    (opportunity.type === 'job' || Date.parse(opportunity.end_time ?? '') <= Date.now());
  const attendanceLabels = { attended: 'Attended', no_show: 'No show', legacy_credit: 'Previously credited' } as const;
  const saveAttendance = async (claimId: string, attendance: 'attended' | 'no_show') => {
    setActionLoading(true);
    setErrorMessage(null);
    try {
      setErrorMessage(await recordAttendance(claimId, attendance));
    } catch {
      setErrorMessage('Could not save attendance. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };
  const isClosed = opportunity.status === 'cancelled' || opportunity.status === 'completed';
  const canComplete = opportunity.type === 'job' || Date.parse(opportunity.end_time ?? '') <= Date.now();
  const exportRoster = () => {
    const csv = buildCsv(
      ['Opportunity', 'Date and time', 'Location', 'Volunteer', 'Status', 'Attendance'],
      claims.map((claim) => [
        opportunity.title,
        opportunity.start_time && opportunity.end_time
          ? `${formatDate(opportunity.start_time)} ${formatTimeRange(opportunity.start_time, opportunity.end_time)}`
          : opportunity.due_date ? formatDate(opportunity.due_date) : '',
        opportunity.location?.name ?? '',
        claim.volunteer_name,
        claim.status,
        claim.attendance ? attendanceLabels[claim.attendance] : '',
      ]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'figtree-fc-roster.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRemoveConfirm = async () => {
    if (!removeClaimId) return;
    const res = await removeClaim(removeClaimId);
    if (res.success) {
      setToast('Volunteer removed from this roster. An email notification has been queued.');
      setTimeout(() => setToast(null), 4000);
    } else {
      setErrorMessage(res.error || 'Failed to remove volunteer.');

    }
    setRemoveClaimId(null);
  };

  const handleStatusConfirm = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    const nextStatus = confirmAction === 'cancel' ? 'cancelled' : 'completed';
    const res = await setStatus(opportunity.id, nextStatus);
    setActionLoading(false);
    if (res.success) {
      setToast(confirmAction === 'cancel' ? 'Opportunity cancelled.' : 'Opportunity marked completed.');
      setTimeout(() => setToast(null), 4000);
    } else {
      setErrorMessage(res.error || 'Failed to update status.');

    }
    setConfirmAction(null);
  };

  const updateEligibility = async (action: 'approve' | 'revoke' | 'assign' | 'verify' | 'remove') => {
    if (!selectedVolunteer) return;
    setActionLoading(true);
    setToast(null);
    setErrorMessage(null);
    const args = { p_opportunity_id: opportunity.id, p_volunteer_id: selectedVolunteer };
    const rpc = supabase.rpc.bind(supabase) as any;
    const requests = {
      assign: ['assign_restricted_duty', args],
      approve: ['set_duty_eligibility', { ...args, p_approved: true }],
      revoke: ['set_duty_eligibility', { ...args, p_approved: false }],
      verify: ['set_volunteer_training_badge', { ...args, p_verified: true }],
      remove: ['set_volunteer_training_badge', { ...args, p_verified: false }],
    } as const;
    const [name, params] = requests[action];
    const { data, error } = await rpc(name, params);
    setActionLoading(false);
    if (error || !data?.success) {
      setErrorMessage(data?.error || 'The duty roster could not be updated.');
      return;
    }
    setToast({
      assign: 'Volunteer assigned.',
      approve: 'Volunteer approved for this Duty.',
      revoke: 'Individual Duty approval revoked.',
      verify: 'Training badge verified.',
      remove: 'Training badge revoked.',
    }[action]);
    if (action === 'assign') await Promise.all([refreshRoster(), refreshOpportunity()]);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/coordinator/opportunities">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities
          </Link>
        </Button>
      </div>

      <PageHeader
        title={opportunity.title}
        subtitle={`${opportunity.type.toUpperCase()} · ${opportunity.category} · ${opportunity.location?.name}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={rosterLoading || !!rosterError} onClick={exportRoster}>
              Export roster CSV
            </Button>
            <Button asChild variant="outline" size="sm" className="text-xs h-8">
              <Link to={`/coordinator/opportunities/${opportunity.id}/edit`}>
                <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
              </Link>
            </Button>
            {!isClosed && (
              <>
                {canComplete && <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-8"
                  disabled={actionLoading}
                  onClick={() => setConfirmAction('complete')}
                >
                  <CheckCheck className="w-3.5 h-3.5 mr-1.5" /> Complete
                </Button>}
                <Button
                  variant="destructive"
                  size="sm"
                  className="text-xs h-8"
                  disabled={actionLoading}
                  onClick={() => setConfirmAction('cancel')}
                >
                  <XCircle className="w-3.5 h-3.5 mr-1.5" /> Cancel
                </Button>
              </>
            )}
          </div>
        }
      />

      {toast && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      <ErrorDialog message={errorMessage} onDismiss={() => setErrorMessage(null)} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-surface border-border shadow-xs md:col-span-2">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">Duty Specifications</CardTitle>
              <StatusBadge status={opportunity.status === 'open' && opportunity.is_understaffed ? 'understaffed' : opportunity.status} />
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-4 text-xs">
            <p className="text-foreground leading-relaxed whitespace-pre-line">{opportunity.description || 'No description provided.'}</p>
            <div className="grid grid-cols-2 gap-3 p-3 bg-surface-hover rounded border border-border-muted">
              <div>
                <span className="text-foreground-muted block">Date</span>
                <span className="font-semibold text-foreground">
                  {opportunity.start_time ? formatDate(opportunity.start_time) : opportunity.due_date ? formatDate(opportunity.due_date) : 'TBD'}
                </span>
              </div>
              <div>
                <span className="text-foreground-muted block">Time</span>
                <span className="font-semibold text-foreground">
                  {opportunity.start_time && opportunity.end_time ? formatTimeRange(opportunity.start_time, opportunity.end_time) : `${opportunity.estimated_minutes || 0}m est.`}
                </span>
              </div>
              <div>
                <span className="text-foreground-muted block">Category</span>
                <span className="font-semibold text-foreground">{opportunity.category}</span>
              </div>
              <div>
                <span className="text-foreground-muted block">Venue</span>
                <span className="font-semibold text-foreground truncate">{opportunity.location?.name}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-surface border-border shadow-xs">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-sm font-semibold">Staffing Health</CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3">
            <CapacityIndicator filled={opportunity.filled_count} required={opportunity.required_volunteers} maximum={opportunity.maximum_volunteers} />
            <p className="text-[11px] text-foreground-muted">
              Target minimum: <strong>{opportunity.required_volunteers}</strong> volunteers. Maximum cap: <strong>{opportunity.maximum_volunteers}</strong>.
            </p>
            {opportunity.enable_waitlist && (
              <p className="text-[11px] text-info font-medium">{waitlistCount} on waitlist</p>
            )}
          </CardContent>
        </Card>
      </div>

      {actionLoading && <FootballLoader label="Updating the roster…" className="py-4" />}
      {opportunity.requires_approval && !isClosed && (
        <Card className="bg-surface border-border shadow-xs">
          <CardHeader>
            <CardTitle className="text-sm">Restricted opportunity eligibility</CardTitle>
            <CardDescription>Confirm a volunteer’s eligibility before assigning them or allowing them to claim.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild size="sm" variant="outline">
              <Link to={`/coordinator/skill-badges?opportunity=${opportunity.id}`}>Review applications</Link>
            </Button>
            <label className="block space-y-1 text-sm">
              <span>Volunteer</span>
              <select className="block w-full max-w-sm rounded-md border border-border bg-surface p-2"
                value={selectedVolunteer} onChange={(event) => setSelectedVolunteer(event.target.value)}>
                <option value="">Select a volunteer</option>
                {volunteers.map((volunteer) => <option key={volunteer.id} value={volunteer.id}>{volunteer.full_name}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={actionLoading || !selectedVolunteer} onClick={() => void updateEligibility('approve')}>Approve</Button>
              <Button size="sm" variant="outline" disabled={actionLoading || !selectedVolunteer} onClick={() => void updateEligibility('assign')}>Assign approved volunteer</Button>
              <Button size="sm" variant="outline" disabled={actionLoading || !selectedVolunteer} onClick={() => void updateEligibility('revoke')}>Revoke approval</Button>
            </div>
            {opportunity.required_badge && (
              <div className="border-t border-border pt-3 space-y-2">
                <p className="text-sm">Required badge: <strong>{opportunity.required_badge_name ?? opportunity.required_badge}</strong>. Badge verification and opportunity approval are separate decisions.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={actionLoading || !selectedVolunteer}
                    onClick={() => setBadgeAction('verify')}>Verify badge</Button>
                  <Button size="sm" variant="outline" disabled={actionLoading || !selectedVolunteer}
                    onClick={() => setBadgeAction('remove')}>Revoke badge</Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <ConfirmDialog open={badgeAction !== null} onOpenChange={(open) => { if (!open) setBadgeAction(null); }}
        title={badgeAction === 'verify' ? 'Verify volunteer training' : 'Revoke training badge'}
        description={`Update the verified badge record for ${volunteers.find((volunteer) => volunteer.id === selectedVolunteer)?.full_name ?? 'the selected volunteer'} for ${opportunity.required_badge_name ?? opportunity.required_badge ?? 'this badge'}?`}
        confirmLabel="Confirm badge change"
        onConfirm={async () => {
          if (badgeAction) await updateEligibility(badgeAction);
        }}
      />
      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">Roster ({rosterClaims.length})</CardTitle>
            <CardDescription className="text-xs">
              {opportunity.status === 'cancelled'
                ? 'This opportunity was cancelled. No attendance is required.'
                : 'Record attendance after completion. The 90-day history counts reviewed bookings by volunteer.'}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {rosterLoading ? (
            <div className="p-4"><FootballLoader /></div>
          ) : rosterError ? (
            <ErrorDialog message="Could not load the roster." retry={refreshRoster} />
          ) : rosterClaims.length === 0 ? (
            <div className="p-8 text-center text-xs text-foreground-muted">No volunteers have claimed this position yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted text-foreground-muted border-b border-border font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3">Volunteer</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Claimed Date</th>
                    <th className="p-3">Status / Attendance</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rosterClaims.map((claim) => (
                    <tr key={claim.id} className="hover:bg-surface-hover">
                      <td className="p-3">
                        <p className="font-semibold text-foreground">{claim.volunteer_name}</p>
                        <p className={`mt-1 text-[11px] ${attendanceHistory[claim.volunteer_id]?.no_show ? 'font-medium text-error' : 'text-foreground-muted'}`}>
                          {attendanceHistory[claim.volunteer_id]
                            ? `Last 90 days: ${attendanceHistory[claim.volunteer_id].attended} attended · ${attendanceHistory[claim.volunteer_id].no_show} no-show`
                            : historyUnavailable ? 'Attendance history unavailable' : 'No reviewed bookings in the last 90 days'}
                        </p>
                      </td>
                      <td className="p-3 text-foreground-muted">{claim.volunteer_email || '—'}</td>
                      <td className="p-3 text-foreground-muted">{formatDate(claim.claimed_at)}</td>
                      <td className="p-3">
                        <Badge variant={claim.attendance === 'no_show' ? 'error' : claim.status === 'active' || claim.attendance === 'attended' ? 'success' : 'outline'} className="text-[10px]">
                          {claim.status === 'active' ? 'Active' : claim.attendance ? attendanceLabels[claim.attendance] : 'Attendance pending'}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        {claim.status === 'active' ? <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs text-error hover:bg-error-bg hover:text-error h-7"
                          onClick={() => setRemoveClaimId(claim.id)}
                        >
                          <UserX className="w-3.5 h-3.5 mr-1" /> Remove
                        </Button> : canRecordAttendance && (
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button size="sm" variant="outline" disabled={actionLoading || claim.attendance === 'attended'}
                              onClick={() => void saveAttendance(claim.id, 'attended')}>Mark attended</Button>
                            <Button size="sm" variant="outline" disabled={actionLoading || claim.attendance === 'no_show'}
                              onClick={() => void saveAttendance(claim.id, 'no_show')}>Mark no show</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!removeClaimId}
        onOpenChange={(open) => !open && setRemoveClaimId(null)}
        title="Remove Volunteer"
        description="Are you sure you want to remove this volunteer from the roster? They will receive an email notification."
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={handleRemoveConfirm}
      />

      <ConfirmDialog
        open={!!confirmAction}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={confirmAction === 'cancel' ? 'Cancel Opportunity' : 'Mark Completed'}
        description={
          confirmAction === 'cancel'
            ? 'This will cancel the opportunity and its active bookings, and queue an email to booked volunteers. Cancelled bookings do not count as no-shows.'
            : 'This will close the opportunity. Record each volunteer’s attendance on the roster to credit their session.'
        }
        confirmLabel={confirmAction === 'cancel' ? 'Cancel Opportunity' : 'Mark Completed'}
        variant={confirmAction === 'cancel' ? 'destructive' : 'default'}
        onConfirm={handleStatusConfirm}
      />
    </div>
  );
}
