import { useEffect, useMemo, useState } from 'react';
import { FeedbackDrawer } from './components/FeedbackDrawer';
import { GlossaryDrawer } from './components/GlossaryDrawer';
import { InviteOnboardingModal } from './components/InviteOnboardingModal';
import { MetricInfoModal } from './components/MetricInfoModal';
import { Shell } from './components/Shell';
import {
  CURRENT_USER_UID,
  INITIAL_FEEDBACK,
  INITIAL_GRAN_FONDOS,
  INITIAL_INVITES,
  INITIAL_RIDERS,
  SIMULATED_TODAY,
} from './data/mock2027Data';
import type {
  CrewInvite,
  FeedbackCategory,
  FeedbackItem,
  FeedbackStatus,
  GranFondoEvent,
  RiderProfile,
  TabId,
  ThemeMode,
  UserRole,
} from './types';
import { CompareRhythmTab } from './views/CompareRhythmTab';
import { EngineTab } from './views/EngineTab';
import { GranFondoTab } from './views/GranFondoTab';
import { MyRideTab } from './views/MyRideTab';
import { OverviewTab } from './views/OverviewTab';

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('rcl.theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'dark';
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [riders, setRiders] = useState<RiderProfile[]>(INITIAL_RIDERS);
  const [currentRole, setCurrentRole] = useState<UserRole>('admin');
  const [granFondos, setGranFondos] = useState<GranFondoEvent[]>(INITIAL_GRAN_FONDOS);
  const [selectedEventId, setSelectedEventId] = useState<string>(INITIAL_GRAN_FONDOS[0].id);
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItem[]>(INITIAL_FEEDBACK);
  const [invites, setInvites] = useState<CrewInvite[]>(INITIAL_INVITES);

  // Overlays & Drawers
  const [activeMetricInfoId, setActiveMetricInfoId] = useState<string | null>(null);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('rcl.theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const currentUser = useMemo(
    () => riders.find((r) => r.uid === CURRENT_USER_UID) ?? riders[0],
    [riders]
  );

  const openFeedbackCount = useMemo(
    () => feedbackItems.filter((f) => f.status !== 'completed').length,
    [feedbackItems]
  );

  const connectedStravaCount = useMemo(
    () => riders.filter((r) => r.stravaConnected).length,
    [riders]
  );

  // Gran Fondo RSVP toggle
  const handleToggleRsvp = (eventId: string, courseId: string) => {
    setGranFondos((prev) =>
      prev.map((ev) => {
        if (ev.id !== eventId) return ev;
        const existing = ev.rsvps.find((r) => r.uid === currentUser.uid);
        if (existing) {
          return {
            ...ev,
            rsvps: ev.rsvps.map((r) =>
              r.uid === currentUser.uid ? { ...r, attending: !r.attending, courseId } : r
            ),
          };
        }
        return {
          ...ev,
          rsvps: [
            ...ev.rsvps,
            { uid: currentUser.uid, courseId, attending: true, targetTimeMin: 300 },
          ],
        };
      })
    );
  };

  const handleUpdateRsvpCourse = (eventId: string, courseId: string, targetTimeMin: number) => {
    setGranFondos((prev) =>
      prev.map((ev) => {
        if (ev.id !== eventId) return ev;
        return {
          ...ev,
          rsvps: ev.rsvps.map((r) =>
            r.uid === currentUser.uid ? { ...r, courseId, targetTimeMin } : r
          ),
        };
      })
    );
  };

  const handleAddGranFondo = (payload: {
    title: string;
    eventDate: string;
    location: string;
    courseName: string;
    distanceKm: number;
    elevationM: number;
    cutoffHours: number;
    isFeatured: boolean;
  }) => {
    if (currentRole !== 'admin') return;
    const id = `gf-${Date.now()}`;
    const courseId = `${id}-main`;
    const newEvent: GranFondoEvent = {
      id,
      title: payload.title,
      eventDate: payload.eventDate,
      location: payload.location,
      isFeatured: payload.isFeatured,
      courses: [
        {
          id: courseId,
          name: payload.courseName,
          distanceKm: payload.distanceKm,
          elevationM: payload.elevationM,
          cutoffHours: payload.cutoffHours,
        },
      ],
      rsvps: [{ uid: currentUser.uid, courseId, attending: true, targetTimeMin: 360 }],
      results: [],
    };
    setGranFondos((prev) => {
      const base = payload.isFeatured
        ? prev.map((e) => ({ ...e, isFeatured: false }))
        : prev;
      return [...base, newEvent];
    });
    setSelectedEventId(id);
  };

  const handleGoToGranFondo = (eventId: string) => {
    setSelectedEventId(eventId);
    setActiveTab('granfondo');
  };

  // Feedback CRUD
  const handleCreateFeedback = (payload: {
    category: FeedbackCategory;
    title: string;
    description: string;
  }) => {
    const item: FeedbackItem = {
      id: `fb-${Date.now()}`,
      uid: currentUser.uid,
      authorName: currentUser.name,
      category: payload.category,
      title: payload.title,
      description: payload.description,
      status: 'received',
      upvoterUids: [currentUser.uid],
      createdAt: SIMULATED_TODAY,
    };
    setFeedbackItems((prev) => [item, ...prev]);
  };

  const handleToggleFeedbackUpvote = (id: string) => {
    setFeedbackItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const has = item.upvoterUids.includes(currentUser.uid);
        return {
          ...item,
          upvoterUids: has
            ? item.upvoterUids.filter((u) => u !== currentUser.uid)
            : [...item.upvoterUids, currentUser.uid],
        };
      })
    );
  };

  const handleUpdateFeedbackStatus = (
    id: string,
    status: FeedbackStatus,
    adminNote?: string
  ) => {
    if (currentRole !== 'admin') return;
    setFeedbackItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status, adminNote } : item))
    );
  };

  // User Settings & Strava
  const handleUpdateGoals = (distanceKm: number, elevationM: number) => {
    setRiders((prev) =>
      prev.map((r) =>
        r.uid === currentUser.uid ? { ...r, goals2027: { distanceKm, elevationM } } : r
      )
    );
  };

  const handleUpdatePrivateSettings = (payload: {
    weightKg: number | null;
    ftpWatts: number | null;
    maxHr: number | null;
    shareInCrew: boolean;
    shareWkg: boolean;
  }) => {
    setRiders((prev) =>
      prev.map((r) => {
        if (r.uid !== currentUser.uid) return r;
        const ftpWPerKg =
          r.sensor.hasPower && payload.weightKg && payload.ftpWatts
            ? Math.round((payload.ftpWatts / payload.weightKg) * 100) / 100
            : r.sensor.ftpWPerKg;
        const wPerKg =
          r.sensor.hasPower && payload.weightKg && r.sensor.avgNpWatts
            ? Math.round((r.sensor.avgNpWatts / payload.weightKg) * 100) / 100
            : r.sensor.wPerKg;
        return {
          ...r,
          shareInCrew: payload.shareInCrew,
          shareWkg: payload.shareWkg,
          privateSettings: {
            weightKg: payload.weightKg,
            ftpWatts: payload.ftpWatts,
            maxHr: payload.maxHr,
          },
          sensor: {
            ...r.sensor,
            ftpWPerKg,
            wPerKg,
          },
        };
      })
    );
  };

  const handleManualSync = () => {
    const nowLabel = '방금 전 (2027-04-25)';
    setRiders((prev) =>
      prev.map((r) => (r.uid === currentUser.uid ? { ...r, lastSyncedAt: nowLabel } : r))
    );
  };

  const handleToggleStravaConnection = () => {
    setRiders((prev) =>
      prev.map((r) =>
        r.uid === currentUser.uid
          ? { ...r, stravaConnected: !r.stravaConnected, lastSyncedAt: '방금 전' }
          : r
      )
    );
  };

  // Admin Email Invite creation
  const handleCreateInvite = (email: string): CrewInvite => {
    const num = Math.floor(100000 + Math.random() * 900000);
    const inv: CrewInvite = {
      code: `RCL-${num}`,
      email,
      createdAt: SIMULATED_TODAY,
      expiresAt: '2027-05-02',
      status: 'pending',
    };
    setInvites((prev) => [inv, ...prev]);
    return inv;
  };

  return (
    <>
      <Shell
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenGlossary={() => setGlossaryOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        openFeedbackCount={openFeedbackCount}
        lastSyncedLabel={currentUser.lastSyncedAt}
      >
        {activeTab === 'overview' && (
          <OverviewTab
            riders={riders}
            currentUser={currentUser}
            granFondos={granFondos}
            theme={theme}
            onSelectMetricInfo={setActiveMetricInfoId}
            onToggleRsvp={handleToggleRsvp}
            onGoToGranFondo={handleGoToGranFondo}
          />
        )}

        {activeTab === 'granfondo' && (
          <GranFondoTab
            events={granFondos}
            selectedEventId={selectedEventId}
            onSelectEventId={setSelectedEventId}
            riders={riders}
            currentUser={currentUser}
            currentRole={currentRole}
            theme={theme}
            onToggleRsvp={handleToggleRsvp}
            onUpdateRsvpCourse={handleUpdateRsvpCourse}
            onAddEvent={handleAddGranFondo}
            onSelectMetricInfo={setActiveMetricInfoId}
          />
        )}

        {activeTab === 'compare' && (
          <CompareRhythmTab
            riders={riders}
            theme={theme}
            onSelectMetricInfo={setActiveMetricInfoId}
          />
        )}

        {activeTab === 'engine' && (
          <EngineTab
            riders={riders}
            currentUser={currentUser}
            theme={theme}
            onSelectMetricInfo={setActiveMetricInfoId}
          />
        )}

        {activeTab === 'myride' && (
          <MyRideTab
            currentUser={currentUser}
            currentRole={currentRole}
            onToggleRolePreview={() =>
              setCurrentRole((r) => (r === 'admin' ? 'member' : 'admin'))
            }
            connectedStravaCount={connectedStravaCount}
            onUpdateGoals={handleUpdateGoals}
            onUpdatePrivateSettings={handleUpdatePrivateSettings}
            onManualSync={handleManualSync}
            onToggleStravaConnection={handleToggleStravaConnection}
            invites={invites}
            onCreateInvite={handleCreateInvite}
            onOpenOnboardingPreview={() => setOnboardingOpen(true)}
            feedbackItems={feedbackItems}
            onCreateFeedback={handleCreateFeedback}
            onToggleFeedbackUpvote={handleToggleFeedbackUpvote}
            onUpdateFeedbackStatus={handleUpdateFeedbackStatus}
            onSelectMetricInfo={setActiveMetricInfoId}
          />
        )}
      </Shell>

      <MetricInfoModal
        metricId={activeMetricInfoId}
        onClose={() => setActiveMetricInfoId(null)}
      />

      <GlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

      <FeedbackDrawer
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        items={feedbackItems}
        currentUid={currentUser.uid}
        currentRole={currentRole}
        onCreate={handleCreateFeedback}
        onToggleUpvote={handleToggleFeedbackUpvote}
        onUpdateStatus={handleUpdateFeedbackStatus}
      />

      <InviteOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        validCodes={invites.filter((i) => i.status === 'pending').map((i) => i.code)}
      />
    </>
  );
}

export default App;
