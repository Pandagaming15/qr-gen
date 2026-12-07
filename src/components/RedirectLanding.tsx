import React, { useEffect, useState } from 'react';
import { ExternalLink, Wifi, UserPlus, Copy, Check, AlertCircle, QrCode } from 'lucide-react';
import { resolveAndTrackDynamicScan } from '../lib/qrService';

interface RedirectLandingProps {
  shortCode: string;
}

function parseWifiUri(uri: string) {
  const match = uri.match(/^WIFI:T:([^;]*);S:([^;]*);P:([^;]*);H:([^;]*);;/i);
  if (!match) return null;
  const unescape = (v: string) => v.replace(/\\([\\;,:"])/g, '$1');
  return {
    encryption: match[1] || 'WPA',
    ssid: unescape(match[2] || ''),
    password: unescape(match[3] || ''),
    hidden: match[4] === 'true',
  };
}

export const RedirectLanding: React.FC<RedirectLandingProps> = ({ shortCode }) => {
  const [state, setState] = useState<'loading' | 'redirecting' | 'action-card' | 'inactive' | 'not-found' | 'error'>('loading');
  const [destination, setDestination] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    resolveAndTrackDynamicScan(shortCode).then((result) => {
      if (!active) return;
      if (result.status === 'ok' && result.destinationUrl) {
        const dest = result.destinationUrl;
        setDestination(dest);

        if (/^https?:\/\//i.test(dest)) {
          setState('redirecting');
          window.location.replace(dest);
        } else if (/^(mailto:|tel:|sms:)/i.test(dest)) {
          setState('action-card');
          window.location.href = dest;
        } else {
          setState('action-card');
        }
      } else {
        setState(result.status === 'ok' ? 'error' : result.status);
      }
    });
    return () => {
      active = false;
    };
  }, [shortCode]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadVCard = () => {
    const blob = new Blob([destination], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contact-${shortCode}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const wifi = destination.startsWith('WIFI:') ? parseWifiUri(destination) : null;
  const isVCard = destination.startsWith('BEGIN:VCARD');

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5 text-center">
        <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto">
          <QrCode className="w-6 h-6" />
        </div>

        {(state === 'loading' || state === 'redirecting') && (
          <>
            <h1 className="text-xl font-semibold text-slate-900">
              {state === 'redirecting' ? 'Redirecting you now' : 'Resolving dynamic link'}
            </h1>
            <p className="text-sm text-slate-500">
              {state === 'redirecting'
                ? 'If your browser does not redirect automatically, use the button below.'
                : 'Verifying destination and recording visit.'}
            </p>
            {state === 'redirecting' && destination && (
              <a
                href={destination}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Continue to destination
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </>
        )}

        {state === 'action-card' && (
          <div className="space-y-4 text-left">
            {wifi ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-slate-900 font-semibold">
                  <Wifi className="w-5 h-5 text-sky-600" />
                  <span>Wi-Fi Network Details</span>
                </div>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-sm">
                  <div className="px-3.5 py-2.5 flex justify-between">
                    <span className="text-slate-500">Network (SSID)</span>
                    <span className="font-mono font-medium text-slate-900">{wifi.ssid}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between">
                    <span className="text-slate-500">Security</span>
                    <span className="font-mono text-slate-900">{wifi.encryption}</span>
                  </div>
                  {wifi.password && (
                    <div className="px-3.5 py-2.5 flex justify-between items-center gap-2">
                      <span className="text-slate-500">Password</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-slate-900">{wifi.password}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(wifi.password)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md"
                          aria-label="Copy Wi-Fi password"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : isVCard ? (
              <div className="space-y-3 text-center">
                <h1 className="text-xl font-semibold text-slate-900">Contact Card Ready</h1>
                <p className="text-sm text-slate-500">Save this contact directly to your device address book.</p>
                <button
                  type="button"
                  onClick={handleDownloadVCard}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  Download Contact (.vcf)
                </button>
              </div>
            ) : /^(mailto:|tel:|sms:)/i.test(destination) ? (
              <div className="space-y-3 text-center">
                <h1 className="text-xl font-semibold text-slate-900">Open Action</h1>
                <p className="text-sm text-slate-500 font-mono break-all">{destination}</p>
                <a
                  href={destination}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  Launch App
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ) : (
              <div className="space-y-3">
                <h1 className="text-lg font-semibold text-slate-900">QR Content</h1>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 whitespace-pre-wrap break-words font-mono">
                  {destination}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(destination)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied to Clipboard' : 'Copy Text'}
                </button>
              </div>
            )}
          </div>
        )}

        {(state === 'inactive' || state === 'not-found' || state === 'error') && (
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-amber-700 font-medium text-sm">
              <AlertCircle className="w-4 h-4" />
              <span>
                {state === 'inactive'
                  ? 'QR Code Paused'
                  : state === 'not-found'
                  ? 'QR Link Not Found'
                  : 'Unable to Load Link'}
              </span>
            </div>
            <p className="text-sm text-slate-500">
              {state === 'inactive'
                ? 'This dynamic QR code has been deactivated by its owner.'
                : 'The requested dynamic QR code link does not exist or has been removed.'}
            </p>
            <a
              href="/"
              className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Go to FormaQR Studio
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
