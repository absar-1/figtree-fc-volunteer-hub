import React, { useState, useEffect } from 'react'
import { Link, useOutletContext } from 'react-router'
import { VolunteerBadge } from '@/features/recognition/VolunteerBadge'
import type { RecognitionState } from '@/features/recognition/useVolunteerRecognition'
import { formatAwardMonth } from '@/lib/business-rules'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { CheckCircle, Mail, Trophy, User } from 'lucide-react'
import { useAuth } from '@/features/auth/useAuth'
import { ChangePasswordCard } from '@/features/auth/ChangePasswordCard'
import { useEmailPreferences } from '@/features/volunteer/useEmailPreferences'
import { isSupabaseConfigured } from '@/lib/supabase'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { Badge } from '@/components/ui/badge'
import { useSkillBadges } from '@/features/skills/useSkillBadges'
import { ErrorDialog } from '@/components/shared/ErrorDialog'

export function ProfilePage() {
  const { profile, updateProfile } = useAuth()
  const { prefs, masterEnabled, loading: prefsLoading, saving: prefsSaving, save: savePrefs } = useEmailPreferences()

  const recognition = useOutletContext<RecognitionState>()
  const [phone, setPhone] = useState(profile?.phone || '')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const { catalogue, verified, loading: badgesLoading, error: badgesError } = useSkillBadges(profile?.id)

  // Local mirrors for the email preference controls
  const [masterLocal, setMasterLocal] = useState(masterEnabled)
  const [prefsLocal, setPrefsLocal] = useState(prefs)
  useEffect(() => { setMasterLocal(masterEnabled) }, [masterEnabled])
  useEffect(() => { setPrefsLocal(prefs) }, [prefs])

  const handleSave = async () => {
    setSaving(true)
    setSaved(false)
    setSaveError(null)
    const { error } = await updateProfile({ phone })
    setSaving(false)
    if (error) {
      setSaveError('Your profile could not be saved. Please try again.')
      return
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader
        title="Profile & Notification Settings"
        subtitle="Manage your contact details, password, and email preferences"
      />

      {saved && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2 shadow-xs animate-in fade-in">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>Profile preferences saved successfully.</span>
        </div>
      )}
      <ErrorDialog message={saveError} onDismiss={() => setSaveError(null)} />
      <ErrorDialog message={saveError ? null : [
        recognition?.error && 'Could not load your achievements.',
        badgesError && 'Could not load your badges.',
      ].filter(Boolean).join('\n')} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Trophy className="size-4 text-brand-primary" aria-hidden="true" />
            Volunteer achievements
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {recognition?.error ? null
            : recognition?.data ? (
              <>
                <VolunteerBadge sessions={recognition.data.completed_sessions} />
                <p className="text-sm">
                  {recognition.data.completed_sessions} completed {recognition.data.completed_sessions === 1 ? 'session' : 'sessions'}
                </p>
                {recognition.data.latest_award_month && (
                  <p className="text-sm font-semibold text-brand-primary">
                    Volunteer of the Month · {formatAwardMonth(recognition.data.latest_award_month)}
                  </p>
                )}
              </>
            ) : <FootballLoader label="Loading achievements…" className="py-4" />}
          <p className="text-xs text-foreground-muted">Silver at 1 session · Gold at 5 · Platinum at 10</p>
        </CardContent>
      </Card>

      {/* Account Info */}
      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <User className="w-4 h-4 text-brand-primary" />
            Volunteer Information
          </CardTitle>
          <CardDescription className="text-xs">
            Basic account details on file with Figtree FC. Roles are administrative and cannot be changed here.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 pt-0 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground-muted">Full Name</label>
              <Input value={profile?.full_name || 'Sarah Mitchell'} disabled className="bg-surface-muted text-xs" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground-muted">Email Address</label>
              <Input value={profile?.email || 'sarah@example.com'} disabled className="bg-surface-muted text-xs" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground-muted">Contact Phone (Optional)</label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0412 345 678"
              className="text-xs"
            />
          </div>
          <div className="flex justify-end">
            <Button onClick={handleSave} loading={saving}>
              {saving ? 'Saving…' : 'Save contact details'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {isSupabaseConfigured && <ChangePasswordCard />}

      {isSupabaseConfigured && (
        <Card>
          <CardHeader><CardTitle className="text-base">Verified training badges</CardTitle></CardHeader>
          <CardContent>
            {badgesLoading ? <FootballLoader label="Loading skill badges…" className="py-4" />
              : !badgesError && (verified.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {verified.map((badge) => (
                    <li key={badge.badge_key}>
                      <Badge variant="success">{catalogue.find((item) => item.badge_key === badge.badge_key)?.name ?? badge.badge}</Badge>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-foreground-muted">You have no verified skill badges yet.</p>)}
            <Link to="/volunteer/skill-badges" className="mt-3 inline-block text-sm text-brand-primary underline">Browse skill badges and view requests</Link>
          </CardContent>
        </Card>
      )}

      {/* Email Policy & Settings */}
      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Mail className="w-4 h-4 text-brand-primary" />
            Email Notification Policy
          </CardTitle>
          <CardDescription className="text-xs">
            In accordance with club policy, all shift alerts and waitlist offers are delivered strictly via email.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 pt-0 space-y-4">
          {prefsLoading ? <FootballLoader label="Loading email preferences…" /> : <>
          <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="space-y-0.5 pr-4">
              <span className="text-xs font-semibold text-foreground block">
                Email Notifications (Master)
              </span>
              <span className="text-[11px] text-foreground-muted block leading-relaxed">
                Master switch for all optional club emails. Essential security and transaction emails (sign-in, claim confirmations) are always sent.
              </span>
            </div>
            <Switch aria-label="Optional email notifications" checked={masterLocal} onCheckedChange={setMasterLocal} />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">Optional Email Categories</span>
            {([
              { key: 'open_shift_alerts', label: 'Open-Shift Alerts', desc: 'New opportunities matching your interests.' },
              { key: 'duty_reminders', label: 'Duty Reminders', desc: 'A reminder 24 hours before a rostered duty.' },
              { key: 'coordinator_gap_alerts', label: 'Coordinator Gap Alerts', desc: 'Understaffed opportunities (coordinators only).' },
            ] as const).map((cat) => (
              <div key={cat.key} className="flex items-center justify-between p-3 bg-surface rounded-lg border border-border">
                <div className="space-y-0.5 pr-4">
                  <span className="text-xs font-medium text-foreground block">{cat.label}</span>
                  <span className="text-[11px] text-foreground-muted block">{cat.desc}</span>
                </div>
                <Switch
                  aria-label={cat.label}
                  checked={prefsLocal[cat.key]}
                  onCheckedChange={(v) => setPrefsLocal({ ...prefsLocal, [cat.key]: v })}
                />
              </div>
            ))}
            <div className="pt-2 flex justify-end">
              <Button
                onClick={async () => {
                  setSaved(false)
                  setSaveError(null)
                  const res = await savePrefs(prefsLocal, masterLocal)
                  if (res.success) { setSaved(true); setTimeout(() => setSaved(false), 3000) }
                  else setSaveError('Your email preferences could not be saved. Please try again.')
                }}
                loading={prefsSaving}
                className="bg-brand-primary hover:bg-brand-light text-white text-xs font-semibold px-6 cursor-pointer"
              >
                {prefsSaving ? 'Saving...' : 'Save Email Preferences'}
              </Button>
            </div>
          </div>
          </>}
        </CardContent>
      </Card>

    </div>
  )
}
