import React, { createContext, useCallback, useContext, useEffect, useRef, useState, useMemo } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Profile, UserRole } from '@/types'
import { currentVolunteer, sampleCoordinators } from '@/lib/sample-data'

interface AuthContextType {
  session: Session | null
  user: User | null
  profile: Profile | null
  role: UserRole
  isLoading: boolean
  isConfigured: boolean
  sessionExpired: boolean
  signInWithOtp: (email: string, fullName?: string, shouldCreateUser?: boolean, returnTo?: string) => Promise<{ error: Error | null }>
  signInWithPassword: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null; status: 'confirmation' | 'signed-in' | 'existing' }>
  signOut: () => Promise<void>
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: Error | null }>
  refreshProfile: () => Promise<void>
  // Demo switch helper
  switchDemoRole: (role: UserRole) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const DEMO_STORAGE_KEY = 'figtree_fc_demo_role'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const activeUser = useRef<string | undefined>(undefined)
  const activeSession = useRef<Session | null>(null)
  const signingOut = useRef(false)
  const profileRequest = useRef(0)

  const fetchProfile = useCallback(async (userId: string) => {
    const request = ++profileRequest.current
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
      if (activeUser.current !== userId || request !== profileRequest.current) return
      if (error) console.error('Error loading volunteer profile:', error)
      else setProfile(data as Profile | null)
    } catch (error) {
      console.error('Profile fetch exception:', error)
    } finally {
      if (activeUser.current === userId && request === profileRequest.current) setIsLoading(false)
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (isSupabaseConfigured && activeUser.current) await fetchProfile(activeUser.current)
  }, [fetchProfile])

  // Demo fallback state (used when Supabase credentials are not connected yet)
  const [demoRole, setDemoRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem(DEMO_STORAGE_KEY)
    return (saved as UserRole) || 'volunteer'
  })

  // Load session & live profile from Supabase if configured
  useEffect(() => {
    if (!isSupabaseConfigured) {
      // Offline / Demo mode profile initialization
      const mockProfile: Profile = demoRole === 'coordinator'
        ? sampleCoordinators[0]!
        : demoRole === 'admin'
        ? {
            id: 'admin-1',
            full_name: 'Club Administrator',
            email: 'admin@figtreefc.com.au',
            role: 'admin',
            email_notifications_enabled: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }
        : currentVolunteer

      setProfile(mockProfile)
      setIsLoading(false)
      return
    }

    // Supabase emits INITIAL_SESSION as well as later auth changes.
    let profileTimer: number | undefined
    let expiryTimer: number | undefined
    const applySession = (session: Session | null) => {
      activeSession.current = session
      const userId = session?.user.id
      const accountChanged = userId !== activeUser.current
      activeUser.current = userId
      setSession(session)
      setUser(session?.user ?? null)
      window.clearTimeout(profileTimer)
      if (userId) {
        if (accountChanged) setIsLoading(true)
        // Release the auth callback before making another Supabase request.
        profileTimer = window.setTimeout(() => void fetchProfile(userId), 0)
      } else {
        setProfile(null)
        setIsLoading(false)
      }
    }
    const checkExpiry = () => {
      window.clearTimeout(expiryTimer)
      const expiresAt = activeSession.current?.expires_at
      if (!expiresAt) return
      const remaining = expiresAt * 1000 - Date.now()
      if (remaining > 0) {
        expiryTimer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647))
        return
      }
      setSessionExpired(true)
      applySession(null)
      void supabase.auth.signOut({ scope: 'local' }).catch(console.error)
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        setSessionExpired(false)
      } else if (event === 'SIGNED_OUT' && activeSession.current && !signingOut.current) {
        setSessionExpired(true)
      }
      applySession(session)
      window.clearTimeout(expiryTimer)
      // Run outside the auth callback so local sign-out can acquire the auth lock.
      if (session) expiryTimer = window.setTimeout(checkExpiry, 0)
    })
    window.addEventListener('focus', checkExpiry)
    document.addEventListener('visibilitychange', checkExpiry)

    return () => {
      window.clearTimeout(profileTimer)
      window.clearTimeout(expiryTimer)
      window.removeEventListener('focus', checkExpiry)
      document.removeEventListener('visibilitychange', checkExpiry)
      subscription.unsubscribe()
    }
  }, [demoRole, fetchProfile])

  useEffect(() => {
    if (!isSupabaseConfigured || !user?.id) return
    const refreshWhileVisible = () => {
      if (document.visibilityState === 'visible') void refreshProfile()
    }
    document.addEventListener('visibilitychange', refreshWhileVisible)
    window.addEventListener('focus', refreshWhileVisible)
    const timer = window.setInterval(refreshWhileVisible, 30_000)
    return () => {
      document.removeEventListener('visibilitychange', refreshWhileVisible)
      window.removeEventListener('focus', refreshWhileVisible)
      window.clearInterval(timer)
    }
  }, [user?.id, refreshProfile])

  // Magic link sign-in (requires only email & optional full_name)
  const signInWithOtp = async (email: string, fullName?: string, shouldCreateUser = true, returnTo?: string) => {
    if (!isSupabaseConfigured) {
      // In local demo mode, simulate sending magic link
      return { error: null }
    }

    try {
      const callback = new URL('/auth/callback', window.location.origin)
      if (returnTo) callback.searchParams.set('next', returnTo)
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser,
          emailRedirectTo: callback.toString(),
          data: {
            full_name: fullName || email.split('@')[0],
          },
        },
      })
      return { error: error ? new Error(error.message) : null }
    } catch (err: any) {
      return { error: err }
    }
  }

  // Email + password sign-in for existing users
  const signInWithPassword = async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      return { error: null }
    }
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return { error: error ? new Error(error.message) : null }
    } catch (err: any) {
      return { error: err }
    }
  }

  // New-user registration with credentials. Supabase sends a confirmation
  // email; the account (and profile via trigger) is created once the link is
  // clicked. When email confirmation is disabled, a session is returned.
  const signUp = async (email: string, password: string, fullName: string) => {
    if (!isSupabaseConfigured) {
      return { error: null, status: 'signed-in' as const }
    }
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: { full_name: fullName || email.split('@')[0] },
        },
      })
      if (error) return { error: new Error(error.message), status: 'confirmation' as const }
      // Supabase obfuscates existing accounts, but an already-registered
      // (confirmed) email yields a user with an empty identities array.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { error: null, status: 'existing' as const }
      }
      return { error: null, status: data.session ? 'signed-in' as const : 'confirmation' as const }
    } catch (err: any) {
      return { error: err, status: 'confirmation' as const }
    }
  }

  const signOut = async () => {
    if (isSupabaseConfigured) {
      signingOut.current = true
      try {
        await supabase.auth.signOut()
      } finally {
        signingOut.current = false
      }
    }
    setSession(null)
    setUser(null)
    setProfile(null)
  }

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!profile) return { error: new Error('No active profile') }

    // Security check: NEVER allow users to update their own role directly
    const safeUpdates = { ...updates }
    delete safeUpdates.role
    delete safeUpdates.id

    if (isSupabaseConfigured) {
      const { error } = await supabase
        .from('profiles')
        // @ts-expect-error Update payload typed from Database schema
        .update(safeUpdates)
        .eq('id', profile.id)

      if (error) return { error: new Error(error.message) }
    }

    setProfile((prev) => (prev ? { ...prev, ...safeUpdates } : null))
    return { error: null }
  }

  const switchDemoRole = (newRole: UserRole) => {
    setDemoRole(newRole)
    localStorage.setItem(DEMO_STORAGE_KEY, newRole)
    if (!isSupabaseConfigured) {
      const mockProfile: Profile = newRole === 'coordinator'
        ? sampleCoordinators[0]!
        : newRole === 'admin'
        ? {
            id: 'admin-1',
            full_name: 'Club Administrator',
            email: 'admin@figtreefc.com.au',
            role: 'admin',
            email_notifications_enabled: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }
        : currentVolunteer

      setProfile(mockProfile)
    }
  }

  const role: UserRole = useMemo(() => {
    if (!isSupabaseConfigured) return demoRole
    return profile && profile.id === user?.id ? profile.role : 'volunteer'
  }, [profile, demoRole, user?.id])

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        role,
        isLoading,
        isConfigured: isSupabaseConfigured,
        sessionExpired,
        signInWithOtp,
        signInWithPassword,
        signUp,
        signOut,
        updateProfile,
        refreshProfile,
        switchDemoRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
