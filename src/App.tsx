import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  ChevronRight,
  FilePlus2,
  FileText,
  LogOut,
  Menu,
  Search,
  Sprout,
  User,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import { MENUS, OUTLETS, OUTLETS_UPDATED_EVENT } from './data/menus';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { CompetencyMateriView } from './components/CompetencyMateriView';
import { FormDetailView } from './components/FormDetailView';
import { LoginView } from './components/LoginView';
import { ReportView } from './components/ReportView';
import { RegionalControlView } from './components/RegionalControlView';
import { isRegionalServiceManagerRole } from './components/ManpowerTableSection';
import { MenuIcon } from './components/MenuIcon';
import { SupabaseErrorToast } from './components/SupabaseErrorToast';
import { loadAllSubmissions } from './utils/analytics';
import {
  CLOUD_DATA_UPDATED_EVENT,
  initHybridRealtimeSync,
  loadAllOutletsDashboardData,
  loadOutletData,
  logoutOutlet,
} from './utils/cloudSync';
import {
  refreshAllFromSupabase,
  saveRegionalServiceManagerToSupabase,
} from './utils/supabaseSync';
import type { SubmissionRecord, UserSession } from './types/report';

type DetailMode = 'input' | 'laporan' | 'materi';

const SESSION_STORAGE_KEY = 'v2_session';
const LAST_ACTIVITY_STORAGE_KEY = 'v2_last_activity_at';
export const AUTO_LOGOUT_NOTICE_KEY = 'v2_auto_logout_notice';
const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 menit

function isAllOutletsValue(outlet?: string): boolean {
  const clean = (outlet ?? '').trim().toLowerCase();
  return clean === 'all' || clean === 'semua outlet';
}

function loadSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (!parsed.name || !parsed.outlet) return null;

    const lastActivityRaw = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    const lastActivityAt = lastActivityRaw ? Number(lastActivityRaw) : 0;
    if (
      Number.isFinite(lastActivityAt) &&
      lastActivityAt > 0 &&
      Date.now() - lastActivityAt >= IDLE_TIMEOUT_MS
    ) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      localStorage.removeItem('inputOutlet');
      localStorage.removeItem('selectedOutlet');
      sessionStorage.setItem(
        AUTO_LOGOUT_NOTICE_KEY,
        'Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 10 menit. Silakan login kembali.',
      );
      return null;
    }

    return {
      name: parsed.name,
      role: parsed.role || 'Staff',
      outlet: parsed.outlet,
      loggedInAt: parsed.loggedInAt || Date.now(),
      email: parsed.email,
      uid: parsed.uid,
      isGuest: Boolean(parsed.isGuest),
    };
  } catch {
    return null;
  }
}

function getDraftIds(): Set<string> {
  const ids = new Set<string>();
  for (const menu of MENUS) {
    try {
      const raw = localStorage.getItem(`v2_draft_${menu.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          outlet?: string;
          vals?: string[];
          matrixVals?: string[][];
        };
        const hasFieldValue = Boolean(parsed.vals?.some((v) => v && v.trim().length > 0));
        const hasMatrixValue = Boolean(
          parsed.matrixVals?.some((row) => row.some((cell) => cell && cell.trim().length > 0)),
        );
        const hasValue = Boolean(parsed.outlet?.trim()) || hasFieldValue || hasMatrixValue;
        if (hasValue) {
          ids.add(menu.id);
        }
      }
    } catch {
      // Ignore malformed draft entries
    }
  }
  return ids;
}

export default function App() {
  const [session, setSession] = useState<UserSession | null>(() => loadSession());
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null);
  const [showRegional, setShowRegional] = useState(false);
  const [detailMode, setDetailMode] = useState<DetailMode>('input');
  const [editingRecord, setEditingRecord] = useState<SubmissionRecord | null>(null);
  const [expandedMenuId, setExpandedMenuId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftIds, setDraftIds] = useState<Set<string>>(() => getDraftIds());
  const [records, setRecords] = useState<SubmissionRecord[]>(() =>
    loadAllSubmissions(),
  );

  // Touch swipe tracking for slide-over drawer
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const refreshDrafts = useCallback(() => {
    setDraftIds(getDraftIds());
  }, []);

  const refreshRecords = useCallback(() => {
    setRecords(loadAllSubmissions());
  }, []);

  useEffect(() => {
    document.title = session ? 'REPORT OUTLET' : 'REPORT OUTLET - Log In';
    if (!session?.outlet) return;
    if (isAllOutletsValue(session.outlet)) {
      localStorage.removeItem('inputOutlet');
      localStorage.removeItem('selectedOutlet');
    } else {
      localStorage.setItem('inputOutlet', session.outlet);
      localStorage.setItem('selectedOutlet', session.outlet);
    }
  }, [session]);

  useEffect(() => {
    const onCloudUpdated = () => refreshRecords();
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
    window.addEventListener(OUTLETS_UPDATED_EVENT, onCloudUpdated);
    const stopHybridSync = initHybridRealtimeSync();
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && session?.outlet) {
        void loadOutletData(isAllOutletsValue(session.outlet) ? undefined : session.outlet);
        void loadAllOutletsDashboardData(OUTLETS, session.outlet);
      }
    });
    return () => {
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
      window.removeEventListener(OUTLETS_UPDATED_EVENT, onCloudUpdated);
      stopHybridSync();
      unsub();
    };
  }, [session?.outlet, refreshRecords]);

  const handleLogin = (newSession: UserSession) => {
    const nowTs = Date.now();
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
    localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowTs));
    sessionStorage.removeItem(AUTO_LOGOUT_NOTICE_KEY);
    if (isAllOutletsValue(newSession.outlet)) {
      localStorage.removeItem('inputOutlet');
      localStorage.removeItem('selectedOutlet');
    } else {
      localStorage.setItem('inputOutlet', newSession.outlet);
      localStorage.setItem('selectedOutlet', newSession.outlet);
    }
    if (
      newSession.role.trim().toLowerCase() === 'regional service manager' &&
      newSession.name.trim()
    ) {
      void saveRegionalServiceManagerToSupabase(newSession.name);
    }
    setSession(newSession);
    refreshRecords();
    if (newSession.isGuest) {
      void refreshAllFromSupabase();
    }
    void loadAllOutletsDashboardData(OUTLETS, newSession.outlet);
    setSelectedMenuId(null);
    setShowRegional(false);
    setEditingRecord(null);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const performLogout = useCallback(
    async (reason?: string) => {
      await logoutOutlet(session?.outlet);
      if (typeof window !== 'undefined') {
        delete window._cloudData;
      }
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      localStorage.removeItem('inputOutlet');
      localStorage.removeItem('selectedOutlet');
      if (reason) {
        sessionStorage.setItem(AUTO_LOGOUT_NOTICE_KEY, reason);
      } else {
        sessionStorage.removeItem(AUTO_LOGOUT_NOTICE_KEY);
      }
      setSession(null);
      setSelectedMenuId(null);
      setShowRegional(false);
      setEditingRecord(null);
      setDrawerOpen(false);
      setExpandedMenuId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [session?.outlet],
  );

  const handleLogout = async () => {
    await performLogout();
  };

  // Auto-logout after 10 minutes with no touch/screen/input activity
  useEffect(() => {
    if (!session) return;

    let lastActivityAt = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY)) || Date.now();
    let lastWriteAt = 0;
    let loggedOut = false;

    const writeTimestamp = (ts: number, force = false) => {
      if (force || ts - lastWriteAt >= 2000) {
        lastWriteAt = ts;
        try {
          localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts));
        } catch {
          // Ignore storage quota errors
        }
      }
    };

    writeTimestamp(lastActivityAt, true);

    const triggerIdleLogout = () => {
      if (loggedOut) return;
      loggedOut = true;
      void performLogout(
        'Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 10 menit. Silakan login kembali.',
      );
    };

    const checkIdle = (): boolean => {
      const stored = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY)) || 0;
      const effectiveLast = Math.max(lastActivityAt, stored);
      if (Date.now() - effectiveLast >= IDLE_TIMEOUT_MS) {
        triggerIdleLogout();
        return true;
      }
      return false;
    };

    const onUserActivity = () => {
      if (loggedOut) return;
      if (checkIdle()) return;
      const nowTs = Date.now();
      lastActivityAt = nowTs;
      writeTimestamp(nowTs);
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'touchstart',
      'touchmove',
      'pointerdown',
      'mousedown',
      'keydown',
      'scroll',
      'wheel',
      'input',
    ];

    for (const evt of activityEvents) {
      window.addEventListener(evt, onUserActivity, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    const intervalId = window.setInterval(checkIdle, 15000);

    return () => {
      for (const evt of activityEvents) {
        window.removeEventListener(evt, onUserActivity, true);
      }
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [session, performLogout]);

  const handleEdgeTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleDrawerTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - touchStartX.current;
    const deltaY = Math.abs(touch.clientY - touchStartY.current);
    if (Math.abs(deltaX) > 55 && deltaY < 80) {
      setDrawerOpen(false);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const handleMainTouchEnd = (e: React.TouchEvent) => {
    if (drawerOpen || touchStartX.current === null || touchStartY.current === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - touchStartX.current;
    const deltaY = Math.abs(touch.clientY - touchStartY.current);
    if (touchStartX.current <= 48 && deltaX > 55 && deltaY < 80) {
      setDrawerOpen(true);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const activeMenu = useMemo(
    () => MENUS.find((m) => m.id === selectedMenuId) ?? null,
    [selectedMenuId],
  );

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MENUS;
    return MENUS.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.fields?.some((f) => f.label.toLowerCase().includes(q)) ||
        m.matrix?.rows.some((r) => r.toLowerCase().includes(q)),
    );
  }, [searchQuery]);

  const openMenu = (id: string, mode: DetailMode = 'input') => {
    setEditingRecord(null);
    setShowRegional(false);
    setSelectedMenuId(id);
    setDetailMode(mode);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openRegional = () => {
    if (!isRegionalServiceManagerRole(session?.role)) return;
    setEditingRecord(null);
    setSelectedMenuId(null);
    setShowRegional(true);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditRecord = (record: SubmissionRecord) => {
    setEditingRecord(record);
    setShowRegional(false);
    setSelectedMenuId(record.menu);
    setDetailMode('input');
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goHome = () => {
    setEditingRecord(null);
    setShowRegional(false);
    setSelectedMenuId(null);
    setDrawerOpen(false);
    refreshRecords();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleAccordion = (id: string) => {
    setExpandedMenuId((prev) => (prev === id ? null : id));
  };

  if (!session) {
    return (
      <>
        <LoginView onLogin={handleLogin} />
        <SupabaseErrorToast />
      </>
    );
  }

  const isAllOutletsAccess = isAllOutletsValue(session.outlet);
  const isRSM = isRegionalServiceManagerRole(session.role);
  const effectiveOutlet = isAllOutletsAccess ? '' : session.outlet;
  const sessionOutletLabel = isAllOutletsAccess ? 'Semua Outlet' : session.outlet;

  return (
    <div
      className="min-h-screen bg-[#F4F5F9] text-slate-900"
      onTouchStart={handleEdgeTouchStart}
      onTouchEnd={handleMainTouchEnd}
    >
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka navigasi menu"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0F0FF] text-[#1E2A8A] transition-colors hover:bg-[#E2E4FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB]"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={goHome}
              className="text-lg font-black tracking-tight text-[#1E2A8A] whitespace-nowrap shrink-0"
            >
              REPORT <span className="text-[#3B5BDB]">OUTLET</span>
            </button>
          </div>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <button
              type="button"
              onClick={goHome}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                selectedMenuId === null && !showRegional
                  ? 'font-semibold text-[#1E2A8A] underline underline-offset-8'
                  : 'hover:text-slate-900'
              }`}
            >
              Dashboard Analitik
            </button>
            <button
              type="button"
              onClick={() => openMenu('dailyRevenue', 'input')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                selectedMenuId === 'dailyRevenue' && detailMode === 'input'
                  ? 'font-semibold text-[#1E2A8A] underline underline-offset-8'
                  : 'hover:text-slate-900'
              }`}
            >
              Daily Revenue
            </button>
            {isRSM && (
              <button
                type="button"
                onClick={openRegional}
                className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  showRegional
                    ? 'font-semibold text-[#6C3BFF] underline underline-offset-8'
                    : 'hover:text-[#1E2A8A]'
                }`}
              >
                <Building2 className="h-4 w-4" />
                <span>Menu Regional</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Backdrop Overlay */}
      <div
        aria-hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Swipeable Slide-Over Drawer */}
      <aside
        aria-label="Navigasi menu outlet"
        onTouchStart={handleEdgeTouchStart}
        onTouchEnd={handleDrawerTouchEnd}
        className={`fixed top-0 left-0 z-50 flex h-full w-[310px] max-w-[86vw] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="border-b border-slate-100 px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#1E2A8A]">
              <Sprout className="h-5 w-5 text-emerald-600" />
              <span className="text-lg font-black tracking-tight">REPORT OUTLET</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup drawer menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-400 tabular-nums">
            Versi 1.0.22
          </p>

          {/* Signed-in staff strip */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#F4F5F9] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E2A8A] text-white">
                <User className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">
                  {session.name}
                </p>
                <p className="truncate text-[11px] font-medium text-slate-500">
                  {session.role} · {sessionOutletLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar dari akun"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 shadow-xs hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari menu..."
              aria-label="Cari menu di drawer"
              className="min-h-[42px] w-full rounded-xl bg-[#F4F5F9] py-2 pr-9 pl-10 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-[#6C3BFF] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Bersihkan pencarian"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Accordion Menu List (18 menus with Input & Laporan sub-buttons) */}
        <div className="flex-1 overflow-y-auto px-3 py-3">
          {isRSM && (
            <button
              type="button"
              onClick={openRegional}
              className={`mb-3 flex min-h-[60px] w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left shadow-xs transition-colors ${
                showRegional
                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                  : 'border-indigo-200 bg-[#EEF2FF] text-[#1E2A8A] hover:bg-indigo-100'
              }`}
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  showRegional
                    ? 'bg-white/20 text-white'
                    : 'bg-[#1E2A8A] text-white'
                }`}
              >
                <Building2 className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-black">
                  Menu Regional
                </span>
                <span
                  className={`block truncate text-[11px] font-semibold ${
                    showRegional ? 'text-[#C7D2FE]' : 'text-[#3B5BDB]'
                  }`}
                >
                  Budget · Overtime · Kapasitas Meja
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 opacity-80" />
            </button>
          )}
          {filteredMenus.length > 0 ? (
            <div className="space-y-2">
              {filteredMenus.map((menu) => {
                const isExpanded = expandedMenuId === menu.id;
                const hasDraft = draftIds.has(menu.id);

                return (
                  <div key={menu.id}>
                    <button
                      type="button"
                      onClick={() => toggleAccordion(menu.id)}
                      aria-expanded={isExpanded}
                      className={`flex min-h-[58px] w-full items-center gap-3 rounded-2xl border bg-white px-3 py-2.5 text-left shadow-xs transition-colors ${
                        isExpanded
                          ? 'border-[#6C3BFF]/40 bg-[#FAF9FF]'
                          : 'border-slate-200/70 hover:border-slate-300'
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF] text-white">
                        <MenuIcon name={menu.icon} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-900">
                          {menu.label}
                        </span>
                        {hasDraft && (
                          <span className="block text-[11px] font-semibold text-[#D97706]">
                            Draft tersimpan
                          </span>
                        )}
                      </span>
                      <ChevronRight
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isExpanded ? 'rotate-90 text-[#6C3BFF]' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="mt-1.5 ml-12 space-y-1.5 pb-1">
                        <button
                          type="button"
                          onClick={() => openMenu(menu.id, 'input')}
                          className="flex min-h-[42px] w-full items-center justify-between rounded-xl bg-[#F4F5F9] px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-200/70"
                        >
                          <span className="flex items-center gap-2">
                            <FilePlus2 className="h-3.5 w-3.5 text-[#6C3BFF]" />
                            Input Data
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openMenu(menu.id, 'laporan')}
                          className="flex min-h-[42px] w-full items-center justify-between rounded-xl bg-[#EEF2FF] px-3.5 py-2 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#E0E7FF]"
                        >
                          <span className="flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5 text-[#3B5BDB]" />
                            Laporan
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-[#3B5BDB]/60" />
                        </button>
                        {menu.id === 'competencyTest' && (
                          <button
                            type="button"
                            onClick={() => openMenu(menu.id, 'materi')}
                            className="flex min-h-[42px] w-full items-center justify-between rounded-xl bg-[#F5F2FF] px-3.5 py-2 text-xs font-bold text-[#6C3BFF] transition-colors hover:bg-[#EDE9FE]"
                          >
                            <span className="flex items-center gap-2">
                              <BookOpen className="h-3.5 w-3.5 text-[#6C3BFF]" />
                              Materi
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-[#6C3BFF]/60" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 text-center">
              <p className="text-xs font-semibold text-slate-600">
                Menu &ldquo;{searchQuery}&rdquo; tidak ditemukan
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-4 py-3 text-center text-[11px] font-medium text-slate-400">
          Geser untuk menutup · Tap ☰ untuk membuka
        </div>
      </aside>

      <main
        className={`mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8 ${
          !activeMenu ||
          showRegional ||
          detailMode === 'laporan' ||
          detailMode === 'materi' ||
          activeMenu?.id === 'dailyRevenue' ||
          activeMenu?.id === 'manPower' ||
          activeMenu?.id === 'reservasi'
            ? 'max-w-[1600px]'
            : 'max-w-5xl'
        }`}
      >
        {showRegional && isRSM ? (
          <RegionalControlView
            onBack={goHome}
            onDataChange={refreshRecords}
          />
        ) : !activeMenu ? (
          <AnalyticsDashboard
            records={records}
            inputOutlet={effectiveOutlet}
            onOpenDrawer={() => setDrawerOpen(true)}
            onOpenMenuReport={(menuId) => openMenu(menuId, 'laporan')}
            onDataChange={refreshRecords}
          />
        ) : detailMode === 'input' ? (
          <FormDetailView
            menu={activeMenu}
            defaultOutlet={effectiveOutlet}
            editingRecord={editingRecord?.menu === activeMenu.id ? editingRecord : null}
            onCancelEdit={() => {
              setEditingRecord(null);
              setDetailMode('laporan');
            }}
            onFinishEdit={() => {
              setEditingRecord(null);
              refreshRecords();
              setDetailMode('laporan');
            }}
            onBack={goHome}
            onOpenReport={() => {
              setEditingRecord(null);
              setDetailMode('laporan');
            }}
            onDraftChange={refreshDrafts}
            onDataChange={refreshRecords}
          />
        ) : activeMenu.id === 'competencyTest' && detailMode === 'materi' ? (
          <CompetencyMateriView
            onBack={goHome}
            onOpenInput={() => openMenu('competencyTest', 'input')}
            onOpenReport={() => openMenu('competencyTest', 'laporan')}
          />
        ) : (
          <ReportView
            menu={activeMenu}
            defaultOutlet={effectiveOutlet}
            onBack={goHome}
            onOpenInput={() => {
              setEditingRecord(null);
              setDetailMode('input');
            }}
            onEditRecord={handleEditRecord}
            onDataChange={refreshRecords}
          />
        )}
      </main>
      <SupabaseErrorToast />
    </div>
  );
}
