import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  toDateSafe,
} from './firebase';
import type {
  QRCodeRecord,
  QRDesignConfig,
  QRMode,
  QRContentType,
  QRTemplatePreset,
  ScanEventRecord,
  UserPreferences,
} from '../types/qr';

export function generateId(prefix = 'id'): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let rand = '';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    rand += chars[bytes[i] % chars.length];
  }
  return `${prefix}_${rand}`;
}

export function generateShortCode(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function buildTrackingUrl(shortCode: string): string {
  return `${window.location.origin}/r/${shortCode}`;
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
}): Promise<UserPreferences> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        displayName: String(d.displayName || user.displayName || ''),
        email: String(d.email || user.email || ''),
        defaultErrorCorrection: (d.defaultErrorCorrection as UserPreferences['defaultErrorCorrection']) || 'M',
        defaultSize: Number(d.defaultSize || 1024),
        defaultQuietZone: Number(d.defaultQuietZone ?? 4),
      };
    }
    const defaults: UserPreferences = {
      uid: user.uid,
      displayName: (user.displayName || 'Studio Member').slice(0, 120),
      email: (user.email || '').slice(0, 254),
      defaultErrorCorrection: 'M',
      defaultSize: 1024,
      defaultQuietZone: 4,
    };
    await setDoc(ref, {
      ...defaults,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: Pick<UserPreferences, 'displayName' | 'email' | 'defaultErrorCorrection' | 'defaultSize' | 'defaultQuietZone'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: prefs.displayName.slice(0, 120),
      email: prefs.email.slice(0, 254),
      defaultErrorCorrection: prefs.defaultErrorCorrection,
      defaultSize: Math.min(4096, Math.max(128, Math.round(prefs.defaultSize))),
      defaultQuietZone: Math.min(12, Math.max(0, Math.round(prefs.defaultQuietZone))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listUserQRCodes(uid: string): Promise<QRCodeRecord[]> {
  const path = 'qrCodes';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId),
          shortCode: String(data.shortCode),
          name: String(data.name || 'Untitled QR'),
          description: String(data.description || ''),
          contentType: data.contentType as QRContentType,
          mode: (data.mode as QRMode) || 'dynamic',
          destinationUrl: String(data.destinationUrl || ''),
          encodedPayload: String(data.encodedPayload || ''),
          contentData: (data.contentData as Record<string, string | boolean>) || {},
          design: data.design as QRDesignConfig,
          isActive: Boolean(data.isActive),
          createdAt: toDateSafe(data.createdAt),
          updatedAt: toDateSafe(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveNewQRCode(params: {
  ownerId: string;
  name: string;
  description: string;
  contentType: QRContentType;
  mode: QRMode;
  destinationUrl: string;
  contentData: Record<string, string | boolean>;
  design: QRDesignConfig;
  shortCode?: string;
}): Promise<QRCodeRecord> {
  const qrId = generateId('qr');
  const shortCode = params.shortCode || generateShortCode();
  const encodedPayload =
    params.mode === 'dynamic' ? buildTrackingUrl(shortCode) : params.destinationUrl;

  const batch = writeBatch(db);
  const qrRef = doc(db, 'qrCodes', qrId);

  const sanitizedLogoUrl =
    params.design.logo.dataUrl.length <= 275000 ? params.design.logo.dataUrl : '';

  const cleanDesign: QRDesignConfig = {
    ...params.design,
    quietZone: Math.min(12, Math.max(0, Math.round(params.design.quietZone))),
    size: Math.min(4096, Math.max(128, Math.round(params.design.size))),
    logo: {
      ...params.design.logo,
      dataUrl: sanitizedLogoUrl,
      sizeRatio: Math.min(0.4, Math.max(0.08, Number(params.design.logo.sizeRatio))),
      padding: Math.min(40, Math.max(0, Math.round(params.design.logo.padding))),
      borderRadius: Math.min(100, Math.max(0, Math.round(params.design.logo.borderRadius))),
      borderWidth: Math.min(16, Math.max(0, Math.round(params.design.logo.borderWidth))),
      offsetX: Math.min(30, Math.max(-30, Math.round(params.design.logo.offsetX))),
      offsetY: Math.min(30, Math.max(-30, Math.round(params.design.logo.offsetY))),
    },
  };

  const payload = {
    id: qrId,
    ownerId: params.ownerId,
    shortCode,
    name: params.name.trim().slice(0, 120) || 'Untitled QR',
    description: params.description.trim().slice(0, 500),
    contentType: params.contentType,
    mode: params.mode,
    destinationUrl: params.destinationUrl.slice(0, 2048),
    encodedPayload: encodedPayload.slice(0, 4096),
    contentData: params.contentData,
    design: cleanDesign,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(qrRef, payload);

  if (params.mode === 'dynamic') {
    const linkRef = doc(db, 'publicLinks', shortCode);
    batch.set(linkRef, {
      shortCode,
      qrId,
      ownerId: params.ownerId,
      destinationUrl: params.destinationUrl.slice(0, 2048),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `qrCodes/${qrId}`);
  }
}

export async function updateExistingQRCode(params: {
  existing: QRCodeRecord;
  name: string;
  description: string;
  contentType: QRContentType;
  mode: QRMode;
  destinationUrl: string;
  contentData: Record<string, string | boolean>;
  design: QRDesignConfig;
  isActive: boolean;
}): Promise<QRCodeRecord> {
  const { existing } = params;
  const encodedPayload =
    params.mode === 'dynamic'
      ? buildTrackingUrl(existing.shortCode)
      : params.destinationUrl;

  const batch = writeBatch(db);
  const qrRef = doc(db, 'qrCodes', existing.id);

  const sanitizedLogoUrl =
    params.design.logo.dataUrl.length <= 275000 ? params.design.logo.dataUrl : '';

  const cleanDesign: QRDesignConfig = {
    ...params.design,
    quietZone: Math.min(12, Math.max(0, Math.round(params.design.quietZone))),
    size: Math.min(4096, Math.max(128, Math.round(params.design.size))),
    logo: {
      ...params.design.logo,
      dataUrl: sanitizedLogoUrl,
    },
  };

  batch.update(qrRef, {
    name: params.name.trim().slice(0, 120) || 'Untitled QR',
    description: params.description.trim().slice(0, 500),
    contentType: params.contentType,
    mode: params.mode,
    destinationUrl: params.destinationUrl.slice(0, 2048),
    encodedPayload: encodedPayload.slice(0, 4096),
    contentData: params.contentData,
    design: cleanDesign,
    isActive: params.isActive,
    updatedAt: serverTimestamp(),
  });

  const linkRef = doc(db, 'publicLinks', existing.shortCode);
  if (params.mode === 'dynamic') {
    if (existing.mode === 'dynamic') {
      batch.update(linkRef, {
        destinationUrl: params.destinationUrl.slice(0, 2048),
        isActive: params.isActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(linkRef, {
        shortCode: existing.shortCode,
        qrId: existing.id,
        ownerId: existing.ownerId,
        destinationUrl: params.destinationUrl.slice(0, 2048),
        isActive: params.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } else if (existing.mode === 'dynamic') {
    batch.delete(linkRef);
  }

  try {
    await batch.commit();
    return {
      ...existing,
      name: params.name.trim().slice(0, 120) || 'Untitled QR',
      description: params.description.trim().slice(0, 500),
      contentType: params.contentType,
      mode: params.mode,
      destinationUrl: params.destinationUrl.slice(0, 2048),
      encodedPayload: encodedPayload.slice(0, 4096),
      contentData: params.contentData,
      design: cleanDesign,
      isActive: params.isActive,
      updatedAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `qrCodes/${existing.id}`);
  }
}

export async function toggleQRCodeActive(qr: QRCodeRecord, isActive: boolean): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'qrCodes', qr.id), {
    isActive,
    updatedAt: serverTimestamp(),
  });
  if (qr.mode === 'dynamic') {
    batch.update(doc(db, 'publicLinks', qr.shortCode), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `qrCodes/${qr.id}`);
  }
}

export async function deleteQRCodeRecord(qr: QRCodeRecord): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'qrCodes', qr.id));
  if (qr.mode === 'dynamic') {
    batch.delete(doc(db, 'publicLinks', qr.shortCode));
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `qrCodes/${qr.id}`);
  }
}

export async function listUserScanEvents(uid: string): Promise<ScanEventRecord[]> {
  const path = 'scanEvents';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          qrId: String(data.qrId),
          shortCode: String(data.shortCode),
          ownerId: String(data.ownerId),
          visitorToken: String(data.visitorToken || ''),
          deviceType: (data.deviceType as ScanEventRecord['deviceType']) || 'unknown',
          os: String(data.os || 'Other'),
          browser: String(data.browser || 'Other'),
          region: String(data.region || 'Unspecified'),
          scannedAt: toDateSafe(data.scannedAt),
        };
      })
      .sort((a, b) => (b.scannedAt?.getTime() || 0) - (a.scannedAt?.getTime() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listUserTemplates(uid: string): Promise<QRTemplatePreset[]> {
  const path = 'qrTemplates';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId),
          name: String(data.name || 'Custom Style'),
          category: (data.category as QRTemplatePreset['category']) || 'Custom',
          description: String(data.description || ''),
          design: data.design as QRDesignConfig,
          isSystem: false,
          createdAt: toDateSafe(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUserTemplate(params: {
  ownerId: string;
  name: string;
  description: string;
  design: QRDesignConfig;
}): Promise<QRTemplatePreset> {
  const templateId = generateId('tpl');
  const sanitizedLogoUrl =
    params.design.logo.dataUrl.length <= 275000 ? params.design.logo.dataUrl : '';
  const cleanDesign: QRDesignConfig = {
    ...params.design,
    logo: { ...params.design.logo, dataUrl: sanitizedLogoUrl },
  };
  const docData = {
    id: templateId,
    ownerId: params.ownerId,
    name: params.name.trim().slice(0, 80) || 'Custom Template',
    category: 'Custom' as const,
    description: params.description.trim().slice(0, 300),
    design: cleanDesign,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'qrTemplates', templateId), docData);
    return {
      ...docData,
      isSystem: false,
      createdAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `qrTemplates/${templateId}`);
  }
}

export async function deleteUserTemplate(templateId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'qrTemplates', templateId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `qrTemplates/${templateId}`);
  }
}

/**
 * Public dynamic QR resolution + privacy-safe scan recording for /r/:shortCode
 */
export async function resolveAndTrackDynamicScan(shortCode: string): Promise<{
  status: 'ok' | 'inactive' | 'not-found' | 'error';
  destinationUrl?: string;
  qrId?: string;
}> {
  if (!/^[a-zA-Z0-9_\-]{4,32}$/.test(shortCode)) {
    return { status: 'not-found' };
  }

  let linkData: {
    qrId: string;
    ownerId: string;
    destinationUrl: string;
    isActive: boolean;
  } | null = null;

  try {
    const snap = await getDoc(doc(db, 'publicLinks', shortCode));
    if (!snap.exists()) {
      return { status: 'not-found' };
    }
    const d = snap.data();
    linkData = {
      qrId: String(d.qrId),
      ownerId: String(d.ownerId),
      destinationUrl: String(d.destinationUrl),
      isActive: Boolean(d.isActive),
    };
  } catch {
    return { status: 'error' };
  }

  if (!linkData.isActive) {
    return { status: 'inactive' };
  }

  // Generate or retrieve privacy-safe random visitor token (never tied to PII)
  let visitorToken = '';
  try {
    const existingToken = window.localStorage.getItem('formaqr_vid');
    if (existingToken && existingToken.length >= 8 && existingToken.length <= 64) {
      visitorToken = existingToken;
    } else {
      visitorToken = generateId('v');
      window.localStorage.setItem('formaqr_vid', visitorToken);
    }
  } catch {
    visitorToken = generateId('v');
  }

  let meta = {
    deviceType: 'unknown' as 'mobile' | 'tablet' | 'desktop' | 'unknown',
    os: 'Other',
    browser: 'Other',
    region: 'Unspecified',
  };
  try {
    const resp = await fetch('/api/client-meta', { cache: 'no-store' });
    if (resp.ok) {
      const json = await resp.json();
      meta = {
        deviceType: json.deviceType || 'unknown',
        os: String(json.os || 'Other').slice(0, 64),
        browser: String(json.browser || 'Other').slice(0, 64),
        region: String(json.region || 'Unspecified').slice(0, 80),
      };
    }
  } catch {
    // Fallback gracefully
  }

  const scanId = generateId('sc');
  try {
    await setDoc(doc(db, 'scanEvents', scanId), {
      id: scanId,
      qrId: linkData.qrId,
      shortCode,
      ownerId: linkData.ownerId,
      visitorToken,
      deviceType: meta.deviceType,
      os: meta.os,
      browser: meta.browser,
      region: meta.region,
      scannedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not record scan event:', err);
  }

  return {
    status: 'ok',
    destinationUrl: linkData.destinationUrl,
    qrId: linkData.qrId,
  };
}

export function getAuthUid(): string | null {
  return auth.currentUser?.uid || null;
}
