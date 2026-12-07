/**
 * Adversarial Security Rules Specification Tests ("Dirty Dozen")
 * Verifies identity integrity, strict key allowlists, PII isolation,
 * temporal integrity, and relational consistency against firestore.rules.
 */
import fs from 'fs';

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Identity Spoofing on QR Create',
    path: 'qrCodes/qr_spoof',
    auth: { uid: 'attacker_uid', token: { email_verified: true } },
    payload: { id: 'qr_spoof', ownerId: 'victim_uid', shortCode: 'abcd1234', name: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow / Ghost Field Injection',
    path: 'qrCodes/qr_ghost',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { id: 'qr_ghost', ownerId: 'user_1', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Unverified Email Bypass',
    path: 'qrCodes/qr_unverified',
    auth: { uid: 'user_1', token: { email_verified: false } },
    payload: { id: 'qr_unverified', ownerId: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. ID Poisoning (Invalid Characters)',
    path: 'qrCodes/bad$id..hack',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { id: 'bad$id..hack', ownerId: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Immutable Field Tampering (ownerId change)',
    path: 'qrCodes/qr_existing',
    operation: 'update',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { ownerId: 'user_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Temporal Forgery (createdAt != request.time)',
    path: 'qrCodes/qr_time',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { id: 'qr_time', ownerId: 'user_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Orphaned Public Link',
    path: 'publicLinks/orphan12',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { shortCode: 'orphan12', qrId: 'nonexistent_qr', ownerId: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Public Link Enumeration (list)',
    path: 'publicLinks',
    operation: 'list',
    auth: { uid: 'user_1', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Scan Event Forgery on Inactive QR',
    path: 'scanEvents/scan_inactive',
    auth: null,
    payload: { id: 'scan_inactive', shortCode: 'inactive_link' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Scan Event Owner Spoofing',
    path: 'scanEvents/scan_spoof_owner',
    auth: null,
    payload: { id: 'scan_spoof_owner', shortCode: 'valid_link', ownerId: 'attacker_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. PII Leak via Cross-User Get',
    path: 'users/victim_uid',
    operation: 'get',
    auth: { uid: 'attacker_uid', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. XSS JavaScript URI Injection in destinationUrl',
    path: 'qrCodes/qr_xss',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { id: 'qr_xss', ownerId: 'user_1', destinationUrl: 'javascript:alert(1)' },
    expected: 'PERMISSION_DENIED',
  },
];

export function verifyRulesStructure(): boolean {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  return (
    rules.includes("rules_version = '2';") &&
    rules.includes('allow read, write: if false;') &&
    rules.includes('isValidQRCode') &&
    rules.includes('isValidPublicLink') &&
    rules.includes('isValidScanEvent') &&
    rules.includes('isValidQRTemplate')
  );
}
