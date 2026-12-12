import { ErrorDialog } from '@/components/shared/ErrorDialog'
import React, { useEffect, useState } from 'react'
import { Check, ChevronDown, ClipboardList, Search, ShieldCheck, UserRound } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { FootballLoader } from '@/components/shared/FootballLoader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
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
const roleIcons = { volunteer: UserRound, coordinator: ClipboardList, admin: ShieldCheck }
const roles = Object.keys(roleLabels) as UserRole[]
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
          <Card className="space-y-3 p-4 sm:p-5">
            <p className="text-sm text-foreground-muted">
              To add staff, ask them to sign up and verify their email, then search for their account below.
            </p>
            <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => {
              event.preventDefault()
              setFeedback(null)
              setQuery({ search: input.trim(), page: 0 })
            }}>
              <label className="min-w-0 space-y-1.5 text-sm font-medium sm:max-w-lg sm:flex-1">
                <span className="block">Name or email</span>
                <Input className="h-11" value={input} onChange={(event) => setInput(event.target.value)} maxLength={160} />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" className="h-11 flex-1 sm:flex-none"><Search aria-hidden="true" /> Search</Button>
                {query.search && <Button type="button" variant="outline" className="h-11 flex-1 sm:flex-none" onClick={() => {
                  setInput('')
                  setFeedback(null)
                  setQuery({ search: '', page: 0 })
                }}>Show staff</Button>}
              </div>
            </form>
          </Card>

          {feedback?.error ? <ErrorDialog message={feedback.text} onDismiss={() => setFeedback(null)} /> :
            feedback && <p role="status" className="text-sm text-success">{feedback.text}</p>}
          <Card className="min-w-0 p-4 sm:px-5">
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
                  <li key={account.id} className="grid min-w-0 gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center sm:gap-5">
                    <div className="min-w-0 space-y-1">
                      <p className="break-words text-sm font-semibold text-brand-deep">{account.full_name}{account.id === profile?.id && ' (you)'}</p>
                      <p className="break-words text-xs text-foreground-muted">{account.email ?? 'No email'}{!account.email_verified && ' · Email unverified'}</p>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <span className="block text-xs font-medium text-foreground-muted">{saving === account.id ? 'Updating role…' : 'Current role'}</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          disabled={saving !== null}
                          aria-label={`Role for ${account.full_name} (${account.email ?? 'no email'})`}
                          className="field-control flex h-11 w-full items-center justify-between gap-2 rounded-md border border-brand-primary/25 bg-surface-muted px-3 text-sm font-medium text-brand-deep hover:bg-surface-hover disabled:opacity-50 data-[state=open]:border-brand-primary"
                        >
                          <span className="truncate">{roleLabels[account.role]}</span>
                          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-brand-primary" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="start" collisionPadding={12}
                          onCloseAutoFocus={(event) => { if (change) event.preventDefault() }}
                          className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto border-brand-primary/25"
                        >
                          {roles.map((role) => {
                            const Icon = roleIcons[role]
                            return <DropdownMenuItem
                              key={role}
                              aria-current={account.role === role || undefined}
                              disabled={!account.email_verified && role !== 'volunteer' && account.role !== role}
                              onSelect={() => { if (account.role !== role) setChange({ account, role }) }}
                              className="min-h-10 gap-2 px-3 focus:bg-brand-primary/10 focus:text-brand-deep aria-[current=true]:font-semibold aria-[current=true]:text-brand-primary"
                            >
                              <Icon aria-hidden="true" className="size-4 shrink-0 text-brand-primary" />
                              <span className="flex-1">{roleLabels[role]}</span>
                              {account.role === role && <Check aria-hidden="true" className="size-4 shrink-0" />}
                            </DropdownMenuItem>
                          })}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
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
