export function validatePasswordChange(currentPassword: string, newPassword: string, confirmation: string) {
  if (!currentPassword) return 'Enter your current password.'
  if (Array.from(newPassword).length < 8 || !newPassword.trim()) {
    return 'Use at least 8 characters for your new password.'
  }
  if (newPassword === currentPassword) return 'Choose a different password from your current one.'
  if (newPassword !== confirmation) return 'The new passwords do not match.'
  return null
}
