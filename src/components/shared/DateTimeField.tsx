import React from 'react'
import { Input } from '@/components/ui/input'

interface DateTimeFieldProps {
  label: string
  dateValue: string
  timeValue: string
  onDateChange: (date: string) => void
  onTimeChange: (time: string) => void
  disabled?: boolean
  required?: boolean
  wholeHoursOnly?: boolean
}

const wholeHours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`)

export function DateTimeField({ label, dateValue, timeValue, onDateChange, onTimeChange, disabled, required, wholeHoursOnly }: DateTimeFieldProps) {
  return (
    <div className="space-y-1">
      <span className="text-xs font-medium text-foreground-muted block">{label}</span>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          <Input
            type="date"
            value={dateValue}
            aria-label={`${label} date`}
            onChange={(e) => onDateChange(e.target.value)}
            disabled={disabled}
            required={required}
            className="h-11 text-sm"
          />
        </div>
        <div className="w-full sm:w-36 flex-1 min-w-0">
          {wholeHoursOnly ? (
            <select
              value={wholeHours.includes(timeValue) ? timeValue : ''}
              aria-label={`${label} time`}
              onChange={(event) => onTimeChange(event.target.value)}
              disabled={disabled}
              required={required}
              className="field-control h-11 w-full min-w-0 rounded-md border border-border bg-surface px-3 text-sm"
            >
              <option value="">Select time</option>
              {wholeHours.map((time) => <option key={time} value={time}>{time}</option>)}
            </select>
          ) : <Input
            type="time"
            value={timeValue}
            aria-label={`${label} time`}
            onChange={(e) => onTimeChange(e.target.value)}
            disabled={disabled}
            required={required}
            className="h-11 text-sm"
          />}
        </div>
      </div>
    </div>
  )
}
