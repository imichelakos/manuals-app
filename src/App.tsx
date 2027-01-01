/**
 * Κέλυφος της εφαρμογής. Κινητό: μία στήλη με μπάρα καρτελών κάτω. Πλατιά οθόνη (iPad, υπολογιστής): ράγα πλοήγησης,
 * η βιβλιοθήκη μόνιμα στα αριστερά και η τρέχουσα οθόνη (καρτέλα προϊόντος, σάρωση, ρυθμίσεις) δεξιά.
 */
import { lazy, Suspense, useEffect } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { startReminders } from '@/data/reminderRuntime';
import { useWide } from '@/hooks/useWide';
import { t } from '@/i18n';
import LibraryPanel from '@/pages/LibraryPanel';
// η βιβλιοθήκη φορτώνεται αμέσως (πρώτη οθόνη)· οι υπόλοιπες οθόνες όταν ανοίξουν — μικρότερο αρχείο στην εκκίνηση
const ItemPage = lazy(() => import('@/pages/ItemPage'));
const ScanPage = lazy(() => import('@/pages/ScanPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const ContentsPage = lazy(() => import('@/pages/ContentsPage'));
const StatsPage = lazy(() => import('@/pages/StatsPage'));
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const GonePage = lazy(() => import('@/pages/GonePage'));
const ImportPage = lazy(() => import('@/pages/ImportPage'));
const DeletedPage = lazy(() => import('@/pages/DeletedPage'));
const DamagePage = lazy(() => import('@/pages/DamagePage'));
const HomePage = lazy(() => import('@/pages/HomePage'));
const MapPage = lazy(() => import('@/pages/MapPage'));
const InsurancePage = lazy(() => import('@/pages/InsurancePage'));
const TasksPage = lazy(() => import('@/pages/TasksPage'));
const TaskPage = lazy(() => import('@/pages/TaskPage'));
const TechniciansPage = lazy(() => import('@/pages/TechniciansPage'));
const SourcesPage = lazy(() => import('@/pages/SourcesPage'));
import { Toasts } from '@/components/Toast';
import { SharedInboxSheet } from '@/components/SharedInboxSheet';
import { LockScreen } from '@/components/LockScreen';
import { useLocked } from '@/data/appLock';
import { useDamages } from '@/data/damages';
import { noticeText } from '@/components/insurance/noticeText';
import { IconHome, IconLibrary, IconScan, IconSettings, IconTasks } from '@/components/icons';

let remindersStarted = false;
function startRemindersOnce(open: (path: string) => void) {
  if (remindersStarted) return;
  remindersStarted = true;
  startReminders(open);
}

export default function App() {
  const wide = useWide();
  const locked = useLocked();
  const navigate = useNavigate();
  // πάτημα σε ειδοποίηση λήξης → το προϊόν, το ασφαλιστήριο ή η εργασία
  useEffect(() => { startRemindersOnce((path) => void navigate(path)); }, [navigate]);
  const { pathname, state } = useLocation();
  // στη σάρωση η μπάρα καρτελών κρύβεται: μία δουλειά τη φορά
  const showTabs = !wide && !pathname.startsWith('/scan');
  return (
    <div className={wide ? 'grid h-dvh grid-cols-[5.25rem_24rem_1fr]' : ''}>
      {wide && <Rail />}
      {wide && <aside className="h-dvh overflow-y-auto border-r border-line" aria-label={t('Βιβλιοθήκη')}><LibraryPanel /></aside>}
      <main className={wide ? 'h-dvh min-w-0 overflow-y-auto' : `min-h-dvh ${showTabs ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]' : ''}`}>
        <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={wide ? <Welcome /> : <LibraryPanel />} />
          {/* έγγραφο από την Κοινοποίηση: η καρτέλα ανοίγει από την αρχή, χωρίς φύλλα που είχαν μείνει ανοιχτά */}
          <Route path="/item/:id" element={<ItemPage key={(state as { shared?: string } | null)?.shared} />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/deleted" element={<DeletedPage />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/home/stats" element={<StatsPage />} />
          <Route path="/home/reports" element={<ReportsPage />} />
          <Route path="/home/old" element={<GonePage />} />
          <Route path="/home/map" element={<MapPage />} />
          <Route path="/insurance" element={<InsurancePage />} />
          <Route path="/insurance/damage/:id" element={<DamagePage />} />
          <Route path="/insurance/contents" element={<ContentsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/technicians" element={<TechniciansPage />} />
          <Route path="/tasks/:id" element={<TaskPage />} />
          <Route path="/sources" element={<SourcesPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </main>
      {showTabs && <Tabs />}
      {/* ποτέ πάνω από το κλείδωμα ή στη μέση μιας σάρωσης */}
      {!locked && !pathname.startsWith('/scan') && <SharedInboxSheet />}
      <Toasts />
      {locked && <LockScreen />}
    </div>
  );
}

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition ${isActive ? 'text-accent' : 'text-ink-3'}`;

/** ασφάλεια, ζημιές και χάρτης ανήκουν στο «Σπίτι» */
const inHome = (pathname: string) => pathname.startsWith('/home') || pathname.startsWith('/insurance');
const inTasks = (pathname: string) => pathname.startsWith('/tasks') || pathname === '/technicians';
/** κουκκίδα όταν μια ζημιά περιμένει ειδοποίηση της ασφαλιστικής: έχει προθεσμία και δεν φαίνεται αλλού */
function HomeIcon() {
  const urgent = useDamages().some((d) => noticeText(d) !== null);
  return <span className="relative"><IconHome className="text-2xl" />{urgent && <span role="img" aria-label={t('Θέλει προσοχή')} className="absolute -right-1 -top-0.5 size-2.5 rounded-full bg-warn ring-2 ring-bg" />}</span>;
}

/** Κινητό: μπάρα κάτω, με τη Σάρωση ως κύρια ενέργεια στο κέντρο. */
function Tabs() {
  const { pathname } = useLocation();
  return (
    <nav aria-label={t('Κύρια πλοήγηση')} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/92 px-3 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
      <div className="mx-auto flex max-w-md items-center gap-2 py-1.5">
        {/* δύο ίσες πλευρές: η Σάρωση μένει στη μέση της οθόνης */}
        <div className="flex min-w-0 flex-1">
          <NavLink to="/" end className={tab}><IconLibrary className="text-2xl" />{t('Βιβλιοθήκη')}</NavLink>
          <Link to="/home" aria-current={inHome(pathname) ? 'page' : undefined} className={tab({ isActive: inHome(pathname) })}><HomeIcon />{t('Σπίτι')}</Link>
        </div>
        <NavLink to="/scan" aria-label={t('Σάρωση εντύπου')} className="-mt-7 flex size-16 shrink-0 items-center justify-center rounded-full bg-accent text-3xl text-accent-ink shadow-[0_8px_24px_-6px_var(--accent)] ring-4 ring-bg transition active:scale-95">
          <IconScan />
        </NavLink>
        <div className="flex min-w-0 flex-1">
          <Link to="/tasks" aria-current={inTasks(pathname) ? 'page' : undefined} className={tab({ isActive: inTasks(pathname) })}><IconTasks className="text-2xl" />{t('Εργασίες')}</Link>
          <NavLink to="/settings" className={tab}><IconSettings className="text-2xl" />{t('Ρυθμίσεις')}</NavLink>
        </div>
      </div>
    </nav>
  );
}

/** Πλατιά οθόνη: κάθετη ράγα στα αριστερά. */
function Rail() {
  const { pathname } = useLocation();
  const cls = (on: boolean) =>
    `flex w-full flex-col items-center gap-1 rounded-2xl py-2.5 text-[11px] font-semibold transition ${on ? 'bg-accent-soft text-accent' : 'text-ink-3 hover:bg-surface-2'}`;
  const inLibrary = pathname === '/' || pathname.startsWith('/item/');
  return (
    <nav aria-label={t('Κύρια πλοήγηση')} className="flex h-dvh flex-col items-center gap-2 border-r border-line px-2 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
      <NavLink to="/scan" aria-label={t('Σάρωση εντύπου')} className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-accent text-3xl text-accent-ink shadow-[0_8px_24px_-8px_var(--accent)] transition active:scale-95"><IconScan /></NavLink>
      <NavLink to="/" end className={cls(inLibrary)}><IconLibrary className="text-2xl" />{t('Βιβλιοθήκη')}</NavLink>
      <Link to="/home" aria-current={inHome(pathname) ? 'page' : undefined} className={cls(inHome(pathname))}><HomeIcon />{t('Σπίτι')}</Link>
      <Link to="/tasks" aria-current={inTasks(pathname) ? 'page' : undefined} className={cls(inTasks(pathname))}><IconTasks className="text-2xl" />{t('Εργασίες')}</Link>
      <NavLink to="/settings" className={({ isActive }) => `${cls(isActive)} mt-auto`}><IconSettings className="text-2xl" />{t('Ρυθμίσεις')}</NavLink>
    </nav>
  );
}

function Welcome() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center text-ink-3">
      <IconLibrary className="text-6xl" />
      <p className="mt-4 max-w-xs text-[15px]">{t('Διάλεξε ένα προϊόν από τη λίστα ή σκάναρε ένα νέο έντυπο.')}</p>
    </div>
  );
}
