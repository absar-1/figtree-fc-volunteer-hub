import React, { useState, useEffect } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { CheckCircle, Mail, Trophy, User } from 'lucide-react'
import { useAuth } from '@/features/auth/useAuth'
import { useEmailPreferences } from '@/features/volunteer/useEmailPreferences'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { FootballLoader } from '@/components/shared/FootballLoader'

export function ProfilePage() {
  const { profile, updateProfile } = useAuth()
  const { prefs, masterEnabled, loading: prefsLoading, saving: prefsSaving, save: savePrefs } = useEmailPreferences()

  const [showLeaderboard, setShowLeaderboard] = useState(profile?.show_on_leaderboard ?? false)
  const [phone, setPhone] = useState(profile?.phone || '')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [badges, setBadges] = useState<{ badge: string }[] | null>(null)
  const [badgesError, setBadgesError] = useState(false)

  useEffect(() => {
    if (!profile?.id || !isSupabaseConfigured) return
    let current = true
    supabase.from('volunteer_training_badges').select('badge').eq('volunteer_id', profile.id).order('badge')
      .then(({ data, error }) => {
        if (!current) return
        setBadges(data ?? [])
        setBadgesError(Boolean(error))
      })
    return () => { current = false }
  }, [profile?.id])

  // Local mirrors for the email preference controls
  const [masterLocal, setMasterLocal] = useState(masterEnabled)
  const [prefsLocal, setPrefsLocal] = useState(prefs)
  useEffect(() => { setMasterLocal(masterEnabled) }, [masterEnabled])
  useEffect(() => { setPrefsLocal(prefs) }, [prefs])

  const handleSave = async () => {
    setSaving(true)
    setSaved(false)
    setSaveError(null)
    const { error } = await updateProfile({
      show_on_leaderboard: showLeaderboard,
      phone,
    })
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
        subtitle="Manage your personal contact details and email notification preferences"
      />

      {saved && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2 shadow-xs animate-in fade-in">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>Profile preferences saved successfully.</span>
        </div>
      )}
      {saveError && <p role="alert" className="text-sm text-error">{saveError}</p>}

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
        </CardContent>
      </Card>

      {isSupabaseConfigured && (
        <Card>
          <CardHeader><CardTitle className="text-base">Verified training badges</CardTitle></CardHeader>
          <CardContent>
            {badgesError ? <p role="alert" className="text-sm text-error">Could not load your badges.</p>
              : badges === null ? <FootballLoader label="Loading training badges…" className="py-4" />
              : badges.length > 0 ? (
                <ul className="list-disc pl-5 text-sm">
                  {badges.map(({ badge }) => <li key={badge}>{badge}</li>)}
                </ul>
              ) : <p className="text-sm text-foreground-muted">A coordinator can verify training for restricted Duties.</p>}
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

      {/* Leaderboard Opt-in */}
      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-brand-primary" />
            Volunteer Recognition (Opt-In)
          </CardTitle>
          <CardDescription className="text-xs">
            A non-competitive community recognition list celebrating our volunteer contributors.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 pt-0 space-y-4">
          <div className="flex items-center justify-between p-3 bg-surface-hover rounded-lg border border-border-muted">
            <div className="space-y-0.5 pr-4">
              <span className="text-xs font-semibold text-foreground block">
                Show my name on the Volunteer Recognition board
              </span>
              <span className="text-[11px] text-foreground-muted block leading-relaxed">
                Volunteers are hidden by default. Enabling this shares your completed shift count with fellow club members.
              </span>
            </div>
            <Switch aria-label="Show my name on the Volunteer Recognition board" checked={showLeaderboard} onCheckedChange={setShowLeaderboard} />
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              onClick={handleSave}
              loading={saving}
              className="bg-brand-primary hover:bg-brand-light text-white text-xs font-semibold px-6 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
