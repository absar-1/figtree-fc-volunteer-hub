import React from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

export function CardSkeleton() {
  return (
    <Card className="h-64 animate-pulse bg-surface">
      <CardHeader className="p-4 space-y-2">
        <div className="flex justify-between">
          <div className="h-5 w-16 bg-surface-muted rounded" />
          <div className="h-5 w-20 bg-surface-muted rounded" />
        </div>
        <div className="h-6 w-3/4 bg-surface-muted rounded" />
      </CardHeader>
      <CardContent className="p-4 pt-0 space-y-3">
        <div className="h-4 w-full bg-surface-muted rounded" />
        <div className="h-16 w-full bg-surface-muted rounded" />
        <div className="h-3 w-1/2 bg-surface-muted rounded" />
      </CardContent>
    </Card>
  );
}

export function TableRowSkeleton() {
  return (
    <tr className="animate-pulse border-b border-border">
      <td className="p-3"><div className="h-4 w-32 bg-surface-muted rounded" /></td>
      <td className="p-3"><div className="h-4 w-20 bg-surface-muted rounded" /></td>
      <td className="p-3"><div className="h-4 w-24 bg-surface-muted rounded" /></td>
      <td className="p-3"><div className="h-4 w-16 bg-surface-muted rounded" /></td>
      <td className="p-3"><div className="h-4 w-12 bg-surface-muted rounded" /></td>
    </tr>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-10 w-48 bg-surface-muted rounded" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </div>
  );
}
