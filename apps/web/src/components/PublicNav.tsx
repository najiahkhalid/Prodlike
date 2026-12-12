'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { buttonClasses } from '@prodlike/ui';
import { Logo } from './Logo';

const LINKS = [
  { href: '#how', label: 'How It Works' },
  { href: '#scenarios', label: 'Scenarios' },
  { href: '#instructors', label: 'For Instructors' },
];

export function PublicNav() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Escape closes the mobile menu and returns focus to the button that opened it.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-20 border-b border-surface-border bg-white/90 backdrop-blur"
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-7 sm:px-6">
        <Logo />
        <div className="hidden gap-6 text-[15px] font-medium md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="hover:text-primary">
              {l.label}
            </a>
          ))}
        </div>
        <div className="flex-1" />
        <Link href="/login" className={`${buttonClasses('ghost')} hidden sm:inline-flex`}>
          Log in
        </Link>
        <Link href="/signup" className={buttonClasses('primary')}>
          Sign up free
        </Link>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="public-menu"
          className="grid h-10 w-10 flex-none place-items-center rounded-sm text-xl text-ink hover:bg-surface-bg md:hidden"
        >
          <span aria-hidden="true">{open ? '✕' : '☰'}</span>
        </button>
      </div>
      <div
        id="public-menu"
        hidden={!open}
        className="border-t border-surface-border bg-white px-4 pb-4 pt-2 md:hidden"
      >
        <ul className="flex flex-col text-[15px] font-medium">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} onClick={close} className="block rounded-sm px-2 py-3 hover:text-primary">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-col gap-2">
          <Link href="/login" onClick={close} className={`${buttonClasses('ghost')} w-full justify-center`}>
            Log in
          </Link>
          <Link
            href="/signup"
            onClick={close}
            className={`${buttonClasses('primary')} w-full justify-center`}
          >
            Sign up free
          </Link>
        </div>
      </div>
    </nav>
  );
}
