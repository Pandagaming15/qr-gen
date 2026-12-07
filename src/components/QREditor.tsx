import React, { useMemo, useRef, useState } from 'react';
import {
  Link2,
  FileText,
  Mail,
  Phone,
  MessageSquare,
  Wifi,
  Contact,
  MapPin,
  Share2,
  MessageCircle,
  FileDown,
  Upload,
  Trash2,
  Download,
  Save,
  BookmarkPlus,
  AlertTriangle,
  Copy,
  Check,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import { QRCanvasPreview } from './QRCanvasPreview';
import { buildQRDestination, serializeContentData } from '../lib/qrPayload';
import { exportQRCode, processUploadedLogoFile } from '../lib/qrRenderer';
import { DEFAULT_BRAND_EMBLEM_SVG, DEFAULT_DESIGN_CONFIG, SYSTEM_TEMPLATES } from '../lib/templates';
import { buildTrackingUrl, generateShortCode } from '../lib/qrService';
import type {
  ErrorCorrectionLevel,
  LogoBgMode,
  LogoShape,
  QRCodeRecord,
  QRContentFields,
  QRContentType,
  QRDesignConfig,
  QREyeStyle,
  QRMode,
  QRPatternStyle,
  QRTemplatePreset,
} from '../types/qr';

interface QREditorProps {
  isSignedIn: boolean;
  editingRecord: QRCodeRecord | null;
  initialDesign?: QRDesignConfig | null;
  customTemplates: QRTemplatePreset[];
  defaultErrorCorrection: ErrorCorrectionLevel;
  defaultSize: number;
  defaultQuietZone: number;
  onSaveQR: (data: {
    existing: QRCodeRecord | null;
    name: string;
    description: string;
    contentType: QRContentType;
    mode: QRMode;
    destinationUrl: string;
    contentData: Record<string, string | boolean>;
    design: QRDesignConfig;
    shortCode: string;
    isActive: boolean;
  }) => Promise<void>;
  onSaveTemplate: (params: {
    name: string;
    description: string;
    design: QRDesignConfig;
  }) => Promise<void>;
  onRequestSignIn: () => void;
  onCancelEdit: () => void;
}

const CONTENT_TYPES: { id: QRContentType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'url', label: 'Website URL', icon: Link2 },
  { id: 'text', label: 'Text', icon: FileText },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'phone', label: 'Phone', icon: Phone },
  { id: 'sms', label: 'SMS', icon: MessageSquare },
  { id: 'wifi', label: 'Wi-Fi', icon: Wifi },
  { id: 'vcard', label: 'vCard', icon: Contact },
  { id: 'location', label: 'Location', icon: MapPin },
  { id: 'social', label: 'Social', icon: Share2 },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'pdf', label: 'PDF / File', icon: FileDown },
];

const PATTERN_OPTIONS: { id: QRPatternStyle; label: string }[] = [
  { id: 'square', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'dots', label: 'Dots' },
  { id: 'extra-rounded', label: 'Extra Rounded' },
  { id: 'circular', label: 'Circular' },
  { id: 'geometric', label: 'Geometric' },
];

const EYE_OPTIONS: { id: QREyeStyle; label: string }[] = [
  { id: 'square', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'diamond', label: 'Diamond' },
];

type LeftTab = 'content' | 'colors' | 'patterns' | 'logo';

export const QREditor: React.FC<QREditorProps> = ({
  isSignedIn,
  editingRecord,
  initialDesign,
  customTemplates,
  defaultErrorCorrection,
  defaultSize,
  defaultQuietZone,
  onSaveQR,
  onSaveTemplate,
  onRequestSignIn,
  onCancelEdit,
}) => {
  const [leftTab, setLeftTab] = useState<LeftTab>('content');
  const [name, setName] = useState(editingRecord?.name || 'Website Campaign QR');
  const [description, setDescription] = useState(editingRecord?.description || '');
  const [contentType, setContentType] = useState<QRContentType>(editingRecord?.contentType || 'url');
  const [mode, setMode] = useState<QRMode>(editingRecord?.mode || 'dynamic');
  const [shortCode] = useState(() => editingRecord?.shortCode || generateShortCode());
  const [isActive, setIsActive] = useState(editingRecord?.isActive ?? true);

  const [fields, setFields] = useState<QRContentFields>(() => {
    if (editingRecord?.contentData) {
      return editingRecord.contentData as unknown as QRContentFields;
    }
    return {
      url: 'https://formaqr.studio',
      encryption: 'WPA',
      platform: 'Instagram',
    };
  });

  const [design, setDesign] = useState<QRDesignConfig>(() => {
    if (editingRecord?.design) return editingRecord.design;
    if (initialDesign) return initialDesign;
    return {
      ...DEFAULT_DESIGN_CONFIG,
      errorCorrection: defaultErrorCorrection,
      size: defaultSize,
      quietZone: defaultQuietZone,
    };
  });

  const [exportPreset, setExportPreset] = useState<512 | 1024 | 2048 | 'custom'>(1024);
  const [customExportSize, setCustomExportSize] = useState<number>(1500);
  const [exportBgMode, setExportBgMode] = useState<'current' | 'transparent' | 'white' | 'custom'>('current');
  const [exportCustomBg, setExportCustomBg] = useState<string>('#ffffff');

  const [logoStatus, setLogoStatus] = useState<string>('');
  const [logoError, setLogoError] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [exporting, setExporting] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDesc, setTemplateDesc] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const built = useMemo(() => buildQRDestination(contentType, fields), [contentType, fields]);
  const trackingUrl = useMemo(() => buildTrackingUrl(shortCode), [shortCode]);
  const livePayload = mode === 'dynamic' ? trackingUrl : built.destination;

  const updateField = <K extends keyof QRContentFields>(key: K, value: QRContentFields[K]) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const updateDesign = (patch: Partial<QRDesignConfig>) => {
    setDesign((prev) => ({ ...prev, ...patch }));
  };

  const updateLogo = (patch: Partial<QRDesignConfig['logo']>) => {
    setDesign((prev) => ({
      ...prev,
      logo: { ...prev.logo, ...patch },
    }));
  };

  const handleLogoFileChange = async (file: File | undefined) => {
    if (!file) return;
    setLogoError('');
    setLogoStatus('');
    try {
      const processed = await processUploadedLogoFile(file);
      setDesign((prev) => ({
        ...prev,
        // Automatically ensure H error correction for scannability when adding a center logo
        errorCorrection: prev.errorCorrection === 'L' || prev.errorCorrection === 'M' ? 'H' : prev.errorCorrection,
        logo: {
          ...prev.logo,
          enabled: true,
          dataUrl: processed.dataUrl,
          // Preserve alpha transparency by default—never auto-add a white box!
          bgMode: prev.logo.bgMode || 'transparent',
        },
      }));
      setLogoStatus(
        `${file.name} loaded (${processed.width}×${processed.height}${processed.hasAlphaFormat ? ' · Alpha preserved' : ''})`
      );
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not process logo image.');
    }
  };

  const handleApplyPreset = (preset: QRTemplatePreset) => {
    setDesign((prev) => ({
      ...preset.design,
      // Keep user's uploaded logo if they already uploaded one and preset has no custom logo, or use preset's logo if it's Branded
      logo:
        prev.logo.enabled && prev.logo.dataUrl && !preset.design.logo.enabled
          ? prev.logo
          : preset.design.logo,
    }));
  };

  const effectiveExportSize = exportPreset === 'custom'
    ? Math.min(4096, Math.max(256, Number(customExportSize) || 1024))
    : exportPreset;

  const getExportDesign = (): QRDesignConfig => {
    if (exportBgMode === 'transparent') {
      return { ...design, bgTransparent: true };
    }
    if (exportBgMode === 'white') {
      return { ...design, bgTransparent: false, bgColor: '#ffffff' };
    }
    if (exportBgMode === 'custom') {
      return { ...design, bgTransparent: false, bgColor: exportCustomBg };
    }
    return design;
  };

  const handleExport = async (format: 'png' | 'transparent-png' | 'svg' | 'pdf') => {
    setExporting(format);
    try {
      await exportQRCode({
        format,
        filename: name || 'formaqr-code',
        payload: livePayload,
        design: getExportDesign(),
        exportSize: effectiveExportSize,
        title: name,
        subtitle: mode === 'dynamic' ? trackingUrl : built.summary,
      });
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleSave = async () => {
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    if (!built.isValid) {
      setLeftTab('content');
      setSaveMessage(built.error || 'Please complete the required QR content fields.');
      return;
    }
    setSaving(true);
    setSaveMessage('');
    try {
      await onSaveQR({
        existing: editingRecord,
        name: name.trim() || 'Untitled QR Code',
        description: description.trim(),
        contentType,
        mode,
        destinationUrl: built.destination,
        contentData: serializeContentData(fields),
        design,
        shortCode,
        isActive,
      });
      setSaveMessage(editingRecord ? 'Changes saved to your library.' : 'QR code saved to your library.');
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'Failed to save QR code.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    if (!templateName.trim()) return;
    await onSaveTemplate({
      name: templateName.trim(),
      description: templateDesc.trim(),
      design,
    });
    setTemplateName('');
    setTemplateDesc('');
    setShowTemplateModal(false);
    setSaveMessage('Custom design saved to Templates.');
  };

  const handleCopyTracking = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const scannabilityWarnings: string[] = [];
  if (design.quietZone < 2) {
    scannabilityWarnings.push('Quiet zone below 2 modules may reduce camera scan reliability.');
  }
  if (design.logo.enabled && design.logo.dataUrl && design.errorCorrection !== 'H' && design.errorCorrection !== 'Q') {
    scannabilityWarnings.push('Switch Error Correction to Q or H when placing a center logo.');
  }
  if (design.logo.enabled && design.logo.sizeRatio > 0.32) {
    scannabilityWarnings.push('Logo exceeds 32% of QR area; test with a phone camera before printing.');
  }

  const allQuickPresets = [...customTemplates.slice(0, 3), ...SYSTEM_TEMPLATES.slice(0, 9)];

  return (
    <div className="space-y-4">
      {editingRecord && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="text-sm text-slate-700">
            Editing <span className="font-semibold text-slate-900">{editingRecord.name}</span>
            <span className="mx-2 text-slate-300">·</span>
            <span className="font-mono text-xs text-slate-500">{editingRecord.shortCode}</span>
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Start Fresh QR
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Content, Colors, Patterns, Transparent Logo */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/70 p-1 gap-1">
            {(
              [
                { id: 'content', label: 'Content' },
                { id: 'colors', label: 'Colors' },
                { id: 'patterns', label: 'Style' },
                { id: 'logo', label: 'Logo PNG' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLeftTab(tab.id)}
                className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  leftTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-5 max-h-[calc(100vh-210px)] overflow-y-auto">
            {leftTab === 'content' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">QR Code Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={120}
                      placeholder="e.g. Product Packaging Link"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Description (optional)</label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={500}
                      placeholder="Campaign notes or print placement"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                    />
                  </div>
                </div>

                {/* Static vs Dynamic */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">Tracking Mode</label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMode('dynamic')}
                      className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                        mode === 'dynamic'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Dynamic (Tracked)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('static')}
                      className={`py-2 px-3 text-xs font-medium rounded-md transition-colors ${
                        mode === 'static'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Static (Direct)
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {mode === 'dynamic'
                      ? 'Encodes a unique tracking link so you can measure scans, devices, and update the destination later.'
                      : 'Encodes content directly inside the QR matrix. Works offline forever, with no scan tracking.'}
                  </p>
                </div>

                {/* QR Content Type Grid */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">QR Content Type</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CONTENT_TYPES.map((ct) => {
                      const Icon = ct.icon;
                      const active = contentType === ct.id;
                      return (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => setContentType(ct.id)}
                          className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors text-left ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{ct.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dynamic Content Inputs per Type */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  {contentType === 'url' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Website URL</label>
                      <input
                        type="url"
                        value={fields.url || ''}
                        onChange={(e) => updateField('url', e.target.value)}
                        placeholder="https://yourdomain.com/launch"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  )}

                  {contentType === 'pdf' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">PDF or File URL</label>
                        <input
                          type="url"
                          value={fields.url || ''}
                          onChange={(e) => updateField('url', e.target.value)}
                          placeholder="https://yourdomain.com/brochure.pdf"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Document Title</label>
                        <input
                          type="text"
                          value={fields.fileTitle || ''}
                          onChange={(e) => updateField('fileTitle', e.target.value)}
                          placeholder="2026 Product Catalog"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                    </>
                  )}

                  {contentType === 'text' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Text Message</label>
                      <textarea
                        rows={4}
                        value={fields.text || ''}
                        onChange={(e) => updateField('text', e.target.value)}
                        placeholder="Enter plain text, promo codes, or instructions..."
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  )}

                  {contentType === 'email' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Recipient Email</label>
                        <input
                          type="email"
                          value={fields.email || ''}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="contact@company.com"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject</label>
                        <input
                          type="text"
                          value={fields.subject || ''}
                          onChange={(e) => updateField('subject', e.target.value)}
                          placeholder="Inquiry from QR Scan"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Message Body</label>
                        <textarea
                          rows={3}
                          value={fields.body || ''}
                          onChange={(e) => updateField('body', e.target.value)}
                          placeholder="Hello, I would like to learn more..."
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                    </>
                  )}

                  {contentType === 'phone' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
                      <input
                        type="tel"
                        value={fields.phone || ''}
                        onChange={(e) => updateField('phone', e.target.value)}
                        placeholder="+1 415 555 0199"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  )}

                  {(contentType === 'sms' || contentType === 'whatsapp') && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          {contentType === 'whatsapp' ? 'WhatsApp Number (with country code)' : 'Phone Number'}
                        </label>
                        <input
                          type="tel"
                          value={fields.phone || ''}
                          onChange={(e) => updateField('phone', e.target.value)}
                          placeholder="+1 415 555 0199"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Pre-filled Message</label>
                        <textarea
                          rows={3}
                          value={fields.message || ''}
                          onChange={(e) => updateField('message', e.target.value)}
                          placeholder="Hi! I scanned your QR code..."
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                    </>
                  )}

                  {contentType === 'wifi' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Network Name (SSID)</label>
                        <input
                          type="text"
                          value={fields.ssid || ''}
                          onChange={(e) => updateField('ssid', e.target.value)}
                          placeholder="Studio_Guest_5G"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">Encryption</label>
                          <select
                            value={fields.encryption || 'WPA'}
                            onChange={(e) => updateField('encryption', e.target.value as 'WPA' | 'WEP' | 'nopass')}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="WPA">WPA / WPA2</option>
                            <option value="WEP">WEP</option>
                            <option value="nopass">Open (No Password)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                          <input
                            type="text"
                            disabled={fields.encryption === 'nopass'}
                            value={fields.password || ''}
                            onChange={(e) => updateField('password', e.target.value)}
                            placeholder="Network key"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                          />
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(fields.hidden)}
                          onChange={(e) => updateField('hidden', e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        Hidden SSID network
                      </label>
                    </>
                  )}

                  {contentType === 'vcard' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">First Name</label>
                          <input
                            type="text"
                            value={fields.firstName || ''}
                            onChange={(e) => updateField('firstName', e.target.value)}
                            placeholder="Alex"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Last Name</label>
                          <input
                            type="text"
                            value={fields.lastName || ''}
                            onChange={(e) => updateField('lastName', e.target.value)}
                            placeholder="Rivera"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Organization</label>
                          <input
                            type="text"
                            value={fields.organization || ''}
                            onChange={(e) => updateField('organization', e.target.value)}
                            placeholder="Northstar Design"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Job Title</label>
                          <input
                            type="text"
                            value={fields.jobTitle || ''}
                            onChange={(e) => updateField('jobTitle', e.target.value)}
                            placeholder="Creative Director"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                          <input
                            type="tel"
                            value={fields.phone || ''}
                            onChange={(e) => updateField('phone', e.target.value)}
                            placeholder="+1 415 555 0140"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                          <input
                            type="email"
                            value={fields.email || ''}
                            onChange={(e) => updateField('email', e.target.value)}
                            placeholder="alex@studio.io"
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Website</label>
                        <input
                          type="url"
                          value={fields.website || ''}
                          onChange={(e) => updateField('website', e.target.value)}
                          placeholder="https://studio.io"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                        <input
                          type="text"
                          value={fields.address || ''}
                          onChange={(e) => updateField('address', e.target.value)}
                          placeholder="548 Market St, San Francisco, CA"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  {contentType === 'location' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Latitude</label>
                          <input
                            type="text"
                            value={fields.latitude || ''}
                            onChange={(e) => updateField('latitude', e.target.value)}
                            placeholder="37.7749"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Longitude</label>
                          <input
                            type="text"
                            value={fields.longitude || ''}
                            onChange={(e) => updateField('longitude', e.target.value)}
                            placeholder="-122.4194"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Or Search Address / Place</label>
                        <input
                          type="text"
                          value={fields.locationQuery || ''}
                          onChange={(e) => updateField('locationQuery', e.target.value)}
                          placeholder="Ferry Building, San Francisco"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  {contentType === 'social' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Platform</label>
                        <select
                          value={fields.platform || 'Instagram'}
                          onChange={(e) => updateField('platform', e.target.value as QRContentFields['platform'])}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="Instagram">Instagram</option>
                          <option value="X / Twitter">X / Twitter</option>
                          <option value="LinkedIn">LinkedIn</option>
                          <option value="TikTok">TikTok</option>
                          <option value="YouTube">YouTube</option>
                          <option value="Facebook">Facebook</option>
                          <option value="GitHub">GitHub</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Username or Profile URL</label>
                        <input
                          type="text"
                          value={fields.handleOrUrl || ''}
                          onChange={(e) => updateField('handleOrUrl', e.target.value)}
                          placeholder="@yourbrand or full https:// link"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {leftTab === 'colors' && (
              <div className="space-y-5">
                {/* Quick Color Swatches */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-2">Classic & Studio Palettes</label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Classic', fg: '#000000', bg: '#ffffff' },
                      { label: 'Slate', fg: '#0f172a', bg: '#f8fafc' },
                      { label: 'Navy', fg: '#1e3a8a', bg: '#ffffff' },
                      { label: 'Gold', fg: '#d4af37', bg: '#0b0f17' },
                    ].map((swatch) => (
                      <button
                        key={swatch.label}
                        type="button"
                        onClick={() =>
                          updateDesign({
                            fgColor: swatch.fg,
                            bgColor: swatch.bg,
                            bgTransparent: false,
                            fgGradientEnabled: false,
                          })
                        }
                        className="p-2 border border-slate-200 rounded-lg hover:border-slate-400 text-center space-y-1"
                      >
                        <div className="flex h-4 rounded overflow-hidden border border-slate-200">
                          <span className="w-1/2 h-full" style={{ backgroundColor: swatch.fg }} />
                          <span className="w-1/2 h-full" style={{ backgroundColor: swatch.bg }} />
                        </div>
                        <span className="block text-[11px] font-medium text-slate-700">{swatch.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Foreground & Gradient */}
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">Foreground Modules</label>
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={design.fgGradientEnabled}
                        onChange={(e) => updateDesign({ fgGradientEnabled: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Enable Gradient
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">
                        {design.fgGradientEnabled ? 'Start Color' : 'Module Color'}
                      </span>
                      <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2 py-1.5">
                        <input
                          type="color"
                          value={design.fgColor}
                          onChange={(e) => updateDesign({ fgColor: e.target.value })}
                          className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                        />
                        <input
                          type="text"
                          value={design.fgColor}
                          onChange={(e) => updateDesign({ fgColor: e.target.value })}
                          className="w-full text-xs font-mono text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>

                    {design.fgGradientEnabled && (
                      <div>
                        <span className="block text-[11px] text-slate-500 mb-1">End Color</span>
                        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2 py-1.5">
                          <input
                            type="color"
                            value={design.fgGradientColor2}
                            onChange={(e) => updateDesign({ fgGradientColor2: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                          />
                          <input
                            type="text"
                            value={design.fgGradientColor2}
                            onChange={(e) => updateDesign({ fgGradientColor2: e.target.value })}
                            className="w-full text-xs font-mono text-slate-700 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {design.fgGradientEnabled && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[11px] text-slate-500 mb-1">Gradient Type</span>
                        <select
                          value={design.fgGradientType}
                          onChange={(e) =>
                            updateDesign({ fgGradientType: e.target.value as 'linear' | 'radial' })
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="linear">Linear</option>
                          <option value="radial">Radial</option>
                        </select>
                      </div>
                      {design.fgGradientType === 'linear' && (
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                            <span>Angle</span>
                            <span className="font-mono tabular-nums">{design.fgGradientAngle}°</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={360}
                            value={design.fgGradientAngle}
                            onChange={(e) => updateDesign({ fgGradientAngle: Number(e.target.value) })}
                            className="w-full accent-slate-900"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Background Color & Alpha Transparency */}
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">Canvas Background</label>
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={design.bgTransparent}
                        onChange={(e) => updateDesign({ bgTransparent: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Transparent Background
                    </label>
                  </div>

                  {!design.bgTransparent ? (
                    <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <input
                        type="color"
                        value={design.bgColor}
                        onChange={(e) => updateDesign({ bgColor: e.target.value })}
                        className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                      />
                      <input
                        type="text"
                        value={design.bgColor}
                        onChange={(e) => updateDesign({ bgColor: e.target.value })}
                        className="w-full text-xs font-mono text-slate-700 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Alpha transparency enabled. Exported PNG & SVG files will have a true transparent background.
                    </p>
                  )}
                </div>

                {/* Finder Eye Colors */}
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">Finder / Eye Colors</label>
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={design.separateEyeColor}
                        onChange={(e) => updateDesign({ separateEyeColor: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Custom Eye Colors
                    </label>
                  </div>

                  {design.separateEyeColor && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[11px] text-slate-500 mb-1">Outer Ring</span>
                        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2 py-1.5">
                          <input
                            type="color"
                            value={design.eyeOuterColor}
                            onChange={(e) => updateDesign({ eyeOuterColor: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                          />
                          <input
                            type="text"
                            value={design.eyeOuterColor}
                            onChange={(e) => updateDesign({ eyeOuterColor: e.target.value })}
                            className="w-full text-xs font-mono text-slate-700 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 mb-1">Inner Pupil</span>
                        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2 py-1.5">
                          <input
                            type="color"
                            value={design.eyeInnerColor}
                            onChange={(e) => updateDesign({ eyeInnerColor: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                          />
                          <input
                            type="text"
                            value={design.eyeInnerColor}
                            onChange={(e) => updateDesign({ eyeInnerColor: e.target.value })}
                            className="w-full text-xs font-mono text-slate-700 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {leftTab === 'patterns' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">Module Pattern</label>
                  <div className="grid grid-cols-2 gap-2">
                    {PATTERN_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateDesign({ pattern: opt.id })}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                          design.pattern === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-200">
                  <label className="block text-xs font-medium text-slate-700">Finder / Eye Style</label>
                  <div className="grid grid-cols-2 gap-2">
                    {EYE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateDesign({ eyeStyle: opt.id })}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                          design.eyeStyle === opt.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-200">
                  <label className="block text-xs font-medium text-slate-700">Error Correction Level</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'L', pct: '7%' },
                        { id: 'M', pct: '15%' },
                        { id: 'Q', pct: '25%' },
                        { id: 'H', pct: '30%' },
                      ] as const
                    ).map((ec) => (
                      <button
                        key={ec.id}
                        type="button"
                        onClick={() => updateDesign({ errorCorrection: ec.id })}
                        className={`py-2 px-2 rounded-lg border text-center transition-colors ${
                          design.errorCorrection === ec.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block text-xs font-semibold">{ec.id}</span>
                        <span className="block text-[10px] opacity-80 tabular-nums">{ec.pct}</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">
                    High (H) allows up to 30% damage recovery—recommended when embedding a center logo.
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-200">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">Quiet Zone Margin</span>
                    <span className="font-mono tabular-nums text-slate-600">{design.quietZone} modules</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={design.quietZone}
                    onChange={(e) => updateDesign({ quietZone: Number(e.target.value) })}
                    className="w-full accent-slate-900"
                  />
                </div>
              </div>
            )}

            {leftTab === 'logo' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Center Logo (PNG Transparency Supported)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".png,.svg,.jpg,.jpeg,.webp,image/png,image/svg+xml,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleLogoFileChange(e.target.files?.[0])}
                  />
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleLogoFileChange(e.dataTransfer.files?.[0]);
                    }}
                    className="border border-dashed border-slate-300 rounded-xl p-4 text-center space-y-2.5 bg-slate-50/70"
                  >
                    {design.logo.enabled && design.logo.dataUrl ? (
                      <div className="space-y-3">
                        <div className="w-20 h-20 mx-auto rounded-lg border border-slate-200 alpha-checkerboard flex items-center justify-center p-2 overflow-hidden">
                          <img
                            src={design.logo.dataUrl}
                            alt="Uploaded logo preview"
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            Replace Logo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateLogo({ enabled: false, dataUrl: '' });
                              setLogoStatus('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Upload className="w-5 h-5 text-slate-400 mx-auto" />
                        <p className="text-xs text-slate-600">
                          Drop a transparent PNG, SVG, WebP, or JPG logo here
                        </p>
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                          >
                            Upload Logo
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDesign((prev) => ({
                                ...prev,
                                errorCorrection: 'H',
                                logo: {
                                  ...prev.logo,
                                  enabled: true,
                                  dataUrl: DEFAULT_BRAND_EMBLEM_SVG,
                                  bgMode: 'transparent',
                                },
                              }))
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            Use Sample Mark
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  {logoStatus && <p className="text-xs text-emerald-700">{logoStatus}</p>}
                  {logoError && <p className="text-xs text-rose-600">{logoError}</p>}
                </div>

                {design.logo.enabled && design.logo.dataUrl && (
                  <div className="space-y-4 pt-3 border-t border-slate-200">
                    {/* Logo Background Mode */}
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700">Logo Backing</label>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                        {(
                          [
                            { id: 'transparent', label: 'Transparent' },
                            { id: 'white', label: 'White' },
                            { id: 'custom', label: 'Custom' },
                          ] as { id: LogoBgMode; label: string }[]
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => updateLogo({ bgMode: m.id })}
                            className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                              design.logo.bgMode === m.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      {design.logo.bgMode === 'custom' && (
                        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-2">
                          <input
                            type="color"
                            value={design.logo.bgColor}
                            onChange={(e) => updateLogo({ bgColor: e.target.value })}
                            className="w-6 h-6 rounded cursor-pointer border-0 p-0 bg-transparent"
                          />
                          <input
                            type="text"
                            value={design.logo.bgColor}
                            onChange={(e) => updateLogo({ bgColor: e.target.value })}
                            className="w-full text-xs font-mono text-slate-700 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>

                    {/* Container Shape */}
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700">Container Shape</label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'Original' },
                            { id: 'square', label: 'Square' },
                            { id: 'rounded', label: 'Rounded' },
                            { id: 'circle', label: 'Circle' },
                          ] as { id: LogoShape; label: string }[]
                        ).map((sh) => (
                          <button
                            key={sh.id}
                            type="button"
                            onClick={() => updateLogo({ shape: sh.id })}
                            className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                              design.logo.shape === sh.id
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {sh.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Size, Padding, Radius */}
                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-700 font-medium">Logo Size</span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {Math.round(design.logo.sizeRatio * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={36}
                          value={Math.round(design.logo.sizeRatio * 100)}
                          onChange={(e) => updateLogo({ sizeRatio: Number(e.target.value) / 100 })}
                          className="w-full accent-slate-900"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-700 font-medium">Logo Padding</span>
                          <span className="font-mono tabular-nums text-slate-600">{design.logo.padding}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={28}
                          value={design.logo.padding}
                          onChange={(e) => updateLogo({ padding: Number(e.target.value) })}
                          className="w-full accent-slate-900"
                        />
                      </div>

                      {design.logo.shape === 'rounded' && (
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-700 font-medium">Corner Radius</span>
                            <span className="font-mono tabular-nums text-slate-600">{design.logo.borderRadius}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={design.logo.borderRadius}
                            onChange={(e) => updateLogo({ borderRadius: Number(e.target.value) })}
                            className="w-full accent-slate-900"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-700 font-medium">Offset X</span>
                            <span className="font-mono tabular-nums text-slate-600">{design.logo.offsetX}%</span>
                          </div>
                          <input
                            type="range"
                            min={-25}
                            max={25}
                            value={design.logo.offsetX}
                            onChange={(e) => updateLogo({ offsetX: Number(e.target.value) })}
                            className="w-full accent-slate-900"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-700 font-medium">Offset Y</span>
                            <span className="font-mono tabular-nums text-slate-600">{design.logo.offsetY}%</span>
                          </div>
                          <input
                            type="range"
                            min={-25}
                            max={25}
                            value={design.logo.offsetY}
                            onChange={(e) => updateLogo({ offsetY: Number(e.target.value) })}
                            className="w-full accent-slate-900"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-700 font-medium">Border</span>
                            <span className="font-mono tabular-nums text-slate-600">{design.logo.borderWidth}px</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={12}
                            value={design.logo.borderWidth}
                            onChange={(e) => updateLogo({ borderWidth: Number(e.target.value) })}
                            className="w-full accent-slate-900"
                          />
                        </div>
                        <div>
                          <span className="block text-xs font-medium text-slate-700 mb-1">Border Color</span>
                          <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2 py-1">
                            <input
                              type="color"
                              value={design.logo.borderColor}
                              onChange={(e) => updateLogo({ borderColor: e.target.value })}
                              className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                            />
                            <span className="text-[11px] font-mono text-slate-600">{design.logo.borderColor}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* CENTER PANEL: Live QR Canvas Preview */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center justify-between space-y-5">
          <div className="w-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate">{name || 'Untitled QR Code'}</h3>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span>{mode === 'dynamic' ? 'Dynamic' : 'Static'}</span>
                <span aria-hidden="true">·</span>
                <span>ECC {design.errorCorrection}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{design.bgTransparent ? 'Alpha Transparent' : design.bgColor}</span>
              </div>
            </div>
            {editingRecord && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Active
              </label>
            )}
          </div>

          <div className="w-full py-6 px-4 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-center">
            <QRCanvasPreview
              payload={livePayload}
              design={design}
              displaySize={300}
              renderResolution={720}
              showCheckerboard={true}
              className="rounded-lg shadow-xs"
            />
          </div>

          {mode === 'dynamic' && (
            <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div className="min-w-0">
                <span className="text-slate-500 mr-1.5">Tracking URL:</span>
                <span className="font-mono text-slate-800 truncate">{trackingUrl}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyTracking}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}

          {scannabilityWarnings.length > 0 && (
            <div className="w-full px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              {scannabilityWarnings.map((w) => (
                <div key={w} className="flex items-start gap-2 text-xs text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {saveMessage && (
            <div className="w-full px-3.5 py-2 bg-slate-900 text-white text-xs rounded-lg text-center">
              {saveMessage}
            </div>
          )}

          <div className="w-full flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : editingRecord ? 'Update QR Code' : isSignedIn ? 'Save QR Code' : 'Sign in to Save'}
            </button>
            <button
              type="button"
              onClick={() => setShowTemplateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4" />
              Save Style
            </button>
          </div>
        </div>

        {/* RIGHT PANEL: Quick Templates, Dimensions & Export */}
        <div className="xl:col-span-3 space-y-4">
          {/* Quick Templates */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">Quick Style Presets</h3>
              <Sparkles className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {allQuickPresets.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyPreset(tpl)}
                  title={tpl.name}
                  className="group p-1.5 border border-slate-200 rounded-lg hover:border-slate-900 transition-colors text-center space-y-1 bg-white"
                >
                  <div
                    className="w-full aspect-square rounded flex items-center justify-center border border-slate-100"
                    style={{ backgroundColor: tpl.design.bgTransparent ? '#ffffff' : tpl.design.bgColor }}
                  >
                    <div
                      className="w-5 h-5 rounded-sm"
                      style={{
                        background: tpl.design.fgGradientEnabled
                          ? `linear-gradient(135deg, ${tpl.design.fgColor}, ${tpl.design.fgGradientColor2})`
                          : tpl.design.fgColor,
                      }}
                    />
                  </div>
                  <span className="block text-[10px] font-medium text-slate-700 truncate">{tpl.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Export & Resolution */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <h3 className="text-xs font-semibold text-slate-900">Dimensions & Export</h3>

            <div className="space-y-1.5">
              <span className="block text-[11px] text-slate-500">Export Resolution</span>
              <div className="grid grid-cols-2 gap-1.5">
                {([512, 1024, 2048, 'custom'] as const).map((sz) => (
                  <button
                    key={String(sz)}
                    type="button"
                    onClick={() => setExportPreset(sz)}
                    className={`py-1.5 px-2 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                      exportPreset === sz
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {sz === 'custom' ? 'Custom' : `${sz}×${sz}`}
                  </button>
                ))}
              </div>
              {exportPreset === 'custom' && (
                <input
                  type="number"
                  min={256}
                  max={4096}
                  step={64}
                  value={customExportSize}
                  onChange={(e) => setCustomExportSize(Number(e.target.value))}
                  className="w-full mt-1.5 px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] text-slate-500">Export Background</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'current', label: 'Match Canvas' },
                    { id: 'transparent', label: 'Transparent' },
                    { id: 'white', label: 'Pure White' },
                    { id: 'custom', label: 'Custom Color' },
                  ] as const
                ).map((bgOpt) => (
                  <button
                    key={bgOpt.id}
                    type="button"
                    onClick={() => setExportBgMode(bgOpt.id)}
                    className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                      exportBgMode === bgOpt.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {bgOpt.label}
                  </button>
                ))}
              </div>
              {exportBgMode === 'custom' && (
                <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                  <input
                    type="color"
                    value={exportCustomBg}
                    onChange={(e) => setExportCustomBg(e.target.value)}
                    className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                  <span className="text-xs font-mono text-slate-700">{exportCustomBg}</span>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExport('transparent-png')}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting === 'transparent-png' ? 'Exporting...' : 'Download Transparent PNG'}
              </button>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport('png')}
                  className="py-2 px-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  PNG
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport('svg')}
                  className="py-2 px-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  SVG
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport('pdf')}
                  className="py-2 px-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Save Custom Template Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAsTemplate}
            className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-lg"
          >
            <h3 className="text-base font-semibold text-slate-900">Save Design as Template</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Template Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="e.g. Branded Gold Circle"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <input
                type="text"
                maxLength={300}
                value={templateDesc}
                onChange={(e) => setTemplateDesc(e.target.value)}
                placeholder="Short note on colors or usage"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Save Template
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
