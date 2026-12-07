export type QRContentType =
  | 'url'
  | 'text'
  | 'email'
  | 'phone'
  | 'sms'
  | 'wifi'
  | 'vcard'
  | 'location'
  | 'social'
  | 'whatsapp'
  | 'pdf';

export type QRMode = 'dynamic' | 'static';

export type QRPatternStyle =
  | 'square'
  | 'rounded'
  | 'dots'
  | 'extra-rounded'
  | 'circular'
  | 'geometric';

export type QREyeStyle = 'square' | 'rounded' | 'circle' | 'leaf' | 'diamond';

export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export type LogoBgMode = 'transparent' | 'white' | 'custom';

export type LogoShape = 'none' | 'square' | 'rounded' | 'circle';

export type GradientType = 'linear' | 'radial';

export type TemplateCategory =
  | 'Classic'
  | 'Modern'
  | 'Luxury'
  | 'Creative'
  | 'Branded'
  | 'Custom';

export interface LogoConfig {
  enabled: boolean;
  dataUrl: string;
  sizeRatio: number; // 0.08 - 0.40
  padding: number; // 0 - 40
  bgMode: LogoBgMode;
  bgColor: string;
  borderRadius: number; // 0 - 100
  shape: LogoShape;
  borderWidth: number; // 0 - 16
  borderColor: string;
  offsetX: number; // -30 to +30 (%)
  offsetY: number; // -30 to +30 (%)
}

export interface QRDesignConfig {
  fgColor: string;
  fgGradientEnabled: boolean;
  fgGradientColor2: string;
  fgGradientType: GradientType;
  fgGradientAngle: number;
  bgColor: string;
  bgTransparent: boolean;
  eyeOuterColor: string;
  eyeInnerColor: string;
  separateEyeColor: boolean;
  pattern: QRPatternStyle;
  eyeStyle: QREyeStyle;
  errorCorrection: ErrorCorrectionLevel;
  quietZone: number; // 0 - 12 modules
  size: number; // 128 - 4096 px
  logo: LogoConfig;
}

export interface QRContentFields {
  // URL / PDF
  url?: string;
  fileTitle?: string;
  // Text
  text?: string;
  // Email
  email?: string;
  subject?: string;
  body?: string;
  // Phone / SMS / WhatsApp
  phone?: string;
  message?: string;
  // Wi-Fi
  ssid?: string;
  password?: string;
  encryption?: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
  // vCard
  firstName?: string;
  lastName?: string;
  organization?: string;
  jobTitle?: string;
  website?: string;
  address?: string;
  // Location
  latitude?: string;
  longitude?: string;
  locationQuery?: string;
  // Social
  platform?: 'Instagram' | 'X / Twitter' | 'LinkedIn' | 'TikTok' | 'YouTube' | 'Facebook' | 'GitHub';
  handleOrUrl?: string;
}

export interface QRCodeRecord {
  id: string;
  ownerId: string;
  shortCode: string;
  name: string;
  description: string;
  contentType: QRContentType;
  mode: QRMode;
  destinationUrl: string;
  encodedPayload: string;
  contentData: Record<string, string | boolean>;
  design: QRDesignConfig;
  isActive: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ScanEventRecord {
  id: string;
  qrId: string;
  shortCode: string;
  ownerId: string;
  visitorToken: string;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  os: string;
  browser: string;
  region: string;
  scannedAt: Date | null;
}

export interface QRTemplatePreset {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  design: QRDesignConfig;
  isSystem?: boolean;
  ownerId?: string;
  createdAt?: Date | null;
}

export interface UserPreferences {
  uid: string;
  displayName: string;
  email: string;
  defaultErrorCorrection: ErrorCorrectionLevel;
  defaultSize: number;
  defaultQuietZone: number;
}

export type AppSection =
  | 'dashboard'
  | 'create'
  | 'my-codes'
  | 'templates'
  | 'analytics'
  | 'settings';
