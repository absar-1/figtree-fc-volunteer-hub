import { useState, type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { validatePasswordChange } from './password-validation'

const passwordFields = [
  { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password' },
] as const

export function ChangePasswordCard() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const currentPassword = String(fields.get('currentPassword') ?? '')
    const newPassword = String(fields.get('newPassword') ?? '')
    const confirmation = String(fields.get('confirmPassword') ?? '')
    setSaved(false)
    const validationError = validatePasswordChange(currentPassword, newPassword, confirmation)
    if (validationError) return setError(validationError)

    setError('')
    setSaving(true)
    try {
      const { error: authError } = await supabase.auth.updateUser({
        password: newPassword,
        current_password: currentPassword,
      })
      if (authError) {
        setError(authError.message || 'Your password could not be changed. Please try again.')
        return
      }
      form.reset()
      setSaved(true)
    } catch {
      setError('Your password could not be changed. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <LockKeyhole className="size-4 text-brand-primary" aria-hidden="true" />
          Change password
        </CardTitle>
        <CardDescription>Use at least 8 characters for your new password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit} onChange={() => { setError(''); setSaved(false) }}>
          {passwordFields.map(({ name, label, autoComplete }) => (
            <label key={name} className="block space-y-1 text-sm font-medium">
              <span>{label}</span>
              <Input type="password" name={name} autoComplete={autoComplete} required disabled={saving} />
            </label>
          ))}
          {error && <p className="text-sm text-error" role="alert">{error}</p>}
          {saved && <p className="text-sm text-success" role="status">Password changed successfully.</p>}
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>{saving ? 'Changing…' : 'Change password'}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
