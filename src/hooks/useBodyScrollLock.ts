import { useEffect, useRef, type RefObject } from 'react';

let activeLockCount = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';

/**
 * Locks background page scroll (both desktop wheel & mobile touch) while a modal/drawer is open,
 * while still allowing internal scrolling inside `scrollBodyRef`.
 * Supports nested/stacked overlays via ref-counting.
 */
export function useBodyScrollLock(
  open: boolean,
  overlayRef: RefObject<HTMLElement | null>,
  scrollBodyRef?: RefObject<HTMLElement | null>,
  onEscape?: () => void
) {
  const touchStartYRef = useRef<number>(0);

  useEffect(() => {
    if (!open) return;

    if (activeLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    activeLockCount += 1;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscape) onEscape();
    };
    if (onEscape) {
      document.addEventListener('keydown', onKeyDown);
    }

    const overlayEl = overlayRef.current;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!e.cancelable) return;
      const bodyEl = scrollBodyRef?.current;
      const target = e.target as Node | null;
      if (!bodyEl || !target || !bodyEl.contains(target)) {
        e.preventDefault();
        return;
      }
      if (bodyEl.scrollHeight <= bodyEl.clientHeight) {
        e.preventDefault();
        return;
      }
      const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
      const dy = currentY - touchStartYRef.current;
      const atTop = bodyEl.scrollTop <= 0;
      const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1;
      if ((atTop && dy > 0) || (atBottom && dy < 0)) {
        e.preventDefault();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.cancelable) return;
      const bodyEl = scrollBodyRef?.current;
      const target = e.target as Node | null;
      if (!bodyEl || !target || !bodyEl.contains(target)) {
        e.preventDefault();
        return;
      }
      if (bodyEl.scrollHeight <= bodyEl.clientHeight) {
        e.preventDefault();
        return;
      }
      const atTop = bodyEl.scrollTop <= 0;
      const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1;
      if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) {
        e.preventDefault();
      }
    };

    if (overlayEl) {
      overlayEl.addEventListener('touchstart', onTouchStart, { passive: true });
      overlayEl.addEventListener('touchmove', onTouchMove, { passive: false });
      overlayEl.addEventListener('wheel', onWheel, { passive: false });
    }

    return () => {
      if (onEscape) {
        document.removeEventListener('keydown', onKeyDown);
      }
      if (overlayEl) {
        overlayEl.removeEventListener('touchstart', onTouchStart);
        overlayEl.removeEventListener('touchmove', onTouchMove);
        overlayEl.removeEventListener('wheel', onWheel);
      }
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
        document.documentElement.style.overflow = savedHtmlOverflow;
      }
    };
  }, [open, overlayRef, scrollBodyRef, onEscape]);
}
