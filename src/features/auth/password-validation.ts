export function validatePasswordChange(newPassword: string, confirmation: string) {
  if (Array.from(newPassword).length < 8 || !newPassword.trim()) {
    return 'Use at least 8 characters for your new password.'
  }
  if (newPassword !== confirmation) return 'The new passwords do not match.'
  return null
}
