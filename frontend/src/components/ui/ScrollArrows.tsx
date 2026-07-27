import { useEffect, useState } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';

/** Scrollbars are hidden globally; these fixed arrows appear at the top/bottom
 *  right whenever the page overflows and scroll it one screen per click. */
export function ScrollArrows() {
  const [canUp, setCanUp] = useState(false);
  const [canDown, setCanDown] = useState(false);

  useEffect(() => {
    const update = () => {
      const el = document.documentElement;
      setCanUp(window.scrollY > 8);
      setCanDown(window.scrollY + window.innerHeight < el.scrollHeight - 8);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const obs = new MutationObserver(update);   // async lists change page height
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      obs.disconnect();
    };
  }, []);

  const scroll = (dir: number) => window.scrollBy({ top: dir * window.innerHeight * 0.8, behavior: 'smooth' });
  const cls = 'fixed right-4 z-50 p-2 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)] shadow-lg transition-colors';

  return (
    <>
      {canUp && (
        <button onClick={() => scroll(-1)} aria-label="Scroll up" data-announce="Scroll up button" className={`${cls} top-20`}>
          <ChevronUp size={20} />
        </button>
      )}
      {canDown && (
        <button onClick={() => scroll(1)} aria-label="Scroll down" data-announce="Scroll down button" className={`${cls} bottom-4`}>
          <ChevronDown size={20} />
        </button>
      )}
    </>
  );
}
