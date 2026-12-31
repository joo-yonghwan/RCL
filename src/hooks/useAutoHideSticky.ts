import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Keeps a sticky sub-header visible at the top of the page, reveals it smoothly
 * whenever the user scrolls up or down, and fades it out after scrolling stops.
 */
export function useAutoHideSticky(hideDelayMs = 1600) {
  const [visible, setVisible] = useState(true);
  const timerRef = useRef<number | null>(null);
  const hoveringRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearTimer();
    if (window.scrollY <= 80 || hoveringRef.current) {
      setVisible(true);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      if (window.scrollY > 80 && !hoveringRef.current) {
        setVisible(false);
      }
    }, hideDelayMs);
  }, [clearTimer, hideDelayMs]);

  const keepAlive = useCallback(() => {
    setVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    const onScroll = () => {
      setVisible(true);
      scheduleHide();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimer();
    };
  }, [clearTimer, scheduleHide]);

  const bindStickyProps = {
    onMouseEnter: () => {
      hoveringRef.current = true;
      clearTimer();
      setVisible(true);
    },
    onMouseLeave: () => {
      hoveringRef.current = false;
      scheduleHide();
    },
    onTouchStart: () => {
      keepAlive();
    },
    onClick: () => {
      keepAlive();
    },
  };

  return { visible, bindStickyProps };
}
