import { describe, expect, it } from 'vitest'
import { validatePasswordChange } from './password-validation'

describe('validatePasswordChange', () => {
  it.each([
    ['', 'new-pass', 'new-pass', 'Enter your current password.'],
    ['old-pass', '1234567', '1234567', 'Use at least 8 characters for your new password.'],
    ['old-pass', '        ', '        ', 'Use at least 8 characters for your new password.'],
    ['old-pass', 'old-pass', 'old-pass', 'Choose a different password from your current one.'],
    ['old-pass', 'new-pass', 'new-pass ', 'The new passwords do not match.'],
    ['old-pass', 'new-pass', 'new-pass', null],
  ])('validates the current, new, and confirmation fields', (current, next, confirm, expected) => {
    expect(validatePasswordChange(current, next, confirm)).toBe(expected)
  })
})
