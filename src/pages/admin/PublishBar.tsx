import { Copy, Globe } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EVENT_ID, eventLink, IS_SAAS } from '../../lib/eventScope';
import { cx, toast } from '../../components/ui';

/** SaaS: publish / unpublish this event and copy its link (sidebar of the event admin). */
export function PublishBar() {
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    if (!IS_SAAS) return;
    import('../../lib/platform').then(async ({ platform }) => {
      const mine = await platform.myEvents();
      setStatus(mine.find((e) => e.id === EVENT_ID)?.status ?? null);
    });
  }, []);
  if (!IS_SAAS || !status) return null;
  const live = status === 'live';
  return (
    <div className="mt-2 space-y-1.5">
      <button
        className={cx('flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold', live ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-400 text-black')}
        onClick={async () => {
          const next = live ? 'draft' : 'live';
          if (next === 'live' && !confirm('Publish this event? Guests can then enter with the link.')) return;
          const { platform } = await import('../../lib/platform');
          await platform.setStatus(EVENT_ID, next);
          setStatus(next);
          toast(next === 'live' ? 'Published – share your link!' : 'Back to draft', 'success');
        }}
      >
        <Globe size={13} /> {live ? 'Published · click to unpublish' : 'Draft · Publish event'}
      </button>
      <button
        className="flex w-full items-center gap-1 truncate text-[11px] text-white/60 hover:text-white"
        onClick={() => navigator.clipboard?.writeText(eventLink(EVENT_ID)).then(() => toast('Link copied', 'success'))}
      >
        <Copy size={11} /> {eventLink(EVENT_ID).replace(/^https?:\/\//, '')}
      </button>
    </div>
  );
}
