import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

// Escape closes only the top-most open modal
const modalStack: string[] = [];
import { colorFor, initials } from '../lib/util';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type BtnVariant = 'primary' | 'ghost' | 'outline' | 'danger' | 'success' | 'dark' | 'glass';
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-brand text-white hover:bg-brand-dark',
    ghost: 'bg-transparent hover:bg-black/5 text-neutral-700',
    outline: 'border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700',
    dark: 'bg-neutral-900 text-white hover:bg-black',
    glass: 'glass-btn',
  };
  const s = { sm: 'px-2.5 py-1 text-xs', md: 'px-3.5 py-2 text-sm', lg: 'px-5 py-3 text-base' }[size];
  return (
    <button
      {...p}
      className={cx(
        'shine inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition active:scale-[.97] disabled:opacity-50 disabled:cursor-not-allowed',
        v[variant],
        s,
        className,
      )}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  dark,
  z = 'z-50',
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  wide?: boolean | 'xl';
  dark?: boolean;
  z?: string;
}) {
  const id = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    modalStack.push(id);
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalStack[modalStack.length - 1] === id) {
        e.stopImmediatePropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', k);
    return () => {
      window.removeEventListener('keydown', k);
      const i = modalStack.lastIndexOf(id);
      if (i >= 0) modalStack.splice(i, 1);
    };
  }, [open, id]);
  if (!open) return null;
  return (
    <div className={cx('fixed inset-0 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm', z)} onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={cx(
          'flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl shadow-2xl',
          dark ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-900',
          wide === 'xl' ? 'max-w-6xl' : wide ? 'max-w-3xl' : 'max-w-lg',
        )}
      >
        <div className={cx('flex items-center justify-between border-b px-5 py-3', dark ? 'border-white/10' : 'border-neutral-200')}>
          <div className="font-semibold">{title}</div>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-black/10" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, side = 'right' }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; side?: 'right' | 'left' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex bg-black/30" onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={cx('flex h-full w-full max-w-md flex-col bg-white shadow-2xl', side === 'right' ? 'ml-auto' : 'mr-auto')}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="font-semibold">{title}</div>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-black/10" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-neutral-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-neutral-400">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

export function Badge({ children, color = 'neutral' }: { children: ReactNode; color?: 'neutral' | 'green' | 'yellow' | 'red' | 'blue' | 'brand' | 'purple' }) {
  const c = {
    neutral: 'bg-neutral-100 text-neutral-700',
    green: 'bg-emerald-100 text-emerald-700',
    yellow: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-700',
    blue: 'bg-sky-100 text-sky-700',
    brand: 'bg-brand/10 text-brand',
    purple: 'bg-violet-100 text-violet-700',
  }[color];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', c)}>{children}</span>;
}

export function Avatar({ name, id, size = 32 }: { name: string; id: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: colorFor(id), fontSize: size * 0.38 }}
    >
      {initials(name || '?')}
    </span>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs, dark }: { value: T; onChange: (v: T) => void; tabs: { id: T; label: ReactNode }[]; dark?: boolean }) {
  return (
    <div className={cx('flex gap-1 rounded-xl p-1', dark ? 'bg-white/5' : 'bg-neutral-100')}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={cx(
            'flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition',
            value === t.id ? (dark ? 'bg-white/15 text-white' : 'bg-white text-neutral-900 shadow') : dark ? 'text-white/60 hover:text-white' : 'text-neutral-500 hover:text-neutral-800',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="p-8 text-center text-sm text-neutral-400">{children}</div>;
}

// ---------- toasts ----------
type Toast = { id: number; text: ReactNode; kind: 'info' | 'success' | 'error'; action?: { label: string; onClick: () => void } };
let push: ((t: Omit<Toast, 'id'>) => void) | null = null;
export const toast = (text: ReactNode, kind: Toast['kind'] = 'info', action?: Toast['action']) => push?.({ text, kind, action });

export function Toaster() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => {
    push = (t) => {
      const id = Date.now() + Math.random();
      setList((l) => [...l, { ...t, id }]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), t.action ? 12000 : 4500);
    };
    return () => {
      push = null;
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3">
      {list.map((t) => (
        <div
          key={t.id}
          className={cx(
            'pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white shadow-xl',
            t.kind === 'error' ? 'bg-red-600' : t.kind === 'success' ? 'bg-emerald-600' : 'bg-neutral-900',
          )}
        >
          <div className="flex-1">{t.text}</div>
          {t.action && (
            <button
              className="rounded-md bg-white/20 px-2 py-1 text-xs font-semibold hover:bg-white/30"
              onClick={() => {
                t.action!.onClick();
                setList((l) => l.filter((x) => x.id !== t.id));
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
