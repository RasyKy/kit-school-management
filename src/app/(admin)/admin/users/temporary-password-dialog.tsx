'use client';

import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { messages } from '@/modules/platform/messages';

const t = messages.users;

type Props = {
  /** The person the password is for, and the password. null = closed. */
  shown: { name: string; password: string } | null;
  onClose: () => void;
};

// The temporary password is returned by the API once and never stored in plain text, so this is the
// only chance to read it. Escape and clicks outside do NOT close the dialog (it is controlled and
// ignores onOpenChange); only the "Done" button does, so the password cannot be lost by accident.
export function TemporaryPasswordDialog({ shown, onClose }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!shown) return;
    try {
      await navigator.clipboard.writeText(shown.password);
      setCopied(true);
    } catch {
      // Clipboard blocked: the password is still on screen to read and type.
    }
  }

  function done() {
    setCopied(false);
    onClose();
  }

  return (
    <AlertDialog open={shown !== null} onOpenChange={() => undefined}>
      <AlertDialogContent data-testid="temp-password-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{t.tempTitle}</AlertDialogTitle>
          <AlertDialogDescription>{shown ? t.tempBody(shown.name) : ''}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-center gap-2">
          <code
            className="flex-1 rounded-lg border bg-muted px-3 py-2 font-mono text-base tracking-wider select-all"
            aria-label={t.tempLabel}
            data-testid="temp-password-value"
          >
            {shown?.password}
          </code>
          <Button type="button" variant="outline" onClick={copy} data-testid="temp-password-copy">
            {copied ? t.tempCopied : t.tempCopy}
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogAction onClick={done} data-testid="temp-password-done">
            {t.tempDone}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
