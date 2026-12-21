import { useEffect, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

const MENU_ROOM = 220;

// A row's "more actions" menu. It is fixed to the window so a table's scroll box
// cannot clip it, opens upward near the bottom of the screen, and closes on any
// choice, an outside click, Escape, scrolling, or resizing.
export default function RowMenu({ label, children, className = 'p-1.5' }) {
  const [anchor, setAnchor] = useState(null);

  useEffect(() => {
    if (!anchor) return undefined;
    const close = () => setAnchor(null);
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchor]);

  const place = anchor && {
    right: Math.max(8, window.innerWidth - anchor.right),
    ...(anchor.bottom + MENU_ROOM > window.innerHeight
      ? { bottom: window.innerHeight - anchor.top + 4 }
      : { top: anchor.bottom + 4 }),
  };

  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setAnchor(anchor ? null : { top: box.top, bottom: box.bottom, right: box.right });
        }}
        className={`rounded-lg text-[#766E84] hover:bg-[#F1EFF5] hover:text-[#1E1926] cursor-pointer ${className}`}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {anchor && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setAnchor(null)} />
          <div
            className="fixed z-50 w-44 rounded-xl border border-[#ECE9F1] bg-white py-1.5 text-left shadow-xl"
            style={place}
            onClick={() => setAnchor(null)}
          >
            {children}
          </div>
        </>
      )}
    </>
  );
}
