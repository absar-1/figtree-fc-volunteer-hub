import React from 'react'

/** Pass-through component that allows using <strong> in dialog descriptions. */
export function BoldText({ children }: { children: React.ReactNode }) {
  return <span>{children}</span>
}