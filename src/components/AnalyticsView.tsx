import React, { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { buildTrackingUrl } from '../lib/qrService';
import type { QRCodeRecord, ScanEventRecord } from '../types/qr';

interface AnalyticsViewProps {
  isSignedIn: boolean;
  qrCodes: QRCodeRecord[];
  scanEvents: ScanEventRecord[];
  initialQrFilter?: string;
  onRequestSignIn: () => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  isSignedIn,
  qrCodes,
  scanEvents,
  initialQrFilter = 'all',
  onRequestSignIn,
}) => {
  const [selectedQrId, setSelectedQrId] = useState<string>(initialQrFilter || 'all');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'mobile' | 'tablet' | 'desktop'>('all');
  const [chartMode, setChartMode] = useState<'daily' | 'monthly'>('daily');

  const qrMap = useMemo(() => {
    const m = new Map<string, QRCodeRecord>();
    for (const q of qrCodes) m.set(q.id, q);
    return m;
  }, [qrCodes]);

  const dynamicQRCodes = useMemo(
    () => qrCodes.filter((q) => q.mode === 'dynamic'),
    [qrCodes]
  );

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const cutoff =
      dateRange === '7d'
        ? now - 7 * 86400000
        : dateRange === '30d'
        ? now - 30 * 86400000
        : dateRange === '90d'
        ? now - 90 * 86400000
        : 0;

    return scanEvents.filter((ev) => {
      if (selectedQrId !== 'all' && ev.qrId !== selectedQrId) return false;
      if (deviceFilter !== 'all' && ev.deviceType !== deviceFilter) return false;
      if (cutoff > 0 && (!ev.scannedAt || ev.scannedAt.getTime() < cutoff)) return false;
      return true;
    });
  }, [scanEvents, selectedQrId, dateRange, deviceFilter]);

  const metrics = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startWeek = now.getTime() - 7 * 86400000;
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const uniqueTokens = new Set<string>();
    let today = 0;
    let week = 0;
    let month = 0;

    const byDevice = new Map<string, number>();
    const byOs = new Map<string, number>();
    const byBrowser = new Map<string, number>();
    const byRegion = new Map<string, number>();
    const byQr = new Map<string, number>();

    for (const ev of filteredEvents) {
      if (ev.visitorToken) uniqueTokens.add(ev.visitorToken);
      const t = ev.scannedAt?.getTime() || 0;
      if (t >= startToday) today++;
      if (t >= startWeek) week++;
      if (t >= startMonth) month++;

      byDevice.set(ev.deviceType, (byDevice.get(ev.deviceType) || 0) + 1);
      byOs.set(ev.os, (byOs.get(ev.os) || 0) + 1);
      byBrowser.set(ev.browser, (byBrowser.get(ev.browser) || 0) + 1);
      byRegion.set(ev.region, (byRegion.get(ev.region) || 0) + 1);
      byQr.set(ev.qrId, (byQr.get(ev.qrId) || 0) + 1);
    }

    const toSortedArray = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count);

    return {
      total: filteredEvents.length,
      uniqueVisitors: uniqueTokens.size,
      today,
      week,
      month,
      devices: toSortedArray(byDevice),
      oses: toSortedArray(byOs),
      browsers: toSortedArray(byBrowser),
      regions: toSortedArray(byRegion),
      popularQRs: toSortedArray(byQr).map((item) => ({
        qrId: item.label,
        name: qrMap.get(item.label)?.name || item.label,
        shortCode: qrMap.get(item.label)?.shortCode || '',
        count: item.count,
      })),
    };
  }, [filteredEvents, qrMap]);

  const seriesData = useMemo(() => {
    const now = new Date();
    if (chartMode === 'daily') {
      const daysCount = dateRange === '7d' ? 7 : 14;
      const buckets = new Map<string, number>();
      for (const ev of filteredEvents) {
        if (!ev.scannedAt) continue;
        const d = ev.scannedAt;
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      const out: { label: string; count: number }[] = [];
      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        out.push({
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          count: buckets.get(k) || 0,
        });
      }
      return out;
    }

    // Monthly (last 6 months)
    const buckets = new Map<string, number>();
    for (const ev of filteredEvents) {
      if (!ev.scannedAt) continue;
      const d = ev.scannedAt;
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(k, (buckets.get(k) || 0) + 1);
    }
    const out: { label: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      out.push({
        label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
        count: buckets.get(k) || 0,
      });
    }
    return out;
  }, [filteredEvents, chartMode, dateRange]);

  const maxSeriesVal = Math.max(1, ...seriesData.map((s) => s.count));
  const selectedQrRecord = selectedQrId !== 'all' ? qrMap.get(selectedQrId) : undefined;

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Sign in to View Scan Analytics</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Dynamic QR code scan events, device breakdowns, and regional activity are accessible only to the QR code owner.
        </p>
        <button
          type="button"
          onClick={onRequestSignIn}
          className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedQrId}
            onChange={(e) => setSelectedQrId(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800"
          >
            <option value="all">All Dynamic QR Codes ({dynamicQRCodes.length})</option>
            {dynamicQRCodes.map((qr) => (
              <option key={qr.id} value={qr.id}>
                {qr.name} ({qr.shortCode})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: '90d', label: '90 Days' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setDateRange(r.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  dateRange === r.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <select
            value={deviceFilter}
            onChange={(e) =>
              setDeviceFilter(e.target.value as 'all' | 'mobile' | 'tablet' | 'desktop')
            }
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800"
          >
            <option value="all">All Devices</option>
            <option value="mobile">Mobile</option>
            <option value="tablet">Tablet</option>
            <option value="desktop">Desktop</option>
          </select>
        </div>

        {selectedQrRecord && selectedQrRecord.mode === 'dynamic' && (
          <a
            href={buildTrackingUrl(selectedQrRecord.shortCode)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            Test Dynamic Tracking Link
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* 5 Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500">Total Scans</span>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">{metrics.total}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500">Unique Visitors</span>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">{metrics.uniqueVisitors}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500">Scans Today</span>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">{metrics.today}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500">Scans This Week</span>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">{metrics.week}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 col-span-2 lg:col-span-1">
          <span className="text-xs text-slate-500">Scans This Month</span>
          <p className="text-2xl font-semibold text-slate-900 tabular-nums font-display">{metrics.month}</p>
        </div>
      </div>

      {/* Daily / Monthly Chart & Top QR Codes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {chartMode === 'daily' ? 'Daily Scan Trend' : 'Monthly Scan Trend'}
              </h3>
              <p className="text-xs text-slate-500">Real-time count of recorded redirect hits</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartMode('daily')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  chartMode === 'daily' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Daily
              </button>
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  chartMode === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="h-56 flex items-end gap-2 border-b border-slate-200 pb-2">
            {seriesData.map((pt) => {
              const pct = pt.count === 0 ? 3 : Math.max(8, Math.round((pt.count / maxSeriesVal) * 100));
              return (
                <div
                  key={pt.label}
                  className="flex-1 flex flex-col items-center justify-end h-full group"
                  title={`${pt.label}: ${pt.count} scans`}
                >
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 mb-1">
                    {pt.count > 0 ? pt.count : ''}
                  </span>
                  <div
                    className={`w-full rounded-t transition-colors ${
                      pt.count > 0 ? 'bg-slate-900 group-hover:bg-sky-600' : 'bg-slate-100'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[11px] font-mono text-slate-400">
            <span>{seriesData[0]?.label}</span>
            <span>{seriesData[Math.floor(seriesData.length / 2)]?.label}</span>
            <span>{seriesData[seriesData.length - 1]?.label}</span>
          </div>
        </div>

        {/* Most Popular QR Codes */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Scans by QR Code</h3>
          {metrics.popularQRs.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No scan events recorded for the selected filters yet.
            </p>
          ) : (
            <div className="space-y-3">
              {metrics.popularQRs.slice(0, 6).map((item) => {
                const pct = metrics.total > 0 ? Math.round((item.count / metrics.total) * 100) : 0;
                return (
                  <div key={item.qrId} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800 truncate pr-2">{item.name}</span>
                      <span className="font-mono tabular-nums text-slate-600 shrink-0">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-slate-900 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Breakdowns: Device, OS, Browser, Region */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { title: 'Device Type', items: metrics.devices },
          { title: 'Operating System', items: metrics.oses },
          { title: 'Browser', items: metrics.browsers },
          { title: 'Approximate Region', items: metrics.regions },
        ].map((group) => (
          <div key={group.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">{group.title}</h4>
            {group.items.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">No scan data yet</p>
            ) : (
              <div className="space-y-2.5">
                {group.items.slice(0, 5).map((row) => {
                  const pct = metrics.total > 0 ? Math.round((row.count / metrics.total) * 100) : 0;
                  return (
                    <div key={row.label} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 capitalize truncate pr-2">{row.label}</span>
                      <span className="font-mono tabular-nums text-slate-600 shrink-0">
                        {row.count} · {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Scan History Log Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Recent Scan History</h3>
          <span className="text-xs text-slate-500 tabular-nums">Showing {Math.min(50, filteredEvents.length)} of {filteredEvents.length}</span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">Zero Scans Recorded</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create a dynamic QR code and scan it with your phone camera or open its tracking URL to see live analytics here. Static QR codes do not report scans.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">QR Code</th>
                  <th className="py-2.5 px-4">Device</th>
                  <th className="py-2.5 px-4">OS</th>
                  <th className="py-2.5 px-4">Browser</th>
                  <th className="py-2.5 px-4">Region</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEvents.slice(0, 50).map((ev) => {
                  const qrName = qrMap.get(ev.qrId)?.name || ev.shortCode;
                  const timeStr = ev.scannedAt
                    ? ev.scannedAt.toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—';
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">{timeStr}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{qrName}</td>
                      <td className="py-2.5 px-4 capitalize text-slate-700">{ev.deviceType}</td>
                      <td className="py-2.5 px-4 text-slate-700">{ev.os}</td>
                      <td className="py-2.5 px-4 text-slate-700">{ev.browser}</td>
                      <td className="py-2.5 px-4 text-slate-700">{ev.region}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
