/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ToastProvider } from './hooks/useToast';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useTheme } from './hooks/useTheme';
import { AuthPortal } from './components/auth/AuthPortal';
import { DashboardLayout } from './layouts/DashboardLayout';
import { CardSkeleton } from './components/common/Skeleton';
import { CommandPalette, type AppTab } from './components/common/CommandPalette';
import { HelpAboutModal } from './components/common/HelpAboutModal';

const FleetDashboardView = lazy(() =>
  import('./components/dashboard/FleetDashboardView').then((m) => ({ default: m.FleetDashboardView }))
);
const RobotsManagementView = lazy(() =>
  import('./components/robots/RobotsManagementView').then((m) => ({ default: m.RobotsManagementView }))
);
const DigitalTwinView = lazy(() =>
  import('./components/digital-twin/DigitalTwinView').then((m) => ({ default: m.DigitalTwinView }))
);
const AiPredictionsView = lazy(() =>
  import('./components/analytics/AiPredictionsView').then((m) => ({ default: m.AiPredictionsView }))
);
const NotificationsView = lazy(() =>
  import('./components/notifications/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const ReportsView = lazy(() =>
  import('./components/reports/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsHubView = lazy(() =>
  import('./components/settings/SettingsHubView').then((m) => ({ default: m.SettingsHubView }))
);
const ProfileView = lazy(() =>
  import('./components/settings/ProfileView').then((m) => ({ default: m.ProfileView }))
);

function AppRouter() {
  const { user, isInitializing } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [commandOpen, setCommandOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const gChordRef = useRef(false);

  const handleNavigate = useCallback((tab: AppTab, robotId?: string) => {
    if (robotId) setSelectedRobotId(robotId);
    else if (tab !== 'robots' && tab !== 'digital-twin' && tab !== 'ai-predictions') {
      setSelectedRobotId(null);
    }
    setActiveTab(tab);
  }, []);

  useEffect(() => {
    if (!user) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        setCommandOpen(false);
        setHelpOpen(false);
        return;
      }

      if (isInput) return;

      const key = e.key.toLowerCase();
      if (key === 'g') {
        gChordRef.current = true;
        setTimeout(() => {
          gChordRef.current = false;
        }, 900);
        return;
      }

      if (gChordRef.current) {
        gChordRef.current = false;
        const map: Record<string, AppTab> = {
          d: 'dashboard',
          r: 'robots',
          t: 'digital-twin',
          a: 'ai-predictions',
          n: 'notifications',
          p: 'reports',
          s: 'settings',
        };
        if (map[key]) {
          e.preventDefault();
          handleNavigate(map[key]);
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, handleNavigate]);

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-8 flex items-center justify-center">
        <div className="w-full max-w-4xl">
          <CardSkeleton count={4} />
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPortal theme={theme} onToggleTheme={toggleTheme} />;
  }

  return (
    <>
      <DashboardLayout
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        theme={theme}
        onToggleTheme={toggleTheme}
        unreadNotifications={unreadNotifications}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <Suspense fallback={<CardSkeleton count={4} />}>
              {activeTab === 'dashboard' && (
                <FleetDashboardView
                  onNavigate={handleNavigate}
                  onSyncUnreadCount={setUnreadNotifications}
                />
              )}
              {activeTab === 'robots' && (
                <RobotsManagementView
                  initialSelectedRobotId={selectedRobotId}
                  onNavigate={handleNavigate}
                />
              )}
              {activeTab === 'digital-twin' && (
                <DigitalTwinView
                  initialRobotId={selectedRobotId}
                  onNavigate={handleNavigate}
                />
              )}
              {activeTab === 'ai-predictions' && (
                <AiPredictionsView initialRobotId={selectedRobotId} />
              )}
              {activeTab === 'notifications' && (
                <NotificationsView onSyncUnreadCount={setUnreadNotifications} />
              )}
              {activeTab === 'reports' && <ReportsView />}
              {activeTab === 'settings' && (
                <SettingsHubView theme={theme} onToggleTheme={toggleTheme} />
              )}
              {activeTab === 'profile' && <ProfileView />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </DashboardLayout>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={handleNavigate}
      />
      <HelpAboutModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
