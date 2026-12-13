import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router';
import { useOpportunity } from '@/features/opportunities/useOpportunity';
import { useClaims } from '@/features/claims/useClaims';
import { useAuth } from '@/features/auth/useAuth';
import { CoverageBooking } from '@/features/volunteer/CoverageBooking';
import { ApplicationForm } from '@/features/skills/ApplicationForm';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { CapacityIndicator } from '@/components/shared/CapacityIndicator';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { BoldText } from '@/components/shared/BoldText'
import { NoticeDialog } from '@/components/shared/NoticeDialog';
import { ErrorDialog } from '@/components/shared/ErrorDialog';
import { FootballLoader } from '@/components/shared/FootballLoader';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { formatDate, formatTimeRange } from '@/lib/utils';
import {
  Calendar,
  Clock,
  MapPin,
  ArrowLeft,
  Check,
  Info,
  Users,
  Clock3,
} from 'lucide-react';

export function OpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, role } = useAuth();

  const {
    opportunity,
    userClaim,
    userWaitlist,
    application,
    approved,
    isClaimed,
    isOnWaitlist,
    loading,
    error,
    refresh,
  } = useOpportunity(id);

  const { claim, unclaim, joinWaitlist, acceptOffer, declineOffer, leaveWaitlist, loading: claimLoading } = useClaims();

  const [showConfirm, setShowConfirm] = useState(false);
  const [showUnclaimConfirm, setShowUnclaimConfirm] = useState(false);
  const [dialog, setDialog] = useState<{ variant: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Helpers keep existing handler calls working while showing a centered dialog.
  // Auto-dismiss timeouts (setX(null)) are ignored so the user closes via the button.
  const setNotice = (msg: string | null) => { if (msg) setDialog({ variant: 'success', message: msg }); };
  const setErrorMessage = (msg: string | null) => { if (msg) setDialog({ variant: 'error', message: msg }); };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <FootballLoader />
      </div>
    );
  }

  if (error || !opportunity) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/volunteer">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities
          </Link>
        </Button>
        <ErrorDialog message={error ? 'Could not load the opportunity.' : 'This opportunity does not exist or may have been removed.'}
          retry={error ? refresh : undefined} />
      </div>
    );
  }

  const isJob = opportunity.type === 'job';
  const isFull = opportunity.remaining_places <= 0;
  const effectiveDate = opportunity.start_time || opportunity.due_date;
  const isPast = effectiveDate ? new Date(effectiveDate).getTime() < Date.now() : false;
  const canUseWaitlist = !isJob && opportunity.enable_waitlist &&
    (opportunity.status === 'open' || opportunity.status === 'full');
  const hasWaitlistEntry = userWaitlist?.status === 'offered' || userWaitlist?.status === 'waiting';

  const handleClaim = async () => {
    if (!user) {
      navigate('/auth/sign-in');
      return;
    }

    setErrorMessage(null);
    const res = await claim(opportunity.id);
    if (res.success) {
      setNotice('Commitment confirmed! An email confirmation has been queued in your club outbox.');
      refresh();
      setTimeout(() => setNotice(null), 5000);
    } else {
      setErrorMessage(res.error || 'Failed to claim shift.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleUnclaim = async () => {
    if (!userClaim) return;

    setErrorMessage(null);
    const res = await unclaim(userClaim.id);
    if (res.success) {
      setNotice('Your commitment has been cancelled. Thank you for promptly notifying the club.');
      refresh();
      setTimeout(() => setNotice(null), 5000);
    } else {
      setErrorMessage(res.error || 'Failed to withdraw from commitment.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleWaitlist = async () => {
    if (!user) {
      navigate('/auth/sign-in');
      return;
    }

    setErrorMessage(null);
    const res = await joinWaitlist(opportunity.id);
    if (res.success) {
      setNotice(`You have joined the waitlist at position #${res.position || 1}. You will receive an email offer if a place opens up.`);
      refresh();
      setTimeout(() => setNotice(null), 6000);
    } else {
      setErrorMessage(res.error || 'Failed to join waitlist.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleAcceptOffer = async () => {
    if (!userWaitlist) return;
    setErrorMessage(null);
    const res = await acceptOffer(userWaitlist.id);
    if (res.success) {
      setNotice('Offer accepted — your place is confirmed! A confirmation email has been queued.');
      refresh();
      setTimeout(() => setNotice(null), 6000);
    } else {
      setErrorMessage(res.error || 'Failed to accept the offer.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleDeclineOffer = async () => {
    if (!userWaitlist) return;
    setErrorMessage(null);
    const res = await declineOffer(userWaitlist.id);
    if (res.success) {
      setNotice('Offer declined. The place will be offered to the next eligible volunteer.');
      refresh();
      setTimeout(() => setNotice(null), 6000);
    } else {
      setErrorMessage(res.error || 'Failed to decline the offer.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!userWaitlist) return;
    setErrorMessage(null);
    const res = await leaveWaitlist(userWaitlist.id);
    if (res.success) {
      setNotice('You have left the waitlist for this duty.');
      refresh();
      setTimeout(() => setNotice(null), 5000);
    } else {
      setErrorMessage(res.error || 'Failed to leave the waitlist.');
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="text-xs -ml-2 text-foreground-muted">
          <Link to="/volunteer">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to opportunities
          </Link>
        </Button>
      </div>

      <Card className="border-border shadow-xs bg-surface">
        <CardHeader className="p-6 pb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="uppercase tracking-wider text-xs font-bold">
                {opportunity.type}
              </Badge>
              <Badge variant="outline" className="text-xs font-medium">
                {opportunity.category}
              </Badge>
            </div>
            <StatusBadge
              status={
                opportunity.status === 'open' && opportunity.is_understaffed
                  ? 'understaffed'
                  : opportunity.status
              }
            />
          </div>

          <h1 className="text-2xl sm:text-3xl font-display font-bold text-brand-deep uppercase tracking-wide">
            {opportunity.title}
          </h1>
        </CardHeader>

        <CardContent className="p-6 pt-0 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-surface-hover rounded-lg border border-border-muted text-xs">
            <div className="space-y-1">
              <span className="text-foreground-muted flex items-center gap-1.5 font-medium">
                <Calendar className="w-3.5 h-3.5 text-brand-primary" /> Date / Due Date
              </span>
              <p className="font-semibold text-foreground text-sm">
                {isJob
                  ? opportunity.due_date ? formatDate(opportunity.due_date) : 'Flexible'
                  : opportunity.start_time ? formatDate(opportunity.start_time) : 'TBD'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-foreground-muted flex items-center gap-1.5 font-medium">
                <Clock className="w-3.5 h-3.5 text-brand-primary" /> Time Window
              </span>
              <p className="font-semibold text-foreground text-sm">
                {isJob
                  ? `Approx. ${opportunity.estimated_minutes || 60} mins`
                  : opportunity.start_time && opportunity.end_time
                  ? formatTimeRange(opportunity.start_time, opportunity.end_time)
                  : 'Flexible'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-foreground-muted flex items-center gap-1.5 font-medium">
                <MapPin className="w-3.5 h-3.5 text-brand-primary" /> Venue / Ground
              </span>
              <p className="font-semibold text-foreground text-sm truncate">
                {opportunity.location?.name || 'Location to be confirmed'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted">
              Role Overview & Duties
            </h3>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
              {opportunity.description || 'No detailed instructions provided.'}
            </p>
          </div>

          <div className="space-y-2 p-4 bg-surface-muted/50 rounded-lg border border-border">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Staffing Status & Capacity
              </h3>
              <span className="text-xs font-medium text-foreground-muted">
                {opportunity.remaining_places > 0
                  ? `${opportunity.remaining_places} place${opportunity.remaining_places === 1 ? '' : 's'} available`
                  : 'At full capacity'}
              </span>
            </div>
            <CapacityIndicator
              filled={opportunity.filled_count}
              required={opportunity.required_volunteers}
              maximum={opportunity.maximum_volunteers}
            />
          </div>

          {opportunity.requires_approval && (
            <Card className="space-y-2 p-4">
              <h2 className="text-sm font-semibold">Coordinator approval required</h2>
              {opportunity.required_badge && <p className="text-sm">Required badge: <strong>{opportunity.required_badge_name ?? opportunity.required_badge}</strong></p>}
              <p className="text-sm text-foreground-muted">{isClaimed
                ? 'Your booking is confirmed.'
                : approved ? 'Your application is approved. Book an available place to confirm your commitment.'
                : 'You can apply even if you do not hold the badge. If staff approve your application, they’ll book your place and send a confirmation email.'}</p>
              {opportunity.required_badge && <Link to="/volunteer/skill-badges" className="text-sm text-brand-primary underline">View skill badges</Link>}
            </Card>
          )}
          {claimLoading && <FootballLoader label="Updating your commitment…" className="py-2" />}
          <div className="pt-2 border-t border-border flex flex-col sm:flex-row gap-3">
            {isClaimed ? (
              <div className="w-full space-y-3">
                <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs font-medium flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>You are signed up for this commitment.</span>
                </div>
                <Button
                  variant="destructive"
                  className="w-full sm:w-auto text-xs font-medium"
                  disabled={claimLoading}
                  onClick={() => setShowUnclaimConfirm(true)}
                >
                  {claimLoading ? 'Processing...' : 'Cancel My Commitment'}
                </Button>
              </div>
            ) : opportunity.coverage_group_id ? null : isPast || !['open', 'full'].includes(opportunity.status) ? (
              <Button variant="secondary" className="w-full cursor-not-allowed" disabled>
                Sign-ups for this opportunity have closed
              </Button>
            ) : opportunity.requires_approval && !approved ? (
              role === 'volunteer' && <ApplicationForm key={opportunity.id} opportunityId={opportunity.id}
                request={application} onChange={refresh} />
            ) : isFull || (canUseWaitlist && hasWaitlistEntry) ? (
              canUseWaitlist ? (
                userWaitlist?.status === 'offered' ? (
                  <div className="w-full space-y-3">
                    <div className="p-3 bg-info-bg border border-info-border rounded-lg text-info text-xs font-medium flex items-center gap-2">
                      <Clock3 className="w-4 h-4 shrink-0" />
                      <span>
                        A place has been offered to you! Accept before{' '}
                        {userWaitlist.offer_expires_at ? formatDate(userWaitlist.offer_expires_at) : 'the offer expires'} to claim it.
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button
                        variant="default"
                        className="flex-1 bg-brand-primary hover:bg-brand-light text-white font-semibold"
                        disabled={claimLoading}
                        onClick={handleAcceptOffer}
                      >
                        {claimLoading ? 'Processing...' : 'Accept Offer'}
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1"
                        disabled={claimLoading}
                        onClick={handleDeclineOffer}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ) : isOnWaitlist ? (
                  <div className="w-full space-y-3">
                    <div className="p-3 bg-info-bg border border-info-border rounded-lg text-info text-xs font-medium flex items-center gap-2">
                      <Clock3 className="w-4 h-4 shrink-0" />
                      <span>You are on the waitlist {userWaitlist?.position ? `(#${userWaitlist.position})` : ''}. We will email you if a place opens up.</span>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={claimLoading}
                      onClick={handleLeaveWaitlist}
                    >
                      Leave Waitlist
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="default"
                    className="w-full bg-brand-primary hover:bg-brand-light text-white font-semibold"
                    disabled={claimLoading}
                    onClick={handleWaitlist}
                  >
                    {claimLoading ? 'Joining...' : 'Shift Full — Join Waitlist'}
                  </Button>
                )
              ) : (
                <Button variant="secondary" className="w-full cursor-not-allowed" disabled>
                  This opportunity is currently full
                </Button>
              )
            ) : (
              <Button
                variant="default"
                size="lg"
                className="w-full bg-brand-primary hover:bg-brand-light text-white font-semibold"
                disabled={claimLoading || opportunity.status !== 'open'}
                onClick={() => setShowConfirm(true)}
              >
                {claimLoading ? 'Processing...' : 'Claim This Shift'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {opportunity.coverage_group_id && user && (
        <CoverageBooking
          key={opportunity.coverage_group_id}
          groupId={opportunity.coverage_group_id}
          volunteerId={user.id}
          onBooked={() => {
            setNotice('Coverage booked. Your booked slots are listed in My Shifts.');
            refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        title="Confirm Shift Sign-Up"
        description={<BoldText>You are about to claim <strong>{opportunity.title}</strong> on {formatDate(opportunity.start_time || opportunity.due_date || '')}. This will reserve your spot and queue a confirmation email.</BoldText>}
        confirmLabel="Confirm Sign-Up"
        onConfirm={handleClaim}
      />

      <ConfirmDialog
        open={showUnclaimConfirm}
        onOpenChange={setShowUnclaimConfirm}
        title="Withdraw from Shift"
        description={<BoldText>Are you sure you want to withdraw from <strong>{opportunity.title}</strong>? The coordinator will be notified and the spot will be offered to the next person on the waitlist (if enabled).</BoldText>}
        confirmLabel="Confirm Withdrawal"
        variant="destructive"
        onConfirm={handleUnclaim}
      />

      <NoticeDialog
        open={!!dialog}
        onClose={() => setDialog(null)}
        variant={dialog?.variant}
        message={dialog?.message || ''}
      />
    </div>
  );
}
