import React, { type ReactNode } from 'react'
import { ChevronDown, LogOut } from 'lucide-react'
import { Link } from 'react-router'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { VolunteerBadge } from '@/features/recognition/VolunteerBadge'
import { getInitials } from '@/lib/utils'
import type { UserRole } from '@/types'

const roleNames: Record<UserRole, string> = {
  volunteer: 'Volunteer',
  coordinator: 'Coordinator',
  admin: 'Administrator',
}

export function AccountMenuLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <DropdownMenuItem asChild className="min-h-10 rounded-lg px-3 font-medium focus:bg-brand-primary/8 focus:text-brand-primary [&>svg]:text-brand-primary">
      <Link to={to}>{children}</Link>
    </DropdownMenuItem>
  )
}

export function AccountMenu({ name, email, role, sessions, onSignOut, children }: {
  name: string
  email: string
  role: UserRole
  sessions?: number
  onSignOut: () => void
  children: ReactNode
}) {
  const initials = getInitials(name)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Open account menu"
          className="flex min-h-10 min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-1 pr-2 transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary data-[state=open]:border-brand-muted data-[state=open]:bg-surface-muted sm:gap-2 sm:pr-2.5">
          <Avatar className="size-7 shrink-0">
            <AvatarFallback className="bg-brand-primary text-[11px] font-semibold text-white">{initials}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-28 truncate text-xs font-semibold lg:inline xl:max-w-36">{name}</span>
          <ChevronDown className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} collisionPadding={12}
        className="w-72 max-w-[calc(100vw-24px)] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto rounded-2xl p-1.5 shadow-lg">
        <DropdownMenuLabel className="rounded-xl bg-surface-hover p-3 font-normal">
          <div className="flex items-center gap-3">
            <Avatar className="size-10 shrink-0">
              <AvatarFallback className="bg-brand-primary text-sm font-semibold text-white">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="break-words font-semibold text-brand-deep">{name}</p>
              <p className="break-all text-xs text-foreground-muted">{email}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-brand-primary">{roleNames[role]}</span>
            {sessions !== undefined && <VolunteerBadge sessions={sessions} />}
          </div>
        </DropdownMenuLabel>
        <div className="pt-1.5">{children}</div>
        <DropdownMenuSeparator className="mx-2 my-1" />
        <DropdownMenuItem onSelect={onSignOut}
          className="min-h-10 rounded-lg px-3 font-semibold text-error focus:bg-error-bg focus:text-error">
          <LogOut aria-hidden="true" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
