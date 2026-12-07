import React, { useMemo, useState } from 'react';
import {
  Search,
  Copy,
  Check,
  Download,
  BarChart3,
  Edit3,
  CopyPlus,
  Trash2,
  Power,
  Eye,
  X,
  Plus,
} from 'lucide-react';
import { QRCanvasPreview } from './QRCanvasPreview';
import { exportQRCode } from '../lib/qrRenderer';
import { buildTrackingUrl } from '../lib/qrService';
import type { QRCodeRecord, ScanEventRecord } from '../types/qr';

interface MyQRCodesViewProps {
  isSignedIn: boolean;
  qrCodes: QRCodeRecord[];
  scanEvents: ScanEventRecord[];
  onCreateNew: () => void;
  onEdit: (qr: QRCodeRecord) => void;
  onDuplicate: (qr: QRCodeRecord) => Promise<void>;
  onToggleActive: (qr: QRCodeRecord, active: boolean) => Promise<void>;
  onDelete: (qr: QRCodeRecord) => Promise<void>;
  onViewAnalytics: (qrId: string) => void;
  onRequestSignIn: () => void;
}

export const MyQRCodesView: React.FC<MyQRCodesViewProps> = ({
  isSignedIn,
  qrCodes,
  scanEvents,
  onCreateNew,
  onEdit,
  onDuplicate,
  onToggleActive,
  onDelete,
  onViewAnalytics,
  onRequestSignIn,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'dynamic' | 'static'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [inspectQR, setInspectQR] = useState<QRCodeRecord | null>(null);
  const [downloadMenuId, setDownloadMenuId] = useState<string | null>(null);

  const scanCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of scanEvents) {
      map.set(ev.qrId, (map.get(ev.qrId) || 0) + 1);
    }
    return map;
  }, [scanEvents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return qrCodes.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (modeFilter !== 'all' && item.mode !== modeFilter) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.destinationUrl.toLowerCase().includes(q) ||
          item.shortCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [qrCodes, search, statusFilter, modeFilter]);

  const handleCopy = async (qr: QRCodeRecord) => {
    const url = qr.mode === 'dynamic' ? buildTrackingUrl(qr.shortCode) : qr.destinationUrl;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(qr.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Sign in to Access Saved QR Codes</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Your saved QR codes, transparent logo designs, and dynamic tracking links are stored privately in your account.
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
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, destination, or code..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'active', 'inactive'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'dynamic', 'static'] as const).map((md) => (
              <button
                key={md}
                type="button"
                onClick={() => setModeFilter(md)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  modeFilter === md ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {md === 'all' ? 'All Modes' : md}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New QR Code
        </button>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <h3 className="text-base font-semibold text-slate-900">
            {qrCodes.length === 0 ? 'No QR Codes Created Yet' : 'No Matching QR Codes'}
          </h3>
          <p className="text-sm text-slate-500">
            {qrCodes.length === 0
              ? 'Create your first static or dynamic QR code in the studio editor.'
              : 'Try adjusting your search text or status filters.'}
          </p>
          {qrCodes.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Create First QR Code
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {filtered.map((qr) => {
            const scans = scanCounts.get(qr.id) || 0;
            const dateStr = qr.createdAt
              ? qr.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              : 'Just now';

            return (
              <div
                key={qr.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/60 transition-colors"
              >
                <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                  <div className="border border-slate-200 rounded-lg p-1.5 bg-white shrink-0">
                    <QRCanvasPreview
                      payload={qr.encodedPayload}
                      design={qr.design}
                      displaySize={68}
                      renderResolution={200}
                    />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{qr.name}</h3>
                      <span
                        className={`text-xs font-medium ${
                          qr.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {qr.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 font-mono truncate max-w-xl">
                      {qr.destinationUrl}
                    </p>

                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      <span>{qr.mode === 'dynamic' ? 'Dynamic' : 'Static'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{qr.contentType.toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>Created {dateStr}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-700 font-medium">
                        {qr.mode === 'dynamic' ? `${scans} scans` : 'No tracking (Static)'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInspectQR(qr)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    title="View"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>

                  <button
                    type="button"
                    onClick={() => onEdit(qr)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    title="Edit & Customize"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDownloadMenuId(downloadMenuId === qr.id ? null : qr.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                    {downloadMenuId === qr.id && (
                      <div className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded-lg shadow-md z-20 py-1">
                        {(
                          [
                            { id: 'transparent-png', label: 'Transparent PNG' },
                            { id: 'png', label: 'Standard PNG' },
                            { id: 'svg', label: 'Vector SVG' },
                            { id: 'pdf', label: 'Print PDF' },
                          ] as const
                        ).map((fmt) => (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => {
                              setDownloadMenuId(null);
                              exportQRCode({
                                format: fmt.id,
                                filename: qr.name,
                                payload: qr.encodedPayload,
                                design: qr.design,
                                exportSize: qr.design.size || 1024,
                                title: qr.name,
                                subtitle: qr.destinationUrl,
                              });
                            }}
                            className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            {fmt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(qr)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    title="Copy Link"
                  >
                    {copiedId === qr.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === qr.id ? 'Copied' : 'Copy Link'}
                  </button>

                  {qr.mode === 'dynamic' && (
                    <button
                      type="button"
                      onClick={() => onViewAnalytics(qr.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                      title="View Analytics"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      Analytics
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDuplicate(qr)}
                    className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    title="Duplicate"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleActive(qr, !qr.isActive)}
                    className={`p-1.5 border rounded-lg transition-colors ${
                      qr.isActive
                        ? 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                        : 'text-slate-500 border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                    title={qr.isActive ? 'Deactivate' : 'Activate'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>

                  {confirmDeleteId === qr.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDelete(qr);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(qr.id)}
                      className="p-1.5 text-rose-600 bg-white border border-slate-200 rounded-lg hover:bg-rose-50"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick View Modal */}
      {inspectQR && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 truncate">{inspectQR.name}</h3>
              <button
                type="button"
                onClick={() => setInspectQR(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="py-4 bg-slate-50 border border-slate-200 rounded-xl flex justify-center">
              <QRCanvasPreview
                payload={inspectQR.encodedPayload}
                design={inspectQR.design}
                displaySize={260}
                renderResolution={640}
              />
            </div>
            <div className="space-y-1 text-xs text-slate-600">
              <p>
                <span className="font-medium text-slate-900">Destination: </span>
                <span className="font-mono break-all">{inspectQR.destinationUrl}</span>
              </p>
              {inspectQR.mode === 'dynamic' && (
                <p>
                  <span className="font-medium text-slate-900">Tracking URL: </span>
                  <a
                    href={buildTrackingUrl(inspectQR.shortCode)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-sky-700 hover:underline break-all"
                  >
                    {buildTrackingUrl(inspectQR.shortCode)}
                  </a>
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = inspectQR;
                  setInspectQR(null);
                  onEdit(target);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Open in Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
