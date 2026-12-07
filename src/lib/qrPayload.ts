import type { QRContentFields, QRContentType } from '../types/qr';

const SOCIAL_BASE_URLS: Record<string, string> = {
  Instagram: 'https://instagram.com/',
  'X / Twitter': 'https://x.com/',
  LinkedIn: 'https://linkedin.com/in/',
  TikTok: 'https://tiktok.com/@',
  YouTube: 'https://youtube.com/@',
  Facebook: 'https://facebook.com/',
  GitHub: 'https://github.com/',
};

export function sanitizeDestinationUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^\s*(javascript|vbscript|data):/i.test(trimmed)) {
    return 'https://example.com';
  }
  return trimmed;
}

export function normalizeWebUrl(raw: string): string {
  const trimmed = sanitizeDestinationUrl(raw);
  if (!trimmed) return 'https://example.com';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function buildQRDestination(
  contentType: QRContentType,
  fields: QRContentFields
): { destination: string; isValid: boolean; error?: string; summary: string } {
  switch (contentType) {
    case 'url': {
      const raw = (fields.url || '').trim();
      if (!raw) {
        return {
          destination: 'https://formaqr.studio',
          isValid: false,
          error: 'Enter a destination website URL.',
          summary: 'https://formaqr.studio',
        };
      }
      const normalized = normalizeWebUrl(raw);
      return { destination: normalized, isValid: true, summary: normalized };
    }

    case 'pdf': {
      const raw = (fields.url || '').trim();
      if (!raw) {
        return {
          destination: 'https://example.com/document.pdf',
          isValid: false,
          error: 'Enter the public URL to your PDF or downloadable file.',
          summary: fields.fileTitle || 'PDF Document',
        };
      }
      const normalized = normalizeWebUrl(raw);
      return {
        destination: normalized,
        isValid: true,
        summary: fields.fileTitle?.trim() ? `${fields.fileTitle.trim()} (${normalized})` : normalized,
      };
    }

    case 'text': {
      const txt = (fields.text || '').trim();
      if (!txt) {
        return {
          destination: 'Hello from FormaQR Studio',
          isValid: false,
          error: 'Enter the text content to encode.',
          summary: 'Plain text',
        };
      }
      const safe = sanitizeDestinationUrl(txt);
      return { destination: safe, isValid: true, summary: safe.slice(0, 80) };
    }

    case 'email': {
      const email = (fields.email || '').trim();
      if (!email) {
        return {
          destination: 'mailto:hello@example.com',
          isValid: false,
          error: 'Enter a recipient email address.',
          summary: 'Email link',
        };
      }
      const params = new URLSearchParams();
      if (fields.subject?.trim()) params.set('subject', fields.subject.trim());
      if (fields.body?.trim()) params.set('body', fields.body.trim());
      const qs = params.toString();
      const dest = `mailto:${email}${qs ? `?${qs}` : ''}`;
      return { destination: dest, isValid: true, summary: `Email: ${email}` };
    }

    case 'phone': {
      const phone = (fields.phone || '').replace(/[^\d+\-() ]/g, '').trim();
      if (!phone) {
        return {
          destination: 'tel:+10000000000',
          isValid: false,
          error: 'Enter a valid phone number.',
          summary: 'Phone call',
        };
      }
      return { destination: `tel:${phone}`, isValid: true, summary: `Call ${phone}` };
    }

    case 'sms': {
      const phone = (fields.phone || '').replace(/[^\d+\-() ]/g, '').trim();
      if (!phone) {
        return {
          destination: 'sms:+10000000000',
          isValid: false,
          error: 'Enter a phone number for SMS.',
          summary: 'SMS message',
        };
      }
      const msg = (fields.message || '').trim();
      const dest = msg ? `sms:${phone}?body=${encodeURIComponent(msg)}` : `sms:${phone}`;
      return { destination: dest, isValid: true, summary: `SMS to ${phone}` };
    }

    case 'whatsapp': {
      const digits = (fields.phone || '').replace(/[^\d]/g, '');
      if (!digits) {
        return {
          destination: 'https://wa.me/15550000000',
          isValid: false,
          error: 'Enter a WhatsApp phone number including country code.',
          summary: 'WhatsApp chat',
        };
      }
      const msg = (fields.message || '').trim();
      const dest = `https://wa.me/${digits}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`;
      return { destination: dest, isValid: true, summary: `WhatsApp +${digits}` };
    }

    case 'wifi': {
      const ssid = (fields.ssid || '').trim();
      if (!ssid) {
        return {
          destination: 'WIFI:T:WPA;S:GuestNetwork;P:password;;',
          isValid: false,
          error: 'Enter your Wi-Fi network name (SSID).',
          summary: 'Wi-Fi network',
        };
      }
      const enc = fields.encryption || 'WPA';
      const pwd = enc === 'nopass' ? '' : (fields.password || '');
      const hidden = fields.hidden ? 'true' : 'false';
      const escapeWifi = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');
      const dest = `WIFI:T:${enc};S:${escapeWifi(ssid)};P:${escapeWifi(pwd)};H:${hidden};;`;
      return { destination: dest, isValid: true, summary: `Wi-Fi: ${ssid} (${enc})` };
    }

    case 'vcard': {
      const first = (fields.firstName || '').trim();
      const last = (fields.lastName || '').trim();
      if (!first && !last && !fields.organization?.trim()) {
        return {
          destination: 'BEGIN:VCARD\nVERSION:3.0\nFN:Contact Name\nEND:VCARD',
          isValid: false,
          error: 'Enter at least a name or organization for the contact.',
          summary: 'vCard contact',
        };
      }
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${last};${first};;;`,
        `FN:${[first, last].filter(Boolean).join(' ') || fields.organization?.trim() || 'Contact'}`,
      ];
      if (fields.organization?.trim()) lines.push(`ORG:${fields.organization.trim()}`);
      if (fields.jobTitle?.trim()) lines.push(`TITLE:${fields.jobTitle.trim()}`);
      if (fields.phone?.trim()) lines.push(`TEL;TYPE=CELL:${fields.phone.trim()}`);
      if (fields.email?.trim()) lines.push(`EMAIL:${fields.email.trim()}`);
      if (fields.website?.trim()) lines.push(`URL:${normalizeWebUrl(fields.website)}`);
      if (fields.address?.trim()) lines.push(`ADR:;;${fields.address.trim()};;;;`);
      lines.push('END:VCARD');
      return {
        destination: lines.join('\n'),
        isValid: true,
        summary: [first, last].filter(Boolean).join(' ') || fields.organization?.trim() || 'Contact',
      };
    }

    case 'location': {
      const lat = (fields.latitude || '').trim();
      const lng = (fields.longitude || '').trim();
      const query = (fields.locationQuery || '').trim();
      if (lat && lng) {
        const dest = `https://maps.google.com/?q=${encodeURIComponent(`${lat},${lng}`)}`;
        return { destination: dest, isValid: true, summary: `${lat}, ${lng}` };
      }
      if (query) {
        const dest = `https://maps.google.com/?q=${encodeURIComponent(query)}`;
        return { destination: dest, isValid: true, summary: query };
      }
      return {
        destination: 'https://maps.google.com/?q=37.7749,-122.4194',
        isValid: false,
        error: 'Enter coordinates or a place/address.',
        summary: 'Map location',
      };
    }

    case 'social': {
      const platform = fields.platform || 'Instagram';
      const raw = (fields.handleOrUrl || '').trim();
      if (!raw) {
        return {
          destination: `${SOCIAL_BASE_URLS[platform] || 'https://instagram.com/'}yourhandle`,
          isValid: false,
          error: 'Enter your social handle or full profile URL.',
          summary: `${platform} profile`,
        };
      }
      if (/^https?:\/\//i.test(raw)) {
        const safe = sanitizeDestinationUrl(raw);
        return { destination: safe, isValid: true, summary: `${platform}: ${safe}` };
      }
      const cleanHandle = raw.replace(/^@+/, '');
      const base = SOCIAL_BASE_URLS[platform] || 'https://instagram.com/';
      const dest = `${base}${cleanHandle}`;
      return { destination: dest, isValid: true, summary: `${platform}: @${cleanHandle}` };
    }
  }
}

export function serializeContentData(fields: QRContentFields): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === 'boolean') {
      out[key] = value;
    } else if (typeof value === 'string' && value.length > 0) {
      out[key] = value.slice(0, 500);
    }
  }
  return out;
}
