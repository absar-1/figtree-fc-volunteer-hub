import { describe, expect, it } from 'vitest'
import { validatePasswordChange } from './password-validation'

describe('validatePasswordChange', () => {
  it.each([
    ['1234567', '1234567', 'Use at least 8 characters for your new password.'],
    ['        ', '        ', 'Use at least 8 characters for your new password.'],
    ['new-pass', 'new-pass ', 'The new passwords do not match.'],
    ['new-pass', 'new-pass', null],
  ])('validates the new password and confirmation fields', (next, confirm, expected) => {
    expect(validatePasswordChange(next, confirm)).toBe(expected)
  })
})
