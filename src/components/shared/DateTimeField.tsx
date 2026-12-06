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
}

const nowLocal = () => new Date().toISOString().slice(0, 10)

export function DateTimeField({ label, dateValue, timeValue, onDateChange, onTimeChange, disabled, required }: DateTimeFieldProps) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-foreground-muted block">{label}</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          <Input
            type="date"
            value={dateValue || nowLocal()}
            onChange={(e) => onDateChange(e.target.value)}
            disabled={disabled}
            required={required}
            className="h-9 text-xs"
          />
        </div>
        <div className="w-full sm:w-36 flex-1 min-w-0">
          <Input
            type="time"
            value={timeValue || '09:00'}
            onChange={(e) => onTimeChange(e.target.value)}
            disabled={disabled}
            required={required}
            className="h-9 text-xs"
          />
        </div>
      </div>
    </div>
  )
}