import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CloseBtn({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon" onClick={onClick}>
      <X className="h-4 w-4" />
    </Button>
  );
}