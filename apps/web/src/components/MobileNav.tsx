'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Logo } from './Logo';

/**
 * Below `md`: a slim navy top bar whose ☰ button opens the role sidebar (passed as children)
 * as a drawer from the left. From `md` up this renders nothing; AppShell shows the sticky sidebar.
 */
export function MobileNav({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  // A link in the drawer navigated: close it (the shell stays mounted across pages).
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const drawer = drawerRef.current;
    drawer?.querySelector<HTMLElement>('a[href]')?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        close();
        return;
      }
      // Keep Tab inside the drawer while it is open.
      if (e.key === 'Tab' && drawer) {
        const items = drawer.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  return (
    <div className="sticky top-0 z-30 md:hidden">
      <header className="flex h-14 items-center gap-3 bg-secondary px-4 text-white">
        <Logo dark href="/" />
        <span className="min-w-0 flex-1 truncate border-l border-slate-700 pl-3 text-sm font-semibold text-slate-300">
          {title}
        </span>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
          aria-expanded={open}
          aria-controls="app-drawer"
          className="grid h-10 w-10 flex-none place-items-center rounded-sm text-xl hover:bg-slate-800"
        >
          <span aria-hidden="true">☰</span>
        </button>
      </header>

      <div
        aria-hidden="true"
        onClick={close}
        className={`fixed inset-0 z-30 bg-black/50 transition-opacity ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <div
        id="app-drawer"
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col overflow-y-auto bg-secondary shadow-xl transition-transform duration-200 motion-reduce:transition-none [&>nav]:flex-1 ${
          open ? 'translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
