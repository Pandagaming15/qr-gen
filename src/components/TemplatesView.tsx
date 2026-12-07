import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { QRCanvasPreview } from './QRCanvasPreview';
import { SYSTEM_TEMPLATES } from '../lib/templates';
import type { QRDesignConfig, QRTemplatePreset, TemplateCategory } from '../types/qr';

interface TemplatesViewProps {
  customTemplates: QRTemplatePreset[];
  onSelectTemplate: (design: QRDesignConfig) => void;
  onDeleteCustomTemplate: (templateId: string) => Promise<void>;
}

const CATEGORIES: ('All' | TemplateCategory)[] = [
  'All',
  'Classic',
  'Modern',
  'Luxury',
  'Creative',
  'Branded',
  'Custom',
];

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  customTemplates,
  onSelectTemplate,
  onDeleteCustomTemplate,
}) => {
  const [activeCategory, setActiveCategory] = useState<'All' | TemplateCategory>('All');
  const [previewPayload, setPreviewPayload] = useState('https://formaqr.studio');

  const combined = useMemo(() => [...customTemplates, ...SYSTEM_TEMPLATES], [customTemplates]);

  const filtered = useMemo(() => {
    if (activeCategory === 'All') return combined;
    return combined.filter((t) => t.category === activeCategory);
  }, [combined, activeCategory]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeCategory === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'Custom' ? `Saved (${customTemplates.length})` : cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 min-w-[260px]">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">Live Preview URL:</label>
          <input
            type="text"
            value={previewPayload}
            onChange={(e) => setPreviewPayload(e.target.value)}
            placeholder="https://yourdomain.com"
            className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <h3 className="text-base font-semibold text-slate-900">No Saved Templates Yet</h3>
          <p className="text-sm text-slate-500">
            Customize any QR design in the editor and click Save Style to add it to your reusable library.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-center py-5 bg-slate-50 border border-slate-200/70 rounded-xl">
                  <QRCanvasPreview
                    payload={previewPayload || 'https://formaqr.studio'}
                    design={tpl.design}
                    displaySize={170}
                    renderResolution={340}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">{tpl.category}</span>
                    {!tpl.isSystem && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomTemplate(tpl.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title="Delete custom template"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{tpl.name}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{tpl.description}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectTemplate(tpl.design)}
                className="w-full py-2 px-3 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Select & Customize
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
