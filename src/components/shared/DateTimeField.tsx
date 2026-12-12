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
  halfHoursOnly?: boolean
  describedBy?: string
}

const halfHours = Array.from({ length: 48 }, (_, index) => {
  const hour = String(Math.floor(index / 2)).padStart(2, '0')
  return `${hour}:${index % 2 ? '30' : '00'}`
})

export function DateTimeField({ label, dateValue, timeValue, onDateChange, onTimeChange, disabled, required, halfHoursOnly, describedBy }: DateTimeFieldProps) {
  return (
    <div className="space-y-1">
      <span className="text-xs font-medium text-foreground-muted block">{label}</span>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          <Input
            type="date"
            value={dateValue}
            aria-label={`${label} date`}
            aria-describedby={describedBy}
            onChange={(e) => onDateChange(e.target.value)}
            disabled={disabled}
            required={required}
            className="h-9 text-xs"
          />
        </div>
        <div className="w-full sm:w-36 flex-1 min-w-0">
          {halfHoursOnly ? (
            <select
              value={halfHours.includes(timeValue) ? timeValue : ''}
              aria-label={`${label} time`}
              aria-describedby={describedBy}
              onChange={(event) => onTimeChange(event.target.value)}
              disabled={disabled}
              required={required}
              className="field-control h-9 w-full rounded-md border border-border bg-surface px-3 text-xs"
            >
              <option value="">Select time</option>
              {halfHours.map((time) => <option key={time} value={time}>{time}</option>)}
            </select>
          ) : <Input
            type="time"
            value={timeValue}
            aria-label={`${label} time`}
            aria-describedby={describedBy}
            onChange={(e) => onTimeChange(e.target.value)}
            disabled={disabled}
            required={required}
            className="h-9 text-xs"
          />}
        </div>
      </div>
    </div>
  )
}
