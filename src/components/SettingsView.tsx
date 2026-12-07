import React, { useState } from 'react';
import { Save, LogOut } from 'lucide-react';
import type { ErrorCorrectionLevel, UserPreferences } from '../types/qr';

interface SettingsViewProps {
  isSignedIn: boolean;
  preferences: UserPreferences | null;
  onSavePreferences: (prefs: UserPreferences) => Promise<void>;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  isSignedIn,
  preferences,
  onSavePreferences,
  onSignIn,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(preferences?.displayName || '');
  const [defaultEC, setDefaultEC] = useState<ErrorCorrectionLevel>(
    preferences?.defaultErrorCorrection || 'M'
  );
  const [defaultSize, setDefaultSize] = useState<number>(preferences?.defaultSize || 1024);
  const [defaultQuietZone, setDefaultQuietZone] = useState<number>(
    preferences?.defaultQuietZone ?? 4
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferences) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await onSavePreferences({
        ...preferences,
        displayName: displayName.trim() || preferences.displayName,
        defaultErrorCorrection: defaultEC,
        defaultSize,
        defaultQuietZone,
      });
      setSavedMsg('Studio defaults saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      {/* Account Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Account & Authentication</h2>
        {isSignedIn && preferences ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-slate-900">{preferences.displayName || 'Studio Member'}</p>
              <p className="text-xs font-mono text-slate-500">{preferences.email}</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <p className="text-sm text-slate-600">
              Sign in with Google to persist QR codes, custom templates, and scan analytics.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              Sign in with Google
            </button>
          </div>
        )}
      </div>

      {/* Studio Defaults */}
      {isSignedIn && preferences && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900">Default Generator Preferences</h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Display Name</label>
            <input
              type="text"
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Default Error Correction</label>
              <select
                value={defaultEC}
                onChange={(e) => setDefaultEC(e.target.value as ErrorCorrectionLevel)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="L">L (7%)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Default Export Size</label>
              <select
                value={defaultSize}
                onChange={(e) => setDefaultSize(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg bg-white"
              >
                <option value={512}>512 × 512</option>
                <option value={1024}>1024 × 1024</option>
                <option value={2048}>2048 × 2048</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Default Quiet Zone</label>
              <input
                type="number"
                min={0}
                max={12}
                value={defaultQuietZone}
                onChange={(e) => setDefaultQuietZone(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {savedMsg && <p className="text-xs text-emerald-700">{savedMsg}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
