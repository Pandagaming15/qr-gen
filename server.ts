import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

interface ParsedClientMeta {
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  os: string;
  browser: string;
  region: string;
}

function parseUserAgent(ua: string): Pick<ParsedClientMeta, 'deviceType' | 'os' | 'browser'> {
  const lower = ua.toLowerCase();

  let deviceType: ParsedClientMeta['deviceType'] = 'unknown';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'tablet';
  } else if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini|windows phone/i.test(ua)) {
    deviceType = 'mobile';
  } else if (ua.length > 0 && /windows|macintosh|linux|cros|x11/i.test(ua)) {
    deviceType = 'desktop';
  }

  let os = 'Other';
  if (/iphone|ipad|ipod/i.test(ua)) {
    os = 'iOS';
  } else if (/android/i.test(ua)) {
    os = 'Android';
  } else if (/windows nt/i.test(ua)) {
    os = 'Windows';
  } else if (/mac os x|macintosh/i.test(ua)) {
    os = 'macOS';
  } else if (/cros/i.test(ua)) {
    os = 'ChromeOS';
  } else if (/linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Other';
  if (/edg\//i.test(lower)) {
    browser = 'Edge';
  } else if (/samsungbrowser/i.test(lower)) {
    browser = 'Samsung Internet';
  } else if (/opr\/|opera/i.test(lower)) {
    browser = 'Opera';
  } else if (/firefox|fxios/i.test(lower)) {
    browser = 'Firefox';
  } else if (/chrome|crios/i.test(lower) && !/edg/i.test(lower)) {
    browser = 'Chrome';
  } else if (/safari/i.test(lower) && !/chrome|crios/i.test(lower)) {
    browser = 'Safari';
  }

  return { deviceType, os, browser };
}

function resolveRegionFromHeaders(headers: express.Request['headers']): string {
  const candidates = [
    headers['x-appengine-country'],
    headers['cf-ipcountry'],
    headers['x-vercel-ip-country'],
    headers['x-country-code'],
  ];

  for (const raw of candidates) {
    const val = Array.isArray(raw) ? raw[0] : raw;
    if (val && typeof val === 'string') {
      const code = val.trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(code) && code !== 'ZZ' && code !== 'XX') {
        try {
          const display = new Intl.DisplayNames(['en'], { type: 'region' });
          return display.of(code) || code;
        } catch {
          return code;
        }
      }
    }
  }

  const acceptLang = headers['accept-language'];
  const langVal = Array.isArray(acceptLang) ? acceptLang[0] : acceptLang;
  if (langVal && typeof langVal === 'string') {
    const match = langVal.match(/[a-z]{2}-([A-Z]{2})/);
    if (match && match[1]) {
      try {
        const display = new Intl.DisplayNames(['en'], { type: 'region' });
        return display.of(match[1]) || match[1];
      } catch {
        return match[1];
      }
    }
  }

  return 'Unspecified';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  // Privacy-safe client metadata endpoint (never stores or returns IP addresses)
  app.get('/api/client-meta', (req, res) => {
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const parsed = parseUserAgent(ua);
    const region = resolveRegionFromHeaders(req.headers);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      deviceType: parsed.deviceType,
      os: parsed.os,
      browser: parsed.browser,
      region,
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FormaQR Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
