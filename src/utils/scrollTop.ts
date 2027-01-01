/**
 * Reliably scrolls the viewport to the very top across mobile Safari/Chrome and desktop browsers,
 * including immediately after React commits a new tab or sub-menu view.
 */
export function scrollToPageTop(): void {
  if (typeof window === 'undefined') return;
  const reset = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  };
  reset();
  window.requestAnimationFrame(reset);
}
