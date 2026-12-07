import React, { useMemo } from 'react';
import { Plus, ArrowUpRight, QrCode, BarChart3 } from 'lucide-react';
import { QRCanvasPreview } from './QRCanvasPreview';
import { SYSTEM_TEMPLATES } from '../lib/templates';
import type { QRCodeRecord, QRDesignConfig, ScanEventRecord } from '../types/qr';

interface DashboardViewProps {
  isSignedIn: boolean;
  loadingData: boolean;
  qrCodes: QRCodeRecord[];
  scanEvents: ScanEventRecord[];
  onQuickCreate: () => void;
  onEditQR: (qr: QRCodeRecord) => void;
  onSelectTemplate: (design: QRDesignConfig) => void;
  onViewAnalytics: (qrId?: string) => void;
  onRequestSignIn: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  isSignedIn,
  loadingData,
  qrCodes,
  scanEvents,
  onQuickCreate,
  onEditQR,
  onSelectTemplate,
  onViewAnalytics,
  onRequestSignIn,
}) => {
  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const scansByQr = new Map<string, number>();
    let scansToday = 0;

    for (const ev of scanEvents) {
      scansByQr.set(ev.qrId, (scansByQr.get(ev.qrId) || 0) + 1);
      if (ev.scannedAt && ev.scannedAt.getTime() >= startOfToday) {
        scansToday++;
      }
    }

    let topQr: QRCodeRecord | null = null;
    let topCount = 0;
    for (const qr of qrCodes) {
      const c = scansByQr.get(qr.id) || 0;
      if (c > topCount) {
        topCount = c;
        topQr = qr;
      }
    }

    return {
      totalCodes: qrCodes.length,
      totalScans: scanEvents.length,
      scansToday,
      topQr,
      topCount,
      scansByQr,
    };
  }, [qrCodes, scanEvents]);

  // 14-day daily scan series from real recorded scanEvents
  const chartDays = useMemo(() => {
    const days: { key: string; label: string; count: number }[] = [];
    const now = new Date();
    const countMap = new Map<string, number>();

    for (const ev of scanEvents) {
      if (!ev.scannedAt) continue;
      const d = ev.scannedAt;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      countMap.set(key, (countMap.get(key) || 0) + 1);
    }

    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      days.push({ key, label, count: countMap.get(key) || 0 });
    }
    return days;
  }, [scanEvents]);

  const maxDayCount = Math.max(1, ...chartDays.map((d) => d.count));
  const recentQRs = qrCodes.slice(0, 5);
  const popularTemplates = [
    SYSTEM_TEMPLATES.find((t) => t.id === 'branded-center-logo'),
    SYSTEM_TEMPLATES.find((t) => t.id === 'modern-gradient'),
    SYSTEM_TEMPLATES.find((t) => t.id === 'luxury-black-gold'),
    SYSTEM_TEMPLATES.find((t) => t.id === 'classic-bw'),
  ].filter(Boolean) as typeof SYSTEM_TEMPLATES;

  return (
    <div className="space-y-6">
      {/* Studio Action Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900">QR Design & Analytics Overview</h2>
          <p className="text-sm text-slate-600">
            Design custom QR codes with alpha-transparent PNG logos and monitor real-time dynamic scan activity.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {!isSignedIn && (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Sign in with Google
            </button>
          )}
          <button
            type="button"
            onClick={onQuickCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Quick Create QR Code
          </button>
        </div>
      </div>

      {/* 4 Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Total QR Codes Created</p>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">
            {loadingData ? '—' : stats.totalCodes}
          </p>
          <p className="text-xs text-slate-500">
            {qrCodes.filter((q) => q.mode === 'dynamic').length} dynamic ·{' '}
            {qrCodes.filter((q) => q.mode === 'static').length} static
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Total Scans</p>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">
            {loadingData ? '—' : stats.totalScans}
          </p>
          <p className="text-xs text-slate-500">Recorded across dynamic links</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Scans Today</p>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">
            {loadingData ? '—' : stats.scansToday}
          </p>
          <p className="text-xs text-slate-500">Since midnight local time</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Most Scanned QR Code</p>
          <p className="text-lg font-semibold text-slate-900 truncate font-display">
            {loadingData ? '—' : stats.topQr ? stats.topQr.name : 'No scans yet'}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {stats.topQr ? `${stats.topCount} recorded scans` : 'Create & scan a dynamic QR'}
          </p>
        </div>
      </div>

      {/* Main Split: Scan Activity Chart + Recent QR Codes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Scan Activity Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">14-Day Scan Activity</h3>
              <p className="text-xs text-slate-500">Daily verified scans on active dynamic QR links</p>
            </div>
            <button
              type="button"
              onClick={() => onViewAnalytics()}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              Full Analytics
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="pt-2">
            <div className="h-52 flex items-end gap-2 border-b border-slate-200 pb-2">
              {chartDays.map((day) => {
                const heightPct = day.count === 0 ? 3 : Math.max(8, Math.round((day.count / maxDayCount) * 100));
                return (
                  <div
                    key={day.key}
                    className="flex-1 flex flex-col items-center justify-end h-full group"
                    title={`${day.label}: ${day.count} scans`}
                  >
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 mb-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {day.count}
                    </span>
                    <div
                      className={`w-full rounded-t transition-colors ${
                        day.count > 0 ? 'bg-slate-900 group-hover:bg-sky-600' : 'bg-slate-100'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] font-mono text-slate-400 pt-2">
              <span>{chartDays[0]?.label}</span>
              <span>{chartDays[6]?.label}</span>
              <span>{chartDays[13]?.label}</span>
            </div>
          </div>
        </div>

        {/* Recent QR Codes */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Recent QR Codes</h3>
            <span className="text-xs text-slate-500 tabular-nums">{qrCodes.length} total</span>
          </div>

          {!isSignedIn ? (
            <div className="py-10 text-center space-y-3">
              <QrCode className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-600">Sign in with Google to save and manage QR codes across sessions.</p>
              <button
                type="button"
                onClick={onRequestSignIn}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Sign in with Google
              </button>
            </div>
          ) : recentQRs.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <QrCode className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-600">No QR codes saved yet. Create your first custom design.</p>
              <button
                type="button"
                onClick={onQuickCreate}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Create QR Code
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {recentQRs.map((qr) => {
                const count = stats.scansByQr.get(qr.id) || 0;
                return (
                  <div key={qr.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="border border-slate-200 rounded-lg p-1 bg-white shrink-0">
                        <QRCanvasPreview
                          payload={qr.encodedPayload}
                          design={qr.design}
                          displaySize={44}
                          renderResolution={160}
                          showCheckerboard={false}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{qr.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {qr.mode === 'dynamic' ? 'Dynamic' : 'Static'} · {qr.contentType.toUpperCase()} ·{' '}
                          <span className="tabular-nums">{count} scans</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewAnalytics(qr.id)}
                        className="p-2 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg"
                        title="View Analytics"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditQR(qr)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Popular QR Designs */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Popular Studio Designs</h3>
            <p className="text-xs text-slate-500">Select any preset to open directly in the studio editor</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {popularTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/40"
            >
              <div className="flex items-center justify-center py-3 bg-white border border-slate-200/70 rounded-lg">
                <QRCanvasPreview
                  payload="https://formaqr.studio"
                  design={tpl.design}
                  displaySize={132}
                  renderResolution={280}
                />
              </div>
              <div className="space-y-1">
                <p className="text-xs text-slate-500">{tpl.category}</p>
                <h4 className="text-sm font-semibold text-slate-900">{tpl.name}</h4>
                <p className="text-xs text-slate-600 line-clamp-2">{tpl.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTemplate(tpl.design)}
                className="w-full py-2 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors"
              >
                Use This Design
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
