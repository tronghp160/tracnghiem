'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PrintButton() {
  return (
    <Button className="h-10" onClick={() => window.print()}>
      <Printer aria-hidden /> In
    </Button>
  );
}
