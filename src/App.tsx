import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  PlusSquare,
  QrCode,
  Palette,
  BarChart3,
  Settings,
  Menu,
  X,
  RefreshCw,
  LogIn,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RedirectLanding } from './components/RedirectLanding';
import { DashboardView } from './components/DashboardView';
import { QREditor } from './components/QREditor';
import { MyQRCodesView } from './components/MyQRCodesView';
import { TemplatesView } from './components/TemplatesView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import {
  auth,
  formatFirebaseAuthError,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  deleteQRCodeRecord,
  deleteUserTemplate,
  ensureUserProfile,
  listUserQRCodes,
  listUserScanEvents,
  listUserTemplates,
  saveNewQRCode,
  saveUserTemplate,
  toggleQRCodeActive,
  updateExistingQRCode,
  updateUserPreferences,
} from './lib/qrService';
import type {
  AppSection,
  QRCodeRecord,
  QRDesignConfig,
  QRTemplatePreset,
  ScanEventRecord,
  UserPreferences,
} from './types/qr';

const NAV_ITEMS: {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create', label: 'Create QR Code', icon: PlusSquare },
  { id: 'my-codes', label: 'My QR Codes', icon: QrCode },
  { id: 'templates', label: 'Templates & Designs', icon: Palette },
  { id: 'analytics', label: 'Scan Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<AppSection, string> = {
  dashboard: 'Dashboard',
  create: 'Create QR Code',
  'my-codes': 'My QR Codes',
  templates: 'Templates & Designs',
  analytics: 'Scan Analytics',
  settings: 'Settings',
};

function StudioApp() {
  const [section, setSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [qrCodes, setQrCodes] = useState<QRCodeRecord[]>([]);
  const [scanEvents, setScanEvents] = useState<ScanEventRecord[]>([]);
  const [customTemplates, setCustomTemplates] = useState<QRTemplatePreset[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<{
    code: string;
    title: string;
    message: string;
    actionLabel?: string;
    actionUrl?: string;
  } | null>(null);

  const [editingRecord, setEditingRecord] = useState<QRCodeRecord | null>(null);
  const [editorInitialDesign, setEditorInitialDesign] = useState<QRDesignConfig | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [analyticsQrFilter, setAnalyticsQrFilter] = useState<string>('all');

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(async (uid: string, currentUser: User) => {
    setLoadingData(true);
    try {
      const [prefs, codes, scans, tpls] = await Promise.all([
        ensureUserProfile({
          uid,
          displayName: currentUser.displayName,
          email: currentUser.email,
        }),
        listUserQRCodes(uid),
        listUserScanEvents(uid),
        listUserTemplates(uid),
      ]);
      setPreferences(prefs);
      setQrCodes(codes);
      setScanEvents(scans);
      setCustomTemplates(tpls);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setPreferences(null);
      setQrCodes([]);
      setScanEvents([]);
      setCustomTemplates([]);
      return;
    }
    loadWorkspaceData(user.uid, user);
  }, [authReady, user, loadWorkspaceData]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setSection('dashboard');
  };

  const navigateTo = (target: AppSection) => {
    setSection(target);
    setMobileMenuOpen(false);
  };

  const openFreshCreator = (initialDesign?: QRDesignConfig | null) => {
    setEditingRecord(null);
    setEditorInitialDesign(initialDesign || null);
    setEditorKey((k) => k + 1);
    navigateTo('create');
  };

  const openEditQR = (qr: QRCodeRecord) => {
    setEditingRecord(qr);
    setEditorInitialDesign(null);
    setEditorKey((k) => k + 1);
    navigateTo('create');
  };

  const handleSaveQR: React.ComponentProps<typeof QREditor>['onSaveQR'] = async (data) => {
    if (!user) return;
    if (data.existing) {
      const updated = await updateExistingQRCode({
        existing: data.existing,
        name: data.name,
        description: data.description,
        contentType: data.contentType,
        mode: data.mode,
        destinationUrl: data.destinationUrl,
        contentData: data.contentData,
        design: data.design,
        isActive: data.isActive,
      });
      setQrCodes((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingRecord(updated);
    } else {
      const created = await saveNewQRCode({
        ownerId: user.uid,
        name: data.name,
        description: data.description,
        contentType: data.contentType,
        mode: data.mode,
        destinationUrl: data.destinationUrl,
        contentData: data.contentData,
        design: data.design,
        shortCode: data.shortCode,
      });
      setQrCodes((prev) => [created, ...prev]);
      setEditingRecord(created);
    }
  };

  const handleDuplicateQR = async (qr: QRCodeRecord) => {
    if (!user) return;
    const created = await saveNewQRCode({
      ownerId: user.uid,
      name: `${qr.name} (Copy)`,
      description: qr.description,
      contentType: qr.contentType,
      mode: qr.mode,
      destinationUrl: qr.destinationUrl,
      contentData: qr.contentData,
      design: qr.design,
    });
    setQrCodes((prev) => [created, ...prev]);
  };

  const handleToggleActive = async (qr: QRCodeRecord, active: boolean) => {
    await toggleQRCodeActive(qr, active);
    setQrCodes((prev) =>
      prev.map((item) => (item.id === qr.id ? { ...item, isActive: active } : item))
    );
  };

  const handleDeleteQR = async (qr: QRCodeRecord) => {
    await deleteQRCodeRecord(qr);
    setQrCodes((prev) => prev.filter((item) => item.id !== qr.id));
  };

  const handleSaveTemplate = async (params: {
    name: string;
    description: string;
    design: QRDesignConfig;
  }) => {
    if (!user) return;
    const saved = await saveUserTemplate({
      ownerId: user.uid,
      name: params.name,
      description: params.description,
      design: params.design,
    });
    setCustomTemplates((prev) => [saved, ...prev]);
  };

  const handleDeleteTemplate = async (templateId: string) => {
    await deleteUserTemplate(templateId);
    setCustomTemplates((prev) => prev.filter((t) => t.id !== templateId));
  };

  const handleSavePreferences = async (prefs: UserPreferences) => {
    if (!user) return;
    await updateUserPreferences(user.uid, prefs);
    setPreferences(prefs);
  };

  const openAnalyticsFor = (qrId?: string) => {
    setAnalyticsQrFilter(qrId || 'all');
    navigateTo('analytics');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap"
          >
            FormaQR Studio
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'create' && section !== 'create') {
                    openFreshCreator();
                  } else {
                    navigateTo(item.id);
                  }
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          {user ? (
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-900 truncate">
                {user.displayName || 'Studio User'}
              </p>
              <p className="text-[11px] font-mono text-slate-500 truncate">{user.email}</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-lg font-bold text-slate-900 font-display">FormaQR Studio</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'create' && section !== 'create') {
                        openFreshCreator();
                      } else {
                        navigateTo(item.id);
                      }
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{SECTION_TITLES[section]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user && (section === 'dashboard' || section === 'analytics' || section === 'my-codes') && (
              <button
                type="button"
                onClick={() => loadWorkspaceData(user.uid, user)}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                title="Refresh scan stats"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
            {section !== 'create' && (
              <button
                type="button"
                onClick={() => openFreshCreator()}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Create QR Code
              </button>
            )}
          </div>
        </header>

        {authError && (
          <div className="mx-4 sm:mx-6 mt-4 p-4 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-rose-900">
                {authError.title}{' '}
                <span className="font-mono text-xs font-normal text-rose-700">({authError.code})</span>
              </p>
              <p className="text-xs text-rose-800">{authError.message}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {authError.actionUrl && authError.actionLabel && (
                <a
                  href={authError.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800 whitespace-nowrap"
                >
                  {authError.actionLabel}
                </a>
              )}
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="px-2.5 py-1.5 text-xs font-medium text-rose-800 border border-rose-200 bg-white rounded-lg hover:bg-rose-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {section === 'dashboard' && (
            <DashboardView
              isSignedIn={Boolean(user)}
              loadingData={loadingData}
              qrCodes={qrCodes}
              scanEvents={scanEvents}
              onQuickCreate={() => openFreshCreator()}
              onEditQR={openEditQR}
              onSelectTemplate={(tplDesign) => openFreshCreator(tplDesign)}
              onViewAnalytics={openAnalyticsFor}
              onRequestSignIn={handleSignIn}
            />
          )}

          {section === 'create' && (
            <QREditor
              key={editorKey}
              isSignedIn={Boolean(user)}
              editingRecord={editingRecord}
              initialDesign={editorInitialDesign}
              customTemplates={customTemplates}
              defaultErrorCorrection={preferences?.defaultErrorCorrection || 'M'}
              defaultSize={preferences?.defaultSize || 1024}
              defaultQuietZone={preferences?.defaultQuietZone ?? 4}
              onSaveQR={handleSaveQR}
              onSaveTemplate={handleSaveTemplate}
              onRequestSignIn={handleSignIn}
              onCancelEdit={() => openFreshCreator()}
            />
          )}

          {section === 'my-codes' && (
            <MyQRCodesView
              isSignedIn={Boolean(user)}
              qrCodes={qrCodes}
              scanEvents={scanEvents}
              onCreateNew={() => openFreshCreator()}
              onEdit={openEditQR}
              onDuplicate={handleDuplicateQR}
              onToggleActive={handleToggleActive}
              onDelete={handleDeleteQR}
              onViewAnalytics={(qrId) => openAnalyticsFor(qrId)}
              onRequestSignIn={handleSignIn}
            />
          )}

          {section === 'templates' && (
            <TemplatesView
              customTemplates={customTemplates}
              onSelectTemplate={(tplDesign) => openFreshCreator(tplDesign)}
              onDeleteCustomTemplate={handleDeleteTemplate}
            />
          )}

          {section === 'analytics' && (
            <AnalyticsView
              isSignedIn={Boolean(user)}
              qrCodes={qrCodes}
              scanEvents={scanEvents}
              initialQrFilter={analyticsQrFilter}
              onRequestSignIn={handleSignIn}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              isSignedIn={Boolean(user)}
              preferences={preferences}
              onSavePreferences={handleSavePreferences}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const pathMatch =
    typeof window !== 'undefined'
      ? window.location.pathname.match(/^\/r\/([a-zA-Z0-9_\-]+)\/?$/)
      : null;

  return (
    <ErrorBoundary>
      {pathMatch ? <RedirectLanding shortCode={pathMatch[1]} /> : <StudioApp />}
    </ErrorBoundary>
  );
}
