import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/useAuth'
import { supabase } from '@/lib/supabase'
import type { UserRole } from '@/types'

interface Account {
  id: string
  full_name: string
  email: string | null
  role: UserRole
  email_verified: boolean
}

const roleLabels: Record<UserRole, string> = {
  volunteer: 'Volunteer',
  coordinator: 'Coordinator',
  admin: 'Administrator',
}
const PAGE_SIZE = 25

export function StaffAccessPage() {
  const { isConfigured, profile, refreshProfile } = useAuth()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState({ search: '', page: 0 })
  const [rows, setRows] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [change, setChange] = useState<{ account: Account; role: UserRole } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null)

  useEffect(() => {
    if (!isConfigured) return
    let active = true
    setLoading(true)
    setLoadError('')
    const rpc = supabase.rpc.bind(supabase) as any
    void rpc('list_staff_access', { p_search: query.search, p_offset: query.page * PAGE_SIZE })
      .then(({ data, error }: { data: Account[] | null; error: { message: string } | null }) => {
        if (!active) return
        setRows(data ?? [])
        setLoadError(error?.message ?? '')
        setLoading(false)
      })
    return () => { active = false }
  }, [isConfigured, query])

  const saveRole = async (account: Account, role: UserRole) => {
    setSaving(account.id)
    setFeedback(null)
    try {
      const { data, error } = await (supabase.rpc as any)('assign_role', {
        p_target_user_id: account.id, p_new_role: role,
      })
      if (error || !data?.success) {
        setFeedback({ text: data?.error ?? error?.message ?? 'Role could not be updated.', error: true })
        return
      }
      setFeedback({ text: data.changed
        ? `${account.full_name} now has the ${roleLabels[role]} role.`
        : data.message })
      setQuery(({ search }) => ({ search, page: 0 }))
      if (account.id === profile?.id) await refreshProfile()
    } catch {
      setFeedback({ text: 'Role could not be updated. Refresh the directory before trying again.', error: true })
    } finally {
      setSaving(null)
    }
  }

  return (
    <section className="space-y-4">
      <PageHeader title="Staff Access" subtitle="Manage who can coordinate club activities or administer the hub." />
      {!isConfigured ? (
        <p className="text-sm text-foreground-muted">Connect the club database to manage staff access.</p>
      ) : (
        <>
          <p className="text-sm text-foreground-muted">
            To add staff, ask them to sign up and verify their email, then search for their account below.
          </p>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
            event.preventDefault()
            setFeedback(null)
            setQuery({ search: input.trim(), page: 0 })
          }}>
            <label className="w-full max-w-md space-y-1 text-sm">
              <span>Name or email</span>
              <Input value={input} onChange={(event) => setInput(event.target.value)} maxLength={160} />
            </label>
            <Button type="submit" variant="outline"><Search aria-hidden="true" /> Search</Button>
            {query.search && <Button type="button" variant="ghost" onClick={() => {
              setInput('')
              setFeedback(null)
              setQuery({ search: '', page: 0 })
            }}>Show staff</Button>}
          </form>

          {feedback?.error ? <ErrorDialog message={feedback.text} onDismiss={() => setFeedback(null)} /> :
            feedback && <p role="status" className="text-sm text-success">{feedback.text}</p>}
          <Card className="p-4">
            {loading ? <FootballLoader label="Loading accounts…" /> : loadError ? (
              <div className="space-y-2">
                <ErrorDialog message="Could not load accounts." retry={() => setQuery({ ...query })} />
                <Button variant="outline" onClick={() => setQuery({ ...query })}>Retry</Button>
              </div>
            ) : rows.length === 0 ? (
              <p className="text-sm text-foreground-muted">{query.search ? 'No accounts match your search.' : 'No staff accounts found.'}</p>
            ) : (
              <ul className="divide-y divide-border">
                {rows.slice(0, PAGE_SIZE).map((account) => (
                  <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold">{account.full_name}{account.id === profile?.id && ' (you)'}</p>
                      <p className="text-xs text-foreground-muted break-all">{account.email ?? 'No email'}{!account.email_verified && ' · Email unverified'}</p>
                    </div>
                    <label className="space-y-1 text-xs">
                      <span>{saving === account.id ? 'Updating role…' : 'Current role'}</span>
                      <select className="block rounded-md border border-border bg-surface p-2 text-sm"
                        aria-label={`Role for ${account.full_name} (${account.email ?? 'no email'})`}
                        disabled={saving !== null}
                        value={account.role}
                        onChange={(event) => setChange({ account, role: event.target.value as UserRole })}>
                        {Object.entries(roleLabels).map(([role, label]) => (
                          <option key={role} value={role}
                            disabled={!account.email_verified && role !== 'volunteer' && account.role !== role}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {!loading && !loadError && (query.page > 0 || rows.length > PAGE_SIZE) && (
            <nav aria-label="Account results" className="flex items-center gap-2">
              <Button variant="outline" disabled={query.page === 0} onClick={() => setQuery({ ...query, page: query.page - 1 })}>Previous</Button>
              <span className="text-xs">Page {query.page + 1}</span>
              <Button variant="outline" disabled={rows.length <= PAGE_SIZE} onClick={() => setQuery({ ...query, page: query.page + 1 })}>Next</Button>
            </nav>
          )}
          <ConfirmDialog open={change !== null} onOpenChange={(open) => { if (!open) setChange(null) }}
            title="Change account role?"
            description={change && `Change ${change.account.full_name} (${change.account.email ?? 'no email'}) from ${roleLabels[change.account.role]} to ${roleLabels[change.role]}?`}
            confirmLabel="Change role"
            onConfirm={() => { if (change) void saveRole(change.account, change.role) }}
          />
        </>
      )}
    </section>
  )
}
