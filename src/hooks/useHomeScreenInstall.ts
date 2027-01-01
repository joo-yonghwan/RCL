import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type MobilePlatform = 'ios' | 'android' | 'other';

const DISMISS_STORAGE_KEY = 'rcl.a2hs.dismissed';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

function detectPlatform(): MobilePlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /KAKAOTALK|NAVER|BAND|Instagram|FBAN|FBAV|Line/i.test(ua);
}

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function useHomeScreenInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(detectStandalone);
  const [overviewDismissed, setOverviewDismissed] = useState<boolean>(readDismissed);
  const [guideOpen, setGuideOpen] = useState(false);
  const [installToast, setInstallToast] = useState<string | null>(null);
  const platform = detectPlatform();
  const isInAppBrowser = detectInAppBrowser();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = () => setIsStandalone(detectStandalone());
    mq?.addEventListener?.('change', onDisplayModeChange);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setOverviewDismissed(true);
      try {
        localStorage.setItem(DISMISS_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
      setInstallToast('홈 화면에 RCL 바로가기가 추가되었습니다!');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      mq?.removeEventListener?.('change', onDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!installToast) return;
    const t = window.setTimeout(() => setInstallToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [installToast]);

  const dismissOverviewBanner = useCallback(() => {
    setOverviewDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const resetOverviewBanner = useCallback(() => {
    setOverviewDismissed(false);
    try {
      localStorage.removeItem(DISMISS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setOverviewDismissed(true);
          try {
            localStorage.setItem(DISMISS_STORAGE_KEY, '1');
          } catch {
            // ignore
          }
          setInstallToast('홈 화면에 RCL 바로가기가 추가되었습니다!');
        }
      } catch {
        setGuideOpen(true);
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    setGuideOpen(true);
  }, [deferredPrompt]);

  const closeGuide = useCallback(() => setGuideOpen(false), []);

  return {
    isStandalone,
    canNativePrompt: Boolean(deferredPrompt),
    platform,
    isInAppBrowser,
    overviewDismissed,
    showOverviewBanner: !isStandalone && !overviewDismissed,
    guideOpen,
    installToast,
    triggerInstall,
    dismissOverviewBanner,
    resetOverviewBanner,
    closeGuide,
  };
}
