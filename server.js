import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  sendAdminApprovalRequestEmail,
  sendAdminInviteNoticeEmail,
  sendCrewInviteEmail,
} from './server/emailInvite.js';
import {
  aggregate2027Activities,
  computeContinuousCyclingTenure,
  matchGranFondoRaceResults,
} from './server/stravaAggregator.js';
import {
  appendRclSummaryToDescription,
  formatRclStravaSummary,
  hasRclSummary,
} from './server/stravaDescription.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));

// Initialize Firebase Admin SDK with ADC (works automatically on Cloud Run & gcloud ADC)
const adminApp =
  getApps()[0] ||
  initializeApp({
    projectId: firebaseConfig.projectId,
    ...(process.env.FIREBASE_SERVICE_ACCOUNT_JSON
      ? { credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) }
      : {}),
  });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const distDir = path.join(__dirname, 'dist');

function readServerAppVersion() {
  try {
    const versionTs = fs.readFileSync(path.join(__dirname, 'src', 'version.ts'), 'utf8');
    const m = versionTs.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    if (m && m[1]) return m[1];
  } catch {
    // fallback to package.json
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    if (pkg?.version) return `v${pkg.version}`;
  } catch {
    // ignore
  }
  return 'v0.91.6b';
}
const SERVER_APP_VERSION = readServerAppVersion();

const RIDER_COLORS = [
  '#FC4C02',
  '#2563EB',
  '#16A34A',
  '#9333EA',
  '#E11D48',
  '#CA8A04',
  '#0D9488',
  '#DB2777',
  '#92400E',
  '#475569',
];
const STRAVA_2027_AFTER_EPOCH = Math.floor(Date.UTC(2027, 0, 1, 0, 0, 0) / 1000);
const OAUTH_STATE_SECRET = process.env.STRAVA_STATE_SECRET || process.env.STRAVA_CLIENT_SECRET || 'rcl-2027-oauth-state';
const ADMIN_EMAILS = new Set(
  String(process.env.ADMIN_EMAILS || 'krcoba@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

const DEFAULT_GRAN_FONDOS = [
  {
    id: 'gf-seorak-2027',
    title: '설악 그란폰도 2027',
    eventDate: '2027-05-29',
    location: '강원 인제군 상남면',
    isFeatured: true,
    courses: [
      { id: 'seorak-gran', name: '그란폰도 (208km)', distanceKm: 208, elevationM: 3600, cutoffHours: 12 },
      { id: 'seorak-medio', name: '메디오폰도 (105km)', distanceKm: 105, elevationM: 2050, cutoffHours: 7 },
    ],
  },
];

const REMOVED_LEGACY_GRAN_FONDO_IDS = ['gf-hwacheon-2027', 'gf-baekdu-2027'];

app.use(express.json({ limit: '512kb' }));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

function getPublicOrigin(req) {
  if (process.env.APP_PUBLIC_URL) return process.env.APP_PUBLIC_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function makeInitials(name = '') {
  const clean = name.trim();
  if (!clean) return '크루';
  if (/^[가-힣]+$/.test(clean) && clean.length >= 2) return clean.slice(-2);
  return clean.slice(0, 2).toUpperCase();
}

function formatStravaName(athlete) {
  if (!athlete || typeof athlete !== 'object') return '';
  const first = String(athlete.firstname || '').trim();
  const last = String(athlete.lastname || '').trim();
  const username = String(athlete.username || '').trim();
  if (first && last) {
    // Korean names: 성 + 이름 (no space) when both are Hangul
    if (/^[가-힣]+$/.test(first) && /^[가-힣]+$/.test(last)) {
      return `${last}${first}`.slice(0, 40);
    }
    return `${first} ${last}`.slice(0, 40);
  }
  return (first || last || username).slice(0, 40);
}

function signState(payloadObj) {
  const encoded = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', OAUTH_STATE_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyState(stateStr) {
  if (!stateStr || !stateStr.includes('.')) return null;
  const [encoded, sig] = stateStr.split('.');
  const expected = crypto.createHmac('sha256', OAUTH_STATE_SECRET).update(encoded).digest('base64url');
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.uid || Date.now() - Number(parsed.ts || 0) > 15 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '로그인이 필요합니다.' });
  }
  const idToken = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.authUser = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      error: '인증 토큰 검증에 실패했습니다.',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function requireCrew(req, res, next) {
  const snap = await db.collection('users').doc(req.authUser.uid).get();
  if (!snap.exists || snap.data()?.crewMember !== true) {
    return res.status(403).json({ error: '크루 초대 코드 승인이 필요합니다.' });
  }
  req.crewUser = snap.data();
  return next();
}

async function requireAdmin(req, res, next) {
  if (req.crewUser?.role !== 'admin') {
    return res.status(403).json({ error: '관리자(Admin) 전용 기능입니다.' });
  }
  return next();
}

async function ensureDefaultGranFondos(adminUid) {
  // Remove legacy default events requested to be deleted
  for (const legacyId of REMOVED_LEGACY_GRAN_FONDO_IDS) {
    await db.collection('granFondos').doc(legacyId).delete().catch(() => {});
    const [rsvps, results] = await Promise.all([
      db.collection('granFondoRsvps').where('eventId', '==', legacyId).get(),
      db.collection('granFondoResults').where('eventId', '==', legacyId).get(),
    ]);
    if (!rsvps.empty || !results.empty) {
      const b = db.batch();
      rsvps.docs.forEach((d) => b.delete(d.ref));
      results.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  }
  const seorakRef = db.collection('granFondos').doc('gf-seorak-2027');
  const seorakSnap = await seorakRef.get();
  if (seorakSnap.exists && seorakSnap.data()?.eventDate === '2027-05-15') {
    await seorakRef.set({ eventDate: '2027-05-29' }, { merge: true });
  }
  const existing = await db.collection('granFondos').limit(1).get();
  if (!existing.empty) return;
  const batch = db.batch();
  const nowIso = new Date().toISOString();
  for (const ev of DEFAULT_GRAN_FONDOS) {
    batch.set(db.collection('granFondos').doc(ev.id), {
      ...ev,
      createdBy: adminUid,
      createdAt: nowIso,
    });
  }
  await batch.commit();
}

async function refreshStravaTokenIfNeeded(uid, tokenData) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (Number(tokenData.expiresAt) > nowSec + 300) {
    return tokenData.accessToken;
  }
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET 환경변수가 설정되지 않았습니다.');
  }
  const resp = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: tokenData.refreshToken,
    }),
  });
  if (!resp.ok) {
    if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
      await db
        .collection('stravaTokens')
        .doc(uid)
        .set(
          {
            needsReauth: true,
            lastAuthError: `token_refresh_${resp.status}`,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});
    }
    throw new Error(`Strava 토큰 갱신 실패 (${resp.status})`);
  }
  const data = await resp.json();
  await db.collection('stravaTokens').doc(uid).set(
    {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Number(data.expires_at),
      needsReauth: false,
      lastAuthError: '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
  return data.access_token;
}

async function syncStravaForUid(uid, options = {}) {
  const tokenSnap = await db.collection('stravaTokens').doc(uid).get();
  if (!tokenSnap.exists) {
    throw new Error('연결된 Strava 토큰이 없습니다.');
  }
  const accessToken = await refreshStravaTokenIfNeeded(uid, tokenSnap.data());

  // Paginated fetch of 2025~2027 activities (200 per page)
  const after2025Epoch = Math.floor(Date.UTC(2025, 0, 1, 0, 0, 0) / 1000);
  const allActivities = [];
  for (let page = 1; page <= 12; page++) {
    const url = `https://www.strava.com/api/v3/athlete/activities?after=${after2025Epoch}&per_page=200&page=${page}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        await db
          .collection('stravaTokens')
          .doc(uid)
          .set(
            {
              needsReauth: true,
              lastAuthError: `activities_${resp.status}`,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          )
          .catch(() => {});
      }
      throw new Error(`Strava 활동 조회 실패 (${resp.status})`);
    }
    const batch = await resp.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    allActivities.push(...batch);
    if (batch.length < 200) break;
  }

  const [userSnap, privSnap, gfSnap, rsvpSnap] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('userPrivateSettings').doc(uid).get(),
    db.collection('granFondos').get(),
    db.collection('granFondoRsvps').where('ownerId', '==', uid).get(),
  ]);

  const userData = userSnap.data() || {};
  const privData = privSnap.exists ? privSnap.data() : {};
  const nowDate = new Date();

  // Aggregate strictly in memory for 2025, 2026, and 2027; discard raw activities/GPS!
  const summary2025 = aggregate2027Activities(allActivities, {
    seasonYear: 2025,
    privateSettings: privData,
    shareWkg: Boolean(userData.shareWkg),
    nowDate,
  });
  const summary2026 = aggregate2027Activities(allActivities, {
    seasonYear: 2026,
    privateSettings: privData,
    shareWkg: Boolean(userData.shareWkg),
    nowDate,
  });
  const summary2027 = aggregate2027Activities(allActivities, {
    seasonYear: 2027,
    privateSettings: privData,
    shareWkg: Boolean(userData.shareWkg),
    nowDate,
  });

  await Promise.all([
    db.collection('seasonSummaries').doc(`2025_${uid}`).set({
      ...summary2025,
      uid,
      season: 2025,
    }),
    db.collection('seasonSummaries').doc(`2026_${uid}`).set({
      ...summary2026,
      uid,
      season: 2026,
    }),
    db.collection('seasonSummaries').doc(`2027_${uid}`).set({
      ...summary2027,
      uid,
      season: 2027,
    }),
  ]);
  const summary = nowDate.getUTCFullYear() >= 2027 ? summary2027 : summary2026;

  // Fetch Strava athlete profile (name, avatar, location, primary bike gear, first ride date, all-time totals)
  let stravaDisplayName = '';
  let stravaAvatarUrl = '';
  let stravaLocation = '';
  let stravaBike = '';
  let stravaFirstRideAt = '';
  let stravaAthleteId = null;
  let stravaProfileWeightKg = null;
  let stravaAllTimeRides = null;
  let stravaAllTimeDistanceKm = null;
  let stravaAllTimeElevationM = null;
  let stravaBiggestRideKm = null;
  try {
    const athResp = await fetch('https://www.strava.com/api/v3/athlete', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (athResp.ok) {
      const athData = await athResp.json();
      if (athData?.id) stravaAthleteId = athData.id;
      if (typeof athData?.weight === 'number' && athData.weight >= 20 && athData.weight <= 250) {
        stravaProfileWeightKg = Math.round(athData.weight * 10) / 10;
      }
      stravaDisplayName = formatStravaName(athData);
      const rawAvatar = String(athData.profile || athData.profile_medium || '').trim();
      if (rawAvatar.startsWith('http://') || rawAvatar.startsWith('https://')) {
        stravaAvatarUrl = rawAvatar;
      }
      stravaLocation = [athData.city, athData.state, athData.country]
        .map((v) => String(v || '').trim())
        .filter(Boolean)
        .join(', ');
      if (Array.isArray(athData.bikes) && athData.bikes.length > 0) {
        const primaryBike = athData.bikes.find((b) => b && b.primary) || athData.bikes[0];
        if (primaryBike?.name) {
          stravaBike = String(primaryBike.name).trim();
        }
      }
    }
  } catch {
    // non-fatal; keep existing profile fields
  }

  // Store Strava profile weight strictly inside owner-only userPrivateSettings (never public users doc)
  if (typeof stravaProfileWeightKg === 'number') {
    await db
      .collection('userPrivateSettings')
      .doc(uid)
      .set(
        {
          ownerId: uid,
          stravaProfileWeightKg,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      )
      .catch(() => {});
  }

  // Fetch all-time Strava ride stats (1 lightweight API call)
  if (stravaAthleteId) {
    try {
      const statsResp = await fetch(
        `https://www.strava.com/api/v3/athletes/${stravaAthleteId}/stats`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (statsResp.ok) {
        const statsData = await statsResp.json();
        const allRide = statsData?.all_ride_totals;
        if (allRide && typeof allRide.count === 'number') {
          stravaAllTimeRides = Math.round(allRide.count);
        }
        if (allRide && typeof allRide.distance === 'number') {
          stravaAllTimeDistanceKm = Math.round(allRide.distance / 1000);
        }
        if (allRide && typeof allRide.elevation_gain === 'number') {
          stravaAllTimeElevationM = Math.round(allRide.elevation_gain);
        }
        if (typeof statsData?.biggest_ride_distance === 'number' && statsData.biggest_ride_distance > 0) {
          stravaBiggestRideKm = Math.round(statsData.biggest_ride_distance / 1000);
        }
      }
    } catch {
      // non-fatal
    }
  }

  // Compute accurate cycling tenure AND tenure-window stats (rides, distance, elevation, biggest ride)
  // strictly on/after the continuous tenure start date (stopping at any >=365 day cycling gap).
  let stravaLastRideAt = '';
  let stravaTenureRestarted = false;
  let stravaTenureComputedAt = '';
  let stravaPre2025TenureTotals = null;
  let tenureStatsExact = false;
  try {
    const prevVersion = Number(userData.stravaTenureVersion) || 0;
    const prevComputedMs = Date.parse(String(userData.stravaTenureComputedAt || ''));
    const needsFullTenureScan =
      Boolean(options.forceTenureScan) ||
      prevVersion < 3 ||
      !userData.stravaFirstRideAt ||
      !Number.isFinite(prevComputedMs) ||
      Date.now() - prevComputedMs > 30 * 86400000;

    if (needsFullTenureScan) {
      const tenurePool = [];
      let reachedEndOfHistory = false;
      for (let page = 1; page <= 15; page++) {
        const resp = await fetch(
          `https://www.strava.com/api/v3/athlete/activities?per_page=200&page=${page}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!resp.ok) break;
        const batch = await resp.json();
        if (!Array.isArray(batch) || batch.length === 0) {
          reachedEndOfHistory = true;
          break;
        }
        tenurePool.push(...batch);
        const partial = computeContinuousCyclingTenure(tenurePool, { gapDays: 365 });
        if (partial.stoppedAtGap) {
          reachedEndOfHistory = true;
          break;
        }
        if (batch.length < 200) {
          reachedEndOfHistory = true;
          break;
        }
      }
      const computed = computeContinuousCyclingTenure(tenurePool, { gapDays: 365 });
      if (computed.effectiveStartIso) {
        stravaFirstRideAt = computed.effectiveStartIso;
        stravaLastRideAt = computed.lastRideIso;
        stravaTenureRestarted = computed.hasGapRestart;
        stravaTenureComputedAt = new Date().toISOString();
        if (computed.hasGapRestart || reachedEndOfHistory) {
          // Exact tenure-window totals (excludes all pre-hiatus activities!)
          stravaAllTimeRides = computed.tenureRides;
          stravaAllTimeDistanceKm = computed.tenureDistanceKm;
          stravaAllTimeElevationM = computed.tenureElevationM;
          stravaBiggestRideKm = computed.tenureBiggestRideKm;
          stravaPre2025TenureTotals = {
            rides: computed.pre2025Rides,
            distanceKm: computed.pre2025DistanceKm,
            elevationM: computed.pre2025ElevationM,
            biggestRideKm: computed.pre2025BiggestRideKm,
          };
          tenureStatsExact = true;
        }
      }
    } else {
      // Lightweight incremental check against 2025~2027 activities already fetched
      const recentTenure = computeContinuousCyclingTenure(allActivities, { gapDays: 365 });
      const prevLastRide = String(userData.stravaLastRideAt || '');
      stravaFirstRideAt = String(userData.stravaFirstRideAt || '');
      stravaLastRideAt = recentTenure.lastRideIso || prevLastRide;
      stravaTenureRestarted = Boolean(userData.stravaTenureRestarted);
      if (recentTenure.hasGapRestart && recentTenure.effectiveStartIso) {
        stravaFirstRideAt = recentTenure.effectiveStartIso;
        stravaTenureRestarted = true;
      } else if (recentTenure.effectiveStartIso && prevLastRide) {
        const gapMs =
          Date.parse(`${recentTenure.effectiveStartIso}T00:00:00Z`) -
          Date.parse(`${prevLastRide}T00:00:00Z`);
        if (Number.isFinite(gapMs) && gapMs >= 365 * 86400000) {
          stravaFirstRideAt = recentTenure.effectiveStartIso;
          stravaTenureRestarted = true;
        }
      }

      // Recompute exact tenure totals = cached pre-2025 tenure portion + fresh 2025~2027 rides >= stravaFirstRideAt
      const startCutoff = stravaFirstRideAt || '2025-01-01';
      const post2025InTenure = allActivities.filter((a) => {
        const st = a?.sport_type || a?.type;
        if (st !== 'Ride' && st !== 'VirtualRide') return false;
        const iso = String(a?.start_date_local || a?.start_date || '').slice(0, 10);
        return Boolean(iso) && iso >= startCutoff;
      });
      const postRides = post2025InTenure.length;
      const postDistKm = Math.round(
        post2025InTenure.reduce((s, a) => s + (Number(a.distance) || 0), 0) / 1000
      );
      const postElevM = Math.round(
        post2025InTenure.reduce((s, a) => s + (Number(a.total_elevation_gain) || 0), 0)
      );
      const postBiggestKm = Math.round(
        Math.max(0, ...post2025InTenure.map((a) => Number(a.distance) || 0)) / 1000
      );
      const pre =
        startCutoff >= '2025-01-01'
          ? { rides: 0, distanceKm: 0, elevationM: 0, biggestRideKm: 0 }
          : userData.stravaPre2025TenureTotals && typeof userData.stravaPre2025TenureTotals === 'object'
            ? userData.stravaPre2025TenureTotals
            : null;
      if (pre) {
        stravaAllTimeRides = (Number(pre.rides) || 0) + postRides;
        stravaAllTimeDistanceKm = (Number(pre.distanceKm) || 0) + postDistKm;
        stravaAllTimeElevationM = (Number(pre.elevationM) || 0) + postElevM;
        stravaBiggestRideKm = Math.max(Number(pre.biggestRideKm) || 0, postBiggestKm);
        stravaPre2025TenureTotals = pre;
        tenureStatsExact = true;
      }
    }
  } catch {
    // non-fatal; keep fallback
  }

  // Only when history exceeded 3,000 continuous rides without hitting a gap, fall back to Math.max vs fetched 2025~2027
  if (!tenureStatsExact) {
    const startCutoff = stravaFirstRideAt || '1970-01-01';
    const cyclingOnly = allActivities.filter((a) => {
      const st = a?.sport_type || a?.type;
      if (st !== 'Ride' && st !== 'VirtualRide') return false;
      const iso = String(a?.start_date_local || a?.start_date || '').slice(0, 10);
      return Boolean(iso) && iso >= startCutoff;
    });
    if (cyclingOnly.length > 0) {
      const fetchedRides = cyclingOnly.length;
      const fetchedDistKm = Math.round(
        cyclingOnly.reduce((s, a) => s + (Number(a.distance) || 0), 0) / 1000
      );
      const fetchedElevM = Math.round(
        cyclingOnly.reduce((s, a) => s + (Number(a.total_elevation_gain) || 0), 0)
      );
      const fetchedBiggestKm = Math.round(
        Math.max(0, ...cyclingOnly.map((a) => Number(a.distance) || 0)) / 1000
      );
      stravaAllTimeRides = Math.max(stravaAllTimeRides || 0, fetchedRides);
      stravaAllTimeDistanceKm = Math.max(stravaAllTimeDistanceKm || 0, fetchedDistKm);
      stravaAllTimeElevationM = Math.max(stravaAllTimeElevationM || 0, fetchedElevM);
      if (fetchedBiggestKm > 0) {
        stravaBiggestRideKm = Math.max(stravaBiggestRideKm || 0, fetchedBiggestKm);
      }
    }
  }

  const userUpdates = {
    stravaConnected: true,
    lastSyncedAt: summary.syncedAt,
    cacheExpiresAt: summary.cacheExpiresAt,
  };
  if (stravaDisplayName) {
    userUpdates.displayName = stravaDisplayName;
    userUpdates.initials = makeInitials(stravaDisplayName);
  }
  if (stravaAvatarUrl) userUpdates.stravaAvatarUrl = stravaAvatarUrl;
  if (stravaLocation) userUpdates.stravaLocation = stravaLocation;
  if (stravaBike) userUpdates.stravaBike = stravaBike;
  if (stravaFirstRideAt) userUpdates.stravaFirstRideAt = stravaFirstRideAt;
  if (stravaLastRideAt) userUpdates.stravaLastRideAt = stravaLastRideAt;
  userUpdates.stravaTenureRestarted = stravaTenureRestarted;
  if (stravaPre2025TenureTotals) {
    userUpdates.stravaPre2025TenureTotals = stravaPre2025TenureTotals;
  }
  if (stravaTenureComputedAt) {
    userUpdates.stravaTenureComputedAt = stravaTenureComputedAt;
    userUpdates.stravaTenureVersion = 3;
  }
  if (typeof stravaAllTimeRides === 'number') userUpdates.stravaAllTimeRides = stravaAllTimeRides;
  if (typeof stravaAllTimeDistanceKm === 'number') {
    userUpdates.stravaAllTimeDistanceKm = stravaAllTimeDistanceKm;
  }
  if (typeof stravaAllTimeElevationM === 'number') {
    userUpdates.stravaAllTimeElevationM = stravaAllTimeElevationM;
  }
  if (typeof stravaBiggestRideKm === 'number') {
    userUpdates.stravaBiggestRideKm = stravaBiggestRideKm;
  }
  await db.collection('users').doc(uid).set(userUpdates, { merge: true });

  // Match race-day Gran Fondo summaries (uses race-date FTP from biometric history)
  const events = gfSnap.docs.map((d) => d.data());
  const userRsvps = rsvpSnap.docs.map((d) => d.data());
  const matchedResults = matchGranFondoRaceResults(allActivities, events, userRsvps, privData);
  for (const resObj of matchedResults) {
    await db.collection('granFondoResults').doc(`${resObj.eventId}_${uid}`).set({
      uid,
      ...resObj,
      syncedAt: summary.syncedAt,
    });
  }

  return summary;
}

async function purgeUserStravaData(uid) {
  const tokenSnap = await db.collection('stravaTokens').doc(uid).get();
  if (tokenSnap.exists) {
    const accessToken = tokenSnap.data()?.accessToken;
    if (accessToken) {
      fetch('https://www.strava.com/oauth/deauthorize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    }
    await db.collection('stravaTokens').doc(uid).delete();
  }
  await Promise.all([
    db.collection('seasonSummaries').doc(`2025_${uid}`).delete().catch(() => {}),
    db.collection('seasonSummaries').doc(`2026_${uid}`).delete().catch(() => {}),
    db.collection('seasonSummaries').doc(`2027_${uid}`).delete().catch(() => {}),
  ]);
  const resSnap = await db.collection('granFondoResults').where('uid', '==', uid).get();
  if (!resSnap.empty) {
    const batch = db.batch();
    resSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await db.collection('users').doc(uid).set(
    {
      stravaConnected: false,
      lastSyncedAt: '미연동',
      cacheExpiresAt: '',
    },
    { merge: true }
  );
}

// ---------- Health & Config ----------
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'RCL',
    season: 2027,
    stravaConfigured: Boolean(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET),
    mailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
  });
});

function resolveApprovalStatus(userDoc) {
  if (userDoc?.crewMember === true) return 'approved';
  if (userDoc?.approvalStatus === 'pending_approval') return 'pending_approval';
  if (userDoc?.approvalStatus === 'rejected') return 'rejected';
  return 'code_required';
}

// ---------- Auth Bootstrap & First Admin ----------
const LOGIN_SESSION_REUSE_MS = 30 * 60 * 1000;

async function recordOrReuseLoginLog(uid, userObj, req) {
  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existingId =
      typeof req.body?.existingSessionLogId === 'string'
        ? req.body.existingSessionLogId.trim().slice(0, 80)
        : '';
    if (existingId) {
      const existingDoc = await db.collection('loginLogs').doc(existingId).get();
      if (existingDoc.exists) {
        const d = existingDoc.data() || {};
        const loginMs = Date.parse(String(d.loginAt || ''));
        if (d.uid === uid && Number.isFinite(loginMs) && nowMs - loginMs < LOGIN_SESSION_REUSE_MS) {
          await existingDoc.ref.set(
            {
              lastSeenAt: nowIso,
              stravaConnected: Boolean(userObj?.stravaConnected),
              crewCount: Array.isArray(userObj?.selectedCrewUids)
                ? userObj.selectedCrewUids.length
                : 0,
            },
            { merge: true }
          );
          return existingId;
        }
      }
    }
    const ua = String(req.headers['user-agent'] || '');
    const deviceType = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop';
    const docRef = await db.collection('loginLogs').add({
      uid,
      displayName: String(userObj?.displayName || '라이더').slice(0, 40),
      role: userObj?.role === 'admin' ? 'admin' : 'member',
      stravaConnected: Boolean(userObj?.stravaConnected),
      crewCount: Array.isArray(userObj?.selectedCrewUids)
        ? userObj.selectedCrewUids.length
        : 0,
      loginAt: nowIso,
      lastSeenAt: nowIso,
      durationSec: 0,
      deviceType,
      viewMode: userObj?.preferredViewMode === 'easy' ? 'easy' : 'detailed',
    });
    return docRef.id;
  } catch (err) {
    console.warn('loginLogs record skipped:', err?.message || err);
    return '';
  }
}

app.post('/api/auth/bootstrap', requireAuth, async (req, res) => {
  try {
    const { uid, email = '', name = '', picture = '' } = req.authUser;
    const isDesignatedAdmin = ADMIN_EMAILS.has(String(email || '').toLowerCase());
    const userRef = db.collection('users').doc(uid);
    const snap = await userRef.get();

    if (snap.exists) {
      let existing = snap.data();
      let promoted = false;
      if (isDesignatedAdmin && (existing.role !== 'admin' || !existing.crewMember)) {
        const patch = {
          role: 'admin',
          crewMember: true,
          approvalStatus: 'approved',
          tagline: 'RCL 관리자 · 2027 시즌',
        };
        await userRef.set(patch, { merge: true });
        existing = { ...existing, ...patch };
        promoted = true;
      }
      if (!existing.createdAt) {
        const backfilledCreatedAt = existing.codeVerifiedAt || new Date().toISOString();
        await userRef.set({ createdAt: backfilledCreatedAt }, { merge: true });
        existing = { ...existing, createdAt: backfilledCreatedAt };
      }
      if (existing.crewMember) {
        await ensureDefaultGranFondos(uid);
      }
      let needsStravaReauth = false;
      let stravaReauthReason = '';
      if (existing.stravaConnected) {
        try {
          const tokSnap = await db.collection('stravaTokens').doc(uid).get();
          const tokData = tokSnap.exists ? tokSnap.data() : null;
          const tokScope = String(tokData?.scope || '');
          if (!tokData || !tokData.refreshToken) {
            needsStravaReauth = true;
            stravaReauthReason = 'token_missing';
          } else if (tokData.needsReauth) {
            needsStravaReauth = true;
            stravaReauthReason = 'token_revoked';
          } else if (
            !tokScope.includes('profile:read_all') ||
            !tokScope.includes('activity:read_all') ||
            (existing.autoPostStravaDescription !== false && !tokScope.includes('activity:write'))
          ) {
            needsStravaReauth = true;
            stravaReauthReason = 'scope_upgrade';
          }
        } catch {
          needsStravaReauth = false;
        }
      }
      const approvalStatus = resolveApprovalStatus(existing);
      const sessionLogId = await recordOrReuseLoginLog(uid, existing, req);
      return res.json({
        user: existing,
        approvalStatus,
        needsInvite: approvalStatus !== 'approved',
        bootstrappedAsAdmin: promoted,
        needsStravaReauth,
        stravaReauthReason,
        sessionLogId,
        stravaConfigured: Boolean(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET),
        mailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
      });
    }

    // Designated admin or very first user becomes Crew Admin; everyone else goes through email code + admin approval
    const adminCheck = await db.collection('users').where('role', '==', 'admin').limit(1).get();
    const isFirstAdmin = isDesignatedAdmin || adminCheck.empty;
    const allUsersCount = (await db.collection('users').count().get()).data().count;
    const displayName = (name || email.split('@')[0] || '라이더').slice(0, 40);

    const newUser = {
      uid,
      displayName,
      initials: makeInitials(displayName),
      photoURL: picture || '',
      color: RIDER_COLORS[allUsersCount % RIDER_COLORS.length],
      tagline: isFirstAdmin ? 'RCL 관리자 · 2027 시즌' : 'RCL 2027 크루원',
      role: isFirstAdmin ? 'admin' : 'member',
      crewMember: isFirstAdmin,
      approvalStatus: isFirstAdmin ? 'approved' : 'code_required',
      stravaConnected: false,
      shareInCrew: true,
      shareWkg: false,
      autoPostStravaDescription: true,
      preferredViewMode: 'easy',
      onboardingStep2Confirmed: false,
      onboardingStep3SkippedNoCoRiders: false,
      goals2027: { distanceKm: 6000, elevationM: 70000 },
      lastSyncedAt: '미연동',
      cacheExpiresAt: '',
      createdAt: new Date().toISOString(),
    };

    await userRef.set(newUser);
    if (isFirstAdmin) {
      await ensureDefaultGranFondos(uid);
    }
    const sessionLogId = await recordOrReuseLoginLog(uid, newUser, req);

    return res.json({
      user: newUser,
      approvalStatus: newUser.approvalStatus,
      needsInvite: !newUser.crewMember,
      bootstrappedAsAdmin: isFirstAdmin,
      sessionLogId,
      stravaConfigured: Boolean(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET),
      mailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
    });
  } catch (err) {
    console.error('bootstrap error:', err);
    return res.status(500).json({ error: '사용자 초기화 중 오류가 발생했습니다.' });
  }
});

app.post('/api/auth/session-ping', requireAuth, async (req, res) => {
  try {
    const sessionLogId =
      typeof req.body?.sessionLogId === 'string' ? req.body.sessionLogId.trim().slice(0, 80) : '';
    if (!sessionLogId) return res.json({ ok: true });
    const ref = db.collection('loginLogs').doc(sessionLogId);
    const snap = await ref.get();
    if (!snap.exists) return res.json({ ok: true });
    const d = snap.data() || {};
    if (d.uid !== req.authUser.uid) {
      return res.status(403).json({ error: '권한이 없습니다.' });
    }
    const incomingSec = Math.min(86400, Math.max(0, Math.round(Number(req.body?.durationSec) || 0)));
    const nextSec = Math.max(Number(d.durationSec) || 0, incomingSec);
    const userSnap = await db.collection('users').doc(req.authUser.uid).get();
    const u = userSnap.exists ? userSnap.data() || {} : {};
    await ref.set(
      {
        lastSeenAt: new Date().toISOString(),
        durationSec: nextSec,
        stravaConnected: Boolean(u.stravaConnected ?? d.stravaConnected),
        crewCount: Array.isArray(u.selectedCrewUids)
          ? u.selectedCrewUids.length
          : Number(d.crewCount) || 0,
        viewMode: u.preferredViewMode === 'easy' ? 'easy' : (d.viewMode === 'easy' ? 'easy' : 'detailed'),
      },
      { merge: true }
    );
    return res.json({ ok: true });
  } catch (err) {
    console.warn('session-ping error:', err?.message || err);
    return res.status(500).json({ error: '세션 기록 갱신 실패' });
  }
});

app.get('/api/admin/login-logs', requireAuth, requireCrew, requireAdmin, async (_req, res) => {
  try {
    const cutoffIso = new Date(Date.now() - 49 * 24 * 60 * 60 * 1000).toISOString();
    const [logsSnap, usersSnap, tokensSnap] = await Promise.all([
      db
        .collection('loginLogs')
        .where('loginAt', '>=', cutoffIso)
        .orderBy('loginAt', 'desc')
        .limit(300)
        .get(),
      db.collection('users').get(),
      db.collection('stravaTokens').get(),
    ]);
    const userMap = new Map();
    for (const uDoc of usersSnap.docs) {
      userMap.set(uDoc.id, uDoc.data() || {});
    }
    const tokenMap = new Map();
    for (const tDoc of tokensSnap.docs) {
      tokenMap.set(tDoc.id, tDoc.data() || {});
    }
    const reauthByUid = {};
    for (const [uid, u] of userMap.entries()) {
      if (!u.stravaConnected) continue;
      const tok = tokenMap.get(uid);
      const tokScope = String(tok?.scope || '');
      if (!tok || !tok.refreshToken) {
        reauthByUid[uid] = '토큰 없음';
      } else if (tok.needsReauth) {
        reauthByUid[uid] = '토큰 만료';
      } else if (
        !tokScope.includes('profile:read_all') ||
        !tokScope.includes('activity:read_all') ||
        (u.autoPostStravaDescription !== false && !tokScope.includes('activity:write'))
      ) {
        reauthByUid[uid] = '권한 부족';
      }
    }
    const logs = logsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      const u = userMap.get(d.uid);
      return {
        id: doc.id,
        uid: String(d.uid || ''),
        displayName: String(u?.displayName || d.displayName || '라이더'),
        role: (u?.role || d.role) === 'admin' ? 'admin' : 'member',
        loginAt: String(d.loginAt || ''),
        lastSeenAt: String(d.lastSeenAt || d.loginAt || ''),
        durationSec: Math.max(0, Math.round(Number(d.durationSec) || 0)),
        stravaConnected: Boolean(u ? u.stravaConnected : d.stravaConnected),
        crewCount: u && Array.isArray(u.selectedCrewUids)
          ? u.selectedCrewUids.length
          : Math.max(0, Math.round(Number(d.crewCount) || 0)),
        deviceType: d.deviceType === 'mobile' ? 'mobile' : 'desktop',
        viewMode: (d.viewMode || u?.preferredViewMode) === 'easy' ? 'easy' : 'detailed',
      };
    });
    return res.json({ logs, reauthByUid });
  } catch (err) {
    console.error('admin login-logs error:', err);
    return res.status(500).json({ error: '로그인 기록 조회에 실패했습니다.' });
  }
});

// ---------- Self-Service Email Invite Code & Admin Approval Flow ----------
app.post('/api/invites/request-self', requireAuth, async (req, res) => {
  try {
    const { uid, email = '', name = '' } = req.authUser;
    const userEmail = String(email || '').trim().toLowerCase();
    if (!userEmail || !userEmail.includes('@')) {
      return res.status(400).json({ error: 'Google 계정 이메일 정보를 확인할 수 없습니다.' });
    }

    const userRef = db.collection('users').doc(uid);
    const userSnap = await userRef.get();
    if (userSnap.exists && userSnap.data()?.crewMember === true) {
      return res.json({ ok: true, alreadyApproved: true });
    }

    // 60-second resend cooldown per user
    const lastSentMs = userSnap.exists && userSnap.data()?.lastInviteSentAt
      ? new Date(userSnap.data().lastInviteSentAt).getTime()
      : 0;
    const waitSec = Math.ceil((lastSentMs + 60 * 1000 - Date.now()) / 1000);
    if (waitSec > 0) {
      return res.status(429).json({
        error: `초대 코드는 ${waitSec}초 후에 다시 요청하실 수 있습니다.`,
      });
    }

    const num = crypto.randomInt(100000, 999999);
    const code = `RCL-${num}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 60 * 1000); // 30 minutes
    const publicOrigin = getPublicOrigin(req);

    const mailResult = await sendCrewInviteEmail({
      toEmail: userEmail,
      code,
      appUrl: publicOrigin,
      expiresMinutes: 30,
    });

    if (!mailResult.delivered) {
      return res.status(503).json({
        error: mailResult.reason || '초대 코드 이메일 발송에 실패했습니다. 관리자에게 문의해 주세요.',
      });
    }

    await Promise.all([
      db.collection('crewInvites').doc(code).set({
        code,
        email: userEmail,
        requestedByUid: uid,
        createdAt: now.toISOString(),
        expiresAt: expires.toISOString(),
        status: 'pending',
      }),
      userRef.set(
        {
          lastInviteSentAt: now.toISOString(),
          approvalStatus: 'code_required',
        },
        { merge: true }
      ),
    ]);

    // Also notify crew admin (krcoba@gmail.com) whenever an invite code is issued
    try {
      const applicantName = String(
        userSnap.data()?.displayName || name || userEmail.split('@')[0] || '신규 신청자'
      );
      await sendAdminInviteNoticeEmail({
        adminEmails: [...ADMIN_EMAILS],
        applicantEmail: userEmail,
        applicantName,
        code,
        appUrl: publicOrigin,
        expiresMinutes: 30,
      });
    } catch (notifyErr) {
      console.warn(
        'admin invite notice skipped:',
        notifyErr instanceof Error ? notifyErr.message : notifyErr
      );
    }

    return res.json({ ok: true, email: userEmail, expiresMinutes: 30 });
  } catch (err) {
    console.error('request-self invite error:', err);
    return res.status(500).json({ error: '초대 코드 발송 중 오류가 발생했습니다.' });
  }
});

app.post('/api/invites/redeem', requireAuth, async (req, res) => {
  try {
    let rawCode = String(req.body?.code || '').replace(/\s+/g, '').toUpperCase();
    if (!rawCode) return res.status(400).json({ error: '초대 코드를 입력해 주세요.' });
    if (/^\d{6}$/.test(rawCode)) {
      rawCode = `RCL-${rawCode}`;
    } else if (/^RCL\d{6}$/.test(rawCode)) {
      rawCode = `RCL-${rawCode.slice(3)}`;
    }

    const invRef = db.collection('crewInvites').doc(rawCode);
    const invSnap = await invRef.get();
    if (!invSnap.exists) {
      return res.status(404).json({ error: '존재하지 않는 초대 코드입니다.' });
    }
    const inv = invSnap.data();
    if (inv.status !== 'pending') {
      return res.status(400).json({ error: '이미 사용된 초대 코드입니다.' });
    }
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: '만료된 초대 코드입니다. 이메일로 새 코드를 받아 주세요.' });
    }
    const userEmail = String(req.authUser.email || '').toLowerCase();
    if (inv.email && inv.email !== '*' && inv.email.toLowerCase() !== userEmail) {
      return res.status(403).json({
        error: `이 초대 코드는 ${inv.email} 계정 전용입니다. 초대받은 이메일로 로그인해 주세요.`,
      });
    }

    const { uid } = req.authUser;
    const userSnap = await db.collection('users').doc(uid).get();
    const displayName = userSnap.data()?.displayName || req.authUser.name || userEmail;
    const nowIso = new Date().toISOString();

    const batch = db.batch();
    batch.update(invRef, {
      status: 'used',
      usedBy: uid,
      usedByName: displayName,
      usedAt: nowIso,
    });
    // Code verification moves user to pending_approval (Admin must approve before crewMember=true!)
    const existingUserDoc = userSnap.exists ? userSnap.data() || {} : {};
    batch.set(
      db.collection('users').doc(uid),
      {
        crewMember: false,
        approvalStatus: 'pending_approval',
        codeVerifiedAt: nowIso,
        ...(!existingUserDoc.preferredViewMode && !existingUserDoc.crewMember
          ? { preferredViewMode: 'easy' }
          : {}),
      },
      { merge: true }
    );
    await batch.commit();

    // Notify crew admin(s) that code verification completed and approval is pending
    try {
      await sendAdminApprovalRequestEmail({
        adminEmails: [...ADMIN_EMAILS],
        applicantEmail: userEmail,
        applicantName: displayName,
        code: rawCode,
        appUrl: getPublicOrigin(req),
      });
    } catch (notifyErr) {
      console.warn(
        'admin approval request notice skipped:',
        notifyErr instanceof Error ? notifyErr.message : notifyErr
      );
    }

    const updated = (await db.collection('users').doc(uid).get()).data();
    return res.json({ ok: true, approvalStatus: 'pending_approval', user: updated });
  } catch (err) {
    console.error('redeem invite error:', err);
    return res.status(500).json({ error: '초대 코드 확인 중 오류가 발생했습니다.' });
  }
});

// ---------- Admin Pending Approvals & Crew Member Management ----------
app.get('/api/admin/pending-users', requireAuth, requireCrew, requireAdmin, async (_req, res) => {
  try {
    const snap = await db
      .collection('users')
      .where('approvalStatus', '==', 'pending_approval')
      .get();
    const pending = snap.docs
      .map((d) => {
        const u = d.data();
        return {
          uid: u.uid || d.id,
          displayName: u.displayName || '신규 신청자',
          initials: u.initials || '신규',
          color: u.color || '#FC4C02',
          createdAt: u.createdAt || '',
          codeVerifiedAt: u.codeVerifiedAt || u.createdAt || '',
        };
      })
      .sort((a, b) => String(b.codeVerifiedAt).localeCompare(String(a.codeVerifiedAt)));
    return res.json({ pending });
  } catch (err) {
    console.error('list pending users error:', err);
    return res.status(500).json({ error: '승인 대기 목록 조회 실패' });
  }
});

app.post('/api/admin/users/:uid/approve', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) return res.status(400).json({ error: '대상 사용자가 올바르지 않습니다.' });
    const ref = db.collection('users').doc(targetUid);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });

    await ref.set(
      {
        crewMember: true,
        approvalStatus: 'approved',
        approvedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return res.json({ ok: true, approvedUid: targetUid });
  } catch (err) {
    console.error('approve user error:', err);
    return res.status(500).json({ error: '가입 승인 처리 실패' });
  }
});

app.post('/api/admin/users/:uid/reject', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) return res.status(400).json({ error: '대상 사용자가 올바르지 않습니다.' });
    if (targetUid === req.authUser.uid) {
      return res.status(400).json({ error: '본인 계정은 거절할 수 없습니다.' });
    }
    await db.collection('users').doc(targetUid).set(
      {
        crewMember: false,
        approvalStatus: 'rejected',
        rejectedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return res.json({ ok: true, rejectedUid: targetUid });
  } catch (err) {
    console.error('reject user error:', err);
    return res.status(500).json({ error: '가입 거절 처리 실패' });
  }
});

app.delete('/api/admin/users/:uid', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) return res.status(400).json({ error: '대상 사용자가 올바르지 않습니다.' });
    if (targetUid === req.authUser.uid) {
      return res.status(400).json({ error: '본인 계정은 삭제할 수 없습니다.' });
    }
    await purgeUserStravaData(targetUid).catch(() => {});
    await Promise.all([
      db.collection('seasonSummaries').doc(`2025_${targetUid}`).delete().catch(() => {}),
      db.collection('seasonSummaries').doc(`2026_${targetUid}`).delete().catch(() => {}),
      db.collection('seasonSummaries').doc(`2027_${targetUid}`).delete().catch(() => {}),
      db.collection('userPrivateSettings').doc(targetUid).delete().catch(() => {}),
      db.collection('users').doc(targetUid).delete(),
    ]);
    const rsvpSnap = await db.collection('granFondoRsvps').where('ownerId', '==', targetUid).get();
    if (!rsvpSnap.empty) {
      const batch = db.batch();
      rsvpSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    return res.json({ ok: true, removedUid: targetUid });
  } catch (err) {
    console.error('remove crew member error:', err);
    return res.status(500).json({ error: '크루원 삭제 중 오류가 발생했습니다.' });
  }
});

// ---------- User Profile, Yearly Goals & Private Biometrics ----------
app.put('/api/me/profile', requireAuth, requireCrew, async (req, res) => {
  try {
    const uid = req.authUser.uid;
    const userRef = db.collection('users').doc(uid);
    const existingSnap = await userRef.get();
    const existingData = existingSnap.exists ? existingSnap.data() : {};
    const updates = {};

    const nextGoalsByYear = { ...(existingData.goalsByYear || {}) };
    const nextSavedByYear = { ...(existingData.hasSavedGoalsByYear || {}) };
    let goalsTouched = false;

    if (req.body.goalsByYear && typeof req.body.goalsByYear === 'object') {
      for (const yrKey of ['2025', '2026', '2027']) {
        const g = req.body.goalsByYear[yrKey];
        if (!g || typeof g !== 'object') continue;
        const dist = Number(g.distanceKm);
        const elev = Number(g.elevationM);
        if (
          Number.isFinite(dist) &&
          dist >= 100 &&
          dist <= 100000 &&
          Number.isFinite(elev) &&
          elev >= 100 &&
          elev <= 1000000
        ) {
          nextGoalsByYear[yrKey] = { distanceKm: Math.round(dist), elevationM: Math.round(elev) };
          nextSavedByYear[yrKey] = true;
          goalsTouched = true;
          if (yrKey === '2027') {
            updates.goals2027 = nextGoalsByYear[yrKey];
            updates.hasSavedGoals = true;
          }
        }
      }
    }

    if (req.body.goals2027) {
      const dist = Number(req.body.goals2027.distanceKm);
      const elev = Number(req.body.goals2027.elevationM);
      if (
        Number.isFinite(dist) &&
        dist >= 100 &&
        dist <= 100000 &&
        Number.isFinite(elev) &&
        elev >= 100 &&
        elev <= 1000000
      ) {
        const clean = { distanceKm: Math.round(dist), elevationM: Math.round(elev) };
        updates.goals2027 = clean;
        updates.hasSavedGoals = true;
        nextGoalsByYear['2027'] = clean;
        nextSavedByYear['2027'] = true;
        goalsTouched = true;
      }
    }

    if (goalsTouched) {
      updates.goalsByYear = nextGoalsByYear;
      updates.hasSavedGoalsByYear = nextSavedByYear;
    }

    if (typeof req.body.shareInCrew === 'boolean') updates.shareInCrew = req.body.shareInCrew;
    if (typeof req.body.shareWkg === 'boolean') updates.shareWkg = req.body.shareWkg;
    if (typeof req.body.autoPostStravaDescription === 'boolean') {
      updates.autoPostStravaDescription = req.body.autoPostStravaDescription;
    }
    if (req.body.preferredViewMode === 'easy' || req.body.preferredViewMode === 'detailed') {
      updates.preferredViewMode = req.body.preferredViewMode;
    }
    if (typeof req.body.onboardingStep2Confirmed === 'boolean') {
      updates.onboardingStep2Confirmed = req.body.onboardingStep2Confirmed;
    }
    if (typeof req.body.onboardingStep3SkippedNoCoRiders === 'boolean') {
      updates.onboardingStep3SkippedNoCoRiders = req.body.onboardingStep3SkippedNoCoRiders;
    }
    if (req.body.onboardingCompleted === true) {
      updates.onboardingCompletedAt = new Date().toISOString();
    } else if (req.body.onboardingCompleted === false) {
      updates.onboardingCompletedAt = '';
    }
    if (typeof req.body.tagline === 'string') updates.tagline = req.body.tagline.trim().slice(0, 100);
    if (Array.isArray(req.body.selectedCrewUids)) {
      const cleaned = Array.from(
        new Set(
          req.body.selectedCrewUids
            .filter((v) => typeof v === 'string' && v.trim() && v !== uid)
            .map((v) => v.trim())
        )
      ).slice(0, 9);
      updates.selectedCrewUids = cleaned;
      updates.hasSavedCrewSelection = true;
    }
    if (Array.isArray(req.body.stravaFriendUids)) {
      const cleanedFriends = Array.from(
        new Set(
          req.body.stravaFriendUids
            .filter((v) => typeof v === 'string' && v.trim() && v !== uid)
            .map((v) => v.trim())
        )
      ).slice(0, 100);
      updates.stravaFriendUids = cleanedFriends;
    }

    await userRef.set(updates, { merge: true });
    const updated = (await userRef.get()).data();
    return res.json({ user: updated });
  } catch (err) {
    console.error('update profile error:', err);
    return res.status(500).json({ error: '프로필 저장 실패' });
  }
});

function sanitizeBiometricNum(val, min, max, decimals = 0) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return decimals > 0 ? Math.round(n * 10 ** decimals) / 10 ** decimals : Math.round(n);
}

app.put('/api/me/private-settings', requireAuth, requireCrew, async (req, res) => {
  try {
    const uid = req.authUser.uid;
    const privRef = db.collection('userPrivateSettings').doc(uid);
    const [privSnap, userSnap] = await Promise.all([
      privRef.get(),
      db.collection('users').doc(uid).get(),
    ]);
    const existingPriv = privSnap.exists ? privSnap.data() : {};
    const userData = userSnap.exists ? userSnap.data() : {};

    const todayKst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const rawEffDate = String(req.body?.effectiveDate || '').slice(0, 10);
    const effDate = /^\d{4}-\d{2}-\d{2}$/.test(rawEffDate) ? rawEffDate : todayKst;

    const cleanWeight = sanitizeBiometricNum(req.body?.weightKg, 20, 250, 1);
    const cleanFtp = sanitizeBiometricNum(req.body?.ftpWatts, 50, 600, 0);
    const cleanMaxHr = sanitizeBiometricNum(req.body?.maxHr, 100, 240, 0);

    const byDate = new Map();
    const incomingHistory = Array.isArray(req.body?.history)
      ? req.body.history
      : Array.isArray(existingPriv.history)
        ? existingPriv.history
        : [];

    for (const item of incomingHistory) {
      if (!item || typeof item !== 'object') continue;
      const d = String(item.effectiveDate || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const w = sanitizeBiometricNum(item.weightKg, 20, 250, 1);
      const f = sanitizeBiometricNum(item.ftpWatts, 50, 600, 0);
      const h = sanitizeBiometricNum(item.maxHr, 100, 240, 0);
      if (w === null && f === null && h === null) continue;
      byDate.set(d, { effectiveDate: d, weightKg: w, ftpWatts: f, maxHr: h });
    }

    // If caller didn't send an explicit full history array (or explicitly passed effectiveDate with values), upsert current values
    if (!Array.isArray(req.body?.history)) {
      if (cleanWeight !== null || cleanFtp !== null || cleanMaxHr !== null) {
        byDate.set(effDate, {
          effectiveDate: effDate,
          weightKg: cleanWeight,
          ftpWatts: cleanFtp,
          maxHr: cleanMaxHr,
        });
      }
    }

    const sortedHistory = [...byDate.values()]
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
      .slice(-120);

    const latestField = (key, fallback) => {
      for (let i = sortedHistory.length - 1; i >= 0; i--) {
        if (sortedHistory[i][key] !== null) return sortedHistory[i][key];
      }
      return fallback;
    };

    const nextPriv = {
      ownerId: uid,
      weightKg: Array.isArray(req.body?.history)
        ? latestField('weightKg', cleanWeight)
        : cleanWeight,
      ftpWatts: Array.isArray(req.body?.history)
        ? latestField('ftpWatts', cleanFtp)
        : cleanFtp,
      maxHr: Array.isArray(req.body?.history)
        ? latestField('maxHr', cleanMaxHr)
        : cleanMaxHr,
      history: sortedHistory,
      ...(typeof existingPriv.stravaProfileWeightKg === 'number'
        ? { stravaProfileWeightKg: existingPriv.stravaProfileWeightKg }
        : {}),
      ...(typeof existingPriv.stravaProfileFtpWatts === 'number'
        ? { stravaProfileFtpWatts: existingPriv.stravaProfileFtpWatts }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    await privRef.set(nextPriv);

    const userPatch = {};
    if (typeof req.body?.shareInCrew === 'boolean') userPatch.shareInCrew = req.body.shareInCrew;
    if (typeof req.body?.shareWkg === 'boolean') userPatch.shareWkg = req.body.shareWkg;
    if (typeof req.body?.autoPostStravaDescription === 'boolean') {
      userPatch.autoPostStravaDescription = req.body.autoPostStravaDescription;
    }
    if (Object.keys(userPatch).length > 0) {
      await db.collection('users').doc(uid).set(userPatch, { merge: true });
    }

    // Automatically re-aggregate Strava summaries so W/kg, IF, CTL & HR zones reflect updated history immediately
    let resynced = false;
    if (userData?.stravaConnected && process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET) {
      try {
        await syncStravaForUid(uid);
        resynced = true;
      } catch (syncErr) {
        console.warn('post-private-settings resync skipped:', syncErr instanceof Error ? syncErr.message : syncErr);
      }
    }

    return res.json({ ok: true, privateSettings: nextPriv, resynced });
  } catch (err) {
    console.error('update private settings error:', err);
    return res.status(500).json({ error: '신체·센서 설정 저장 실패' });
  }
});

// ---------- Gran Fondo (Admin Only Creation) ----------
app.post('/api/granfondos', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 100);
    const eventDate = String(req.body?.eventDate || '').trim();
    const location = String(req.body?.location || '').trim().slice(0, 100);
    const courseName = String(req.body?.courseName || '').trim().slice(0, 60);
    const distanceKm = Number(req.body?.distanceKm);
    const elevationM = Number(req.body?.elevationM);
    const cutoffHours = Number(req.body?.cutoffHours);
    const isFeatured = Boolean(req.body?.isFeatured);

    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !location || !Number.isFinite(distanceKm)) {
      return res.status(400).json({ error: '대회 필수 항목을 확인해 주세요.' });
    }

    const id = `gf-${Date.now()}`;
    const courseId = `${id}-main`;

    const batch = db.batch();
    if (isFeatured) {
      const prevFeatured = await db.collection('granFondos').where('isFeatured', '==', true).get();
      prevFeatured.docs.forEach((d) => batch.update(d.ref, { isFeatured: false }));
    }

    const eventDoc = {
      id,
      title,
      eventDate,
      location,
      isFeatured,
      approvalStatus: 'approved',
      courses: [
        {
          id: courseId,
          name: courseName || `그란폰도 (${distanceKm}km)`,
          distanceKm: Math.round(distanceKm),
          elevationM: Math.round(elevationM || 1500),
          cutoffHours: Number.isFinite(cutoffHours) ? cutoffHours : 8,
        },
      ],
      createdBy: req.authUser.uid,
      createdByName: String(req.crewUser?.displayName || req.authUser.name || '크루원'),
      createdAt: new Date().toISOString(),
    };
    batch.set(db.collection('granFondos').doc(id), eventDoc);
    await batch.commit();

    return res.status(201).json({ event: eventDoc });
  } catch (err) {
    console.error('create granfondo error:', err);
    return res.status(500).json({ error: '그란폰도 등록 실패' });
  }
});

app.post('/api/granfondos/:id/approve', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: '대회 ID가 올바르지 않습니다.' });
    const ref = db.collection('granFondos').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: '대회를 찾을 수 없습니다.' });
    await ref.set(
      {
        approvalStatus: 'approved',
        approvedBy: req.authUser.uid,
        approvedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('approve granfondo error:', err);
    return res.status(500).json({ error: '그란폰도 승인 실패' });
  }
});

app.post('/api/granfondos/:id/reject', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: '대회 ID가 올바르지 않습니다.' });
    await db.collection('granFondos').doc(id).delete();
    return res.json({ ok: true });
  } catch (err) {
    console.error('reject granfondo error:', err);
    return res.status(500).json({ error: '그란폰도 거절 실패' });
  }
});

app.delete('/api/granfondos/:id', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: '대회 ID가 올바르지 않습니다.' });
    await db.collection('granFondos').doc(id).delete();
    const [rsvps, results] = await Promise.all([
      db.collection('granFondoRsvps').where('eventId', '==', id).get(),
      db.collection('granFondoResults').where('eventId', '==', id).get(),
    ]);
    if (!rsvps.empty || !results.empty) {
      const batch = db.batch();
      rsvps.docs.forEach((d) => batch.delete(d.ref));
      results.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    return res.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error('delete granfondo error:', err);
    return res.status(500).json({ error: '그란폰도 삭제 실패' });
  }
});

// ---------- Crew Feedback Board ----------
app.post('/api/feedback', requireAuth, requireCrew, async (req, res) => {
  try {
    const category = ['praise', 'metric', 'granfondo', 'ui', 'other'].includes(req.body?.category)
      ? req.body.category
      : 'other';
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const description = String(req.body?.description || '').trim().slice(0, 1000);
    if (!title || !description) {
      return res.status(400).json({ error: '제목과 내용을 모두 입력해 주세요.' });
    }
    const id = `fb-${Date.now()}`;
    const doc = {
      id,
      uid: req.authUser.uid,
      authorName: req.crewUser.displayName || '크루원',
      category,
      title,
      description,
      status: 'received',
      upvoterUids: [req.authUser.uid],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    await db.collection('featureRequests').doc(id).set(doc);
    return res.status(201).json({ item: doc });
  } catch (err) {
    console.error('create feedback error:', err);
    return res.status(500).json({ error: '개선 요청 등록 실패' });
  }
});

app.post('/api/feedback/:id/vote', requireAuth, requireCrew, async (req, res) => {
  try {
    const ref = db.collection('featureRequests').doc(req.params.id);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const cur = snap.data();
      const set = new Set(Array.isArray(cur.upvoterUids) ? cur.upvoterUids : []);
      if (set.has(req.authUser.uid)) set.delete(req.authUser.uid);
      else set.add(req.authUser.uid);
      const next = [...set];
      tx.update(ref, { upvoterUids: next });
      return { ...cur, upvoterUids: next };
    });
    if (!result) return res.status(404).json({ error: '요청을 찾을 수 없습니다.' });
    return res.json({ item: result });
  } catch (err) {
    console.error('vote feedback error:', err);
    return res.status(500).json({ error: '공감 투표 처리 실패' });
  }
});

app.patch('/api/feedback/:id', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const status = ['received', 'reviewing', 'in_progress', 'completed'].includes(req.body?.status)
      ? req.body.status
      : null;
    if (!status) return res.status(400).json({ error: '올바른 상태값이 아닙니다.' });

    const updates = { status, updatedAt: new Date().toISOString() };
    if (typeof req.body.adminNote === 'string') {
      updates.adminNote = req.body.adminNote.trim().slice(0, 500);
    }
    const ref = db.collection('featureRequests').doc(req.params.id);
    await ref.update(updates);
    const updated = (await ref.get()).data();
    return res.json({ item: updated });
  } catch (err) {
    console.error('update feedback status error:', err);
    return res.status(500).json({ error: '상태 변경 실패' });
  }
});

// ---------- Strava OAuth2, Sync, Disconnect & Webhook ----------
app.get('/api/strava/connect-url', requireAuth, requireCrew, (req, res) => {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.status(503).json({
      error: 'Strava API 앱 키(STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET)가 아직 서버에 등록되지 않았습니다.',
      needsSetup: true,
    });
  }
  const state = signState({
    uid: req.authUser.uid,
    onboarding: req.query?.onboarding === '1',
    nonce: crypto.randomBytes(8).toString('hex'),
    ts: Date.now(),
  });
  const redirectUri = `${getPublicOrigin(req)}/api/strava/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    approval_prompt: 'force',
    scope: 'read,profile:read_all,activity:read_all,activity:write',
    state,
  });
  return res.json({ url: `https://www.strava.com/oauth/authorize?${params.toString()}` });
});

app.get('/api/strava/callback', async (req, res) => {
  const { code, state, error: oauthErr } = req.query;
  const parsed = verifyState(String(state || ''));
  const isOnboarding = Boolean(parsed?.onboarding);
  const baseRedirect = isOnboarding ? '/?tab=overview' : '/?tab=myride';
  if (oauthErr) {
    return res.redirect(`${baseRedirect}&strava=denied${isOnboarding ? '&onboarding=step1' : ''}`);
  }
  if (!parsed || !code) {
    return res.redirect(`/?tab=myride&strava=invalid_state`);
  }
  try {
    const resp = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.STRAVA_CLIENT_ID,
        client_secret: process.env.STRAVA_CLIENT_SECRET,
        code: String(code),
        grant_type: 'authorization_code',
      }),
    });
    if (!resp.ok) {
      throw new Error(`Token exchange failed (${resp.status})`);
    }
    const tokenRes = await resp.json();
    const athleteId = String(tokenRes.athlete?.id || '');
    const stravaName = formatStravaName(tokenRes.athlete);

    await db.collection('stravaTokens').doc(parsed.uid).set({
      uid: parsed.uid,
      athleteId,
      accessToken: tokenRes.access_token,
      refreshToken: tokenRes.refresh_token,
      expiresAt: Number(tokenRes.expires_at),
      scope: String(req.query.scope || 'read,profile:read_all,activity:read_all,activity:write'),
      needsReauth: false,
      lastAuthError: '',
      updatedAt: new Date().toISOString(),
    });
    const callbackUserUpdates = {
      stravaConnected: true,
    };
    if (stravaName) {
      callbackUserUpdates.displayName = stravaName;
      callbackUserUpdates.initials = makeInitials(stravaName);
    }
    await db.collection('users').doc(parsed.uid).set(callbackUserUpdates, { merge: true });

    await syncStravaForUid(parsed.uid, { forceTenureScan: true });
    return res.redirect(
      `${baseRedirect}&strava=connected${isOnboarding ? '&onboarding=step2' : ''}`
    );
  } catch (err) {
    console.error('strava callback error:', err);
    return res.redirect(`${baseRedirect}&strava=error${isOnboarding ? '&onboarding=step1' : ''}`);
  }
});

app.post('/api/strava/sync', requireAuth, requireCrew, async (req, res) => {
  try {
    const summary = await syncStravaForUid(req.authUser.uid);
    return res.json({ ok: true, summary });
  } catch (err) {
    console.error('strava sync error:', err);
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Strava 동기화 실패',
    });
  }
});

const AUTO_REFRESH_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes per rider
const lastAutoRefreshAttempt = new Map();
const inFlightAutoRefresh = new Set();

app.post('/api/strava/auto-refresh', requireAuth, requireCrew, async (req, res) => {
  try {
    if (!process.env.STRAVA_CLIENT_ID || !process.env.STRAVA_CLIENT_SECRET) {
      return res.json({ ok: true, triggeredUids: [] });
    }
    const usersSnap = await db.collection('users').where('crewMember', '==', true).get();
    const now = Date.now();
    const staleUids = [];

    for (const d of usersSnap.docs) {
      const u = d.data();
      if (!u?.stravaConnected) continue;
      if (inFlightAutoRefresh.has(d.id)) continue;
      const lastAttempt = lastAutoRefreshAttempt.get(d.id) || 0;
      if (now - lastAttempt < AUTO_REFRESH_COOLDOWN_MS) continue;
      const syncedRaw = String(u.lastSyncedAt || '').trim();
      const syncedIso = /^\d{4}-\d{2}-\d{2}T/.test(syncedRaw)
        ? syncedRaw
        : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(syncedRaw)
          ? `${syncedRaw.replace(' ', 'T')}${syncedRaw.length === 16 ? ':00Z' : 'Z'}`
          : '';
      const syncedMs = syncedIso ? Date.parse(syncedIso) : 0;
      if (!syncedMs || now - syncedMs >= AUTO_REFRESH_COOLDOWN_MS) {
        staleUids.push({ uid: d.id, isSelf: d.id === req.authUser.uid, syncedMs });
      }
    }

    // Prioritize requesting user first, then oldest synced riders (max 3 per cycle for Strava quota safety)
    staleUids.sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return a.syncedMs - b.syncedMs;
    });
    const toSync = staleUids.slice(0, 3).map((x) => x.uid);

    for (const targetUid of toSync) {
      lastAutoRefreshAttempt.set(targetUid, now);
      inFlightAutoRefresh.add(targetUid);
      syncStravaForUid(targetUid)
        .catch((err) => {
          console.error(`auto-refresh sync error (${targetUid}):`, err instanceof Error ? err.message : err);
        })
        .finally(() => {
          inFlightAutoRefresh.delete(targetUid);
        });
    }

    return res.json({ ok: true, triggeredUids: toSync });
  } catch (err) {
    console.error('strava auto-refresh error:', err);
    return res.status(500).json({ error: '자동 새로고침 확인 중 오류가 발생했습니다.' });
  }
});

app.post('/api/strava/disconnect', requireAuth, requireCrew, async (req, res) => {
  try {
    await purgeUserStravaData(req.authUser.uid);
    return res.json({ ok: true });
  } catch (err) {
    console.error('strava disconnect error:', err);
    return res.status(500).json({ error: 'Strava 연동 해제 중 오류가 발생했습니다.' });
  }
});

// Strava Webhook verification & event receiver (Policy §7.4 deauth deletion)
app.get('/api/strava/webhook', (req, res) => {
  const verifyToken = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN || 'rcl-webhook-verify';
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === verifyToken) {
    return res.json({ 'hub.challenge': req.query['hub.challenge'] });
  }
  return res.status(403).json({ error: 'Invalid verify token' });
});

async function maybeAppendRclDescriptionToActivity(uid, activityId) {
  if (!uid || !activityId) return;
  try {
    const [userSnap, tokSnap] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('stravaTokens').doc(uid).get(),
    ]);
    if (!userSnap.exists || !tokSnap.exists) return;
    const userData = userSnap.data() || {};
    if (userData.autoPostStravaDescription === false) return;

    const tokData = tokSnap.data() || {};
    const tokScope = String(tokData.scope || '');
    if (!tokScope.includes('activity:write')) {
      console.log(`skip rcl strava desc (${uid}/${activityId}): missing activity:write scope`);
      return;
    }

    const accessToken = await refreshStravaTokenIfNeeded(uid, tokData);
    const detailResp = await fetch(
      `https://www.strava.com/api/v3/activities/${encodeURIComponent(String(activityId))}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!detailResp.ok) {
      console.warn(`strava activity fetch failed (${uid}/${activityId}): ${detailResp.status}`);
      return;
    }
    const activity = await detailResp.json();
    const actType = String(activity?.sport_type || activity?.type || '');
    const isRide = ['Ride', 'VirtualRide', 'GravelRide', 'MountainBikeRide'].includes(actType);
    if (!isRide) return;

    if (hasRclSummary(activity?.description)) {
      return;
    }

    const startIso = String(activity?.start_date_local || activity?.start_date || '');
    const parsedYear = Number(startIso.slice(0, 4));
    const kstYear = new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear();
    const seasonYear = Number.isFinite(parsedYear) && parsedYear >= 2025 && parsedYear <= 2030 ? parsedYear : kstYear;

    const [summarySnap, privSnap] = await Promise.all([
      db.collection('seasonSummaries').doc(`${seasonYear}_${uid}`).get(),
      db.collection('userPrivateSettings').doc(uid).get(),
    ]);
    const summary = summarySnap.exists ? summarySnap.data() : null;
    const privateSettings = privSnap.exists ? privSnap.data() : null;

    const goalsByYear = userData.goalsByYear && typeof userData.goalsByYear === 'object' ? userData.goalsByYear : {};
    const userGoals = goalsByYear[String(seasonYear)] || userData.goals2027 || null;

    const effectiveViewMode = userData.preferredViewMode === 'easy' ? 'easy' : 'detailed';
    const summaryBlock = formatRclStravaSummary({
      seasonYear,
      activity,
      summary,
      userGoals,
      privateSettings,
      viewMode: effectiveViewMode,
    });
    const nextDescription = appendRclSummaryToDescription(activity?.description, summaryBlock);
    if (!nextDescription) return;

    const putResp = await fetch(
      `https://www.strava.com/api/v3/activities/${encodeURIComponent(String(activityId))}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ description: nextDescription }),
      }
    );
    if (!putResp.ok) {
      const errText = await putResp.text().catch(() => '');
      console.warn(
        `strava activity update failed (${uid}/${activityId}): ${putResp.status} ${errText.slice(0, 200)}`
      );
      return;
    }
    console.log(`appended RCL summary to Strava activity ${activityId} for uid ${uid}`);
  } catch (err) {
    console.error(`maybeAppendRclDescriptionToActivity error (${uid}/${activityId}):`, err instanceof Error ? err.message : err);
  }
}

app.post('/api/strava/webhook', (req, res) => {
  const { object_type, aspect_type, object_id, owner_id, updates } = req.body || {};
  res.status(200).json({ received: true });

  if (!owner_id) return;
  (async () => {
    try {
      const tokenSnap = await db
        .collection('stravaTokens')
        .where('athleteId', '==', String(owner_id))
        .limit(1)
        .get();
      if (tokenSnap.empty) return;
      const uid = tokenSnap.docs[0].id;
      if (object_type === 'athlete' && updates?.authorized === 'false') {
        await purgeUserStravaData(uid);
      } else if (object_type === 'activity' && ['create', 'update', 'delete'].includes(aspect_type)) {
        await syncStravaForUid(uid);
        if (aspect_type === 'create' && object_id) {
          await maybeAppendRclDescriptionToActivity(uid, object_id);
        }
      }
    } catch (err) {
      console.error('strava webhook processing error:', err);
    }
  })();
});

// ---------- App Runtime Update & Force-Logout Policy ----------
app.get('/api/app-meta', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const snap = await db.collection('appConfig').doc('runtime').get();
    const data = snap.exists ? snap.data() || {} : {};
    return res.json({
      latestVersion: SERVER_APP_VERSION,
      minSupportedVersion: typeof data.minSupportedVersion === 'string' ? data.minSupportedVersion : '',
      forceLogoutBefore: typeof data.forceLogoutBefore === 'string' ? data.forceLogoutBefore : '',
      updateNotice: typeof data.updateNotice === 'string' ? data.updateNotice : '',
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
    });
  } catch (err) {
    console.error('app-meta error:', err);
    return res.json({
      latestVersion: SERVER_APP_VERSION,
      minSupportedVersion: '',
      forceLogoutBefore: '',
      updateNotice: '',
      updatedAt: '',
    });
  }
});

app.post('/api/admin/app-policy', requireAuth, requireCrew, requireAdmin, async (req, res) => {
  try {
    const minSupportedVersion = String(req.body?.minSupportedVersion || '').trim().slice(0, 32);
    const forceLogoutBefore = String(req.body?.forceLogoutBefore || '').trim().slice(0, 40);
    const updateNotice = String(req.body?.updateNotice || '').trim().slice(0, 200);
    const updatedAt = new Date().toISOString();

    if (forceLogoutBefore && !Number.isFinite(Date.parse(forceLogoutBefore))) {
      return res.status(400).json({ error: '유효한 강제 로그아웃 시각 형식이 아닙니다.' });
    }

    const payload = {
      minSupportedVersion,
      forceLogoutBefore,
      updateNotice,
      updatedAt,
      updatedBy: req.authUser.uid,
    };
    await db.collection('appConfig').doc('runtime').set(payload, { merge: true });
    return res.json({
      ok: true,
      policy: {
        latestVersion: SERVER_APP_VERSION,
        minSupportedVersion,
        forceLogoutBefore,
        updateNotice,
        updatedAt,
      },
    });
  } catch (err) {
    console.error('update app-policy error:', err);
    return res.status(500).json({ error: '업데이트 정책 저장 중 오류가 발생했습니다.' });
  }
});

// ---------- Static SPA Serving ----------
app.use(
  express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  })
);
app.get('/{*splat}', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`RCL server listening at http://localhost:${PORT}`);
});
