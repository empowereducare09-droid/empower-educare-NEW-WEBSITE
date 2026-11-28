import type {
  LmsDrmContentTokenDto,
  LmsDrmProtectedDocumentDto,
  LmsDrmWatermarkDto,
  LmsLicenseTier,
  LmsStudyMaterialResourceType,
} from '../admin/types';

/**
 * EMPOWER EDUCARE — ZERO-FORWARD AES-GCM-256 ENCRYPTED OFFLINE VAULT
 *
 * Stores licensed LMS study materials strictly as AES-GCM-256 encrypted
 * ciphertext inside IndexedDB (`empower_educare_drm_vault`).
 *
 * Security Guarantees:
 * - Zero raw PDF/PPT/document downloads to OS Downloads or file manager.
 * - Per-user, per-device, per-material 256-bit AES-GCM key derived via
 *   Web Crypto PBKDF2-SHA256 with server-provided salt and random 12-byte IV.
 * - Automatic expiry & enrollment-revocation purging on list/read/purge calls.
 * - Graceful in-memory encrypted store fallback when IndexedDB is unavailable
 *   (e.g., restricted private windows or jsdom unit tests).
 */

const VAULT_DB_NAME = 'empower_educare_drm_vault';
const VAULT_DB_VERSION = 1;
const VAULT_STORE_NAME = 'encrypted_materials';
const DEVICE_FINGERPRINT_STORAGE_KEY = 'ee_drm_device_fingerprint_v1';

export interface EncryptedVaultRecord {
  readonly materialId: string;
  readonly materialCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly studentId: string;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly versionLabel: string;
  readonly licenseTier: LmsLicenseTier;
  readonly allowAuthorizedPrint: boolean;
  readonly keyId: string;
  readonly saltBase64: string;
  readonly iterations: number;
  readonly ivBase64: string;
  readonly ciphertextBase64: string;
  readonly syncedAt: string;
  readonly expiresAt: string;
  readonly byteSize: number;
}

export interface OfflineVaultItemSummary {
  readonly materialId: string;
  readonly materialCode: string;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly studentId: string;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly versionLabel: string;
  readonly licenseTier: LmsLicenseTier;
  readonly allowAuthorizedPrint: boolean;
  readonly syncedAt: string;
  readonly expiresAt: string;
  readonly byteSize: number;
  readonly isExpired: boolean;
}

export interface DecryptedOfflineVaultPayload {
  readonly materialId: string;
  readonly courseId: string;
  readonly licensePolicy: LmsDrmContentTokenDto['licensePolicy'];
  readonly watermark: LmsDrmWatermarkDto;
  readonly protectedDocument: LmsDrmProtectedDocumentDto;
  readonly syncedAt: string;
  readonly expiresAt: string;
}

const memoryFallbackStore = new Map<string, EncryptedVaultRecord>();

function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'Web Crypto AES-GCM is unavailable in this browser context.'
    );
  }
  return subtle;
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openVaultDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
        const store = db.createObjectStore(VAULT_STORE_NAME, {
          keyPath: 'materialId',
        });
        store.createIndex('studentId', 'studentId', { unique: false });
        store.createIndex('courseId', 'courseId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Failed to open encrypted offline vault.'));
  });
}

async function idbPutRecord(record: EncryptedVaultRecord): Promise<void> {
  if (!isIndexedDbAvailable()) {
    memoryFallbackStore.set(record.materialId, record);
    return;
  }
  const db = await openVaultDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Failed to write encrypted vault item.'));
    });
  } finally {
    db.close();
  }
}

async function idbGetRecord(
  materialId: string
): Promise<EncryptedVaultRecord | null> {
  if (!isIndexedDbAvailable()) {
    return memoryFallbackStore.get(materialId) ?? null;
  }
  const db = await openVaultDatabase();
  try {
    return await new Promise<EncryptedVaultRecord | null>((resolve, reject) => {
      const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
      const req = tx.objectStore(VAULT_STORE_NAME).get(materialId);
      req.onsuccess = () =>
        resolve((req.result as EncryptedVaultRecord | undefined) ?? null);
      req.onerror = () =>
        reject(req.error ?? new Error('Failed to read encrypted vault item.'));
    });
  } finally {
    db.close();
  }
}

async function idbGetAllRecords(): Promise<readonly EncryptedVaultRecord[]> {
  if (!isIndexedDbAvailable()) {
    return [...memoryFallbackStore.values()];
  }
  const db = await openVaultDatabase();
  try {
    return await new Promise<readonly EncryptedVaultRecord[]>(
      (resolve, reject) => {
        const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
        const req = tx.objectStore(VAULT_STORE_NAME).getAll();
        req.onsuccess = () =>
          resolve((req.result as EncryptedVaultRecord[] | undefined) ?? []);
        req.onerror = () =>
          reject(
            req.error ?? new Error('Failed to list encrypted vault items.')
          );
      }
    );
  } finally {
    db.close();
  }
}

async function idbDeleteRecord(materialId: string): Promise<void> {
  if (!isIndexedDbAvailable()) {
    memoryFallbackStore.delete(materialId);
    return;
  }
  const db = await openVaultDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).delete(materialId);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Failed to delete encrypted vault item.'));
    });
  } finally {
    db.close();
  }
}

async function deriveAesGcmVaultKey(params: {
  readonly studentId: string;
  readonly deviceFingerprint: string;
  readonly keyId: string;
  readonly saltBase64: string;
  readonly iterations: number;
}): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const passphraseBytes = encoder.encode(
    `ee-drm-vault::${params.studentId}::${params.deviceFingerprint}::${params.keyId}`
  );
  const baseKey = await subtle.importKey(
    'raw',
    passphraseBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const saltBytes = fromBase64(params.saltBase64);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: Math.max(10000, params.iterations),
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function getOrCreateClientDeviceFingerprint(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(
        DEVICE_FINGERPRINT_STORAGE_KEY
      );
      if (existing && /^[A-Za-z0-9:._-]{8,128}$/.test(existing)) {
        return existing;
      }
      const bytes = new Uint8Array(12);
      globalThis.crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
        ''
      );
      const created = `ee-dev-${hex}`;
      window.localStorage.setItem(DEVICE_FINGERPRINT_STORAGE_KEY, created);
      return created;
    }
  } catch {
    // Fallback below if storage is restricted
  }
  return 'ee-dev-session-ephemeral-01';
}

export function getClientDeviceLabel(): string {
  if (typeof navigator === 'undefined') {
    return 'Empower Educare Web Reader';
  }
  const ua = navigator.userAgent || '';
  const platform =
    /Windows/i.test(ua)
      ? 'Windows'
      : /Mac OS X|Macintosh/i.test(ua)
        ? 'macOS'
        : /Android/i.test(ua)
          ? 'Android'
          : /iPhone|iPad/i.test(ua)
            ? 'iOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Web Device';
  const browser =
    /Edg\//i.test(ua)
      ? 'Edge'
      : /Chrome\//i.test(ua)
        ? 'Chrome'
        : /Firefox\//i.test(ua)
          ? 'Firefox'
          : /Safari\//i.test(ua)
            ? 'Safari'
            : 'Browser';
  return `${browser} on ${platform}`;
}

function toSummary(
  rec: EncryptedVaultRecord,
  nowMs: number
): OfflineVaultItemSummary {
  const expiresMs = new Date(rec.expiresAt).getTime();
  return {
    materialId: rec.materialId,
    materialCode: rec.materialCode,
    courseId: rec.courseId,
    courseTitle: rec.courseTitle,
    studentId: rec.studentId,
    title: rec.title,
    resourceType: rec.resourceType,
    versionLabel: rec.versionLabel,
    licenseTier: rec.licenseTier,
    allowAuthorizedPrint: rec.allowAuthorizedPrint,
    syncedAt: rec.syncedAt,
    expiresAt: rec.expiresAt,
    byteSize: rec.byteSize,
    isExpired: !Number.isFinite(expiresMs) || expiresMs <= nowMs,
  };
}

export async function saveMaterialToEncryptedVault(params: {
  readonly studentId: string;
  readonly courseId: string;
  readonly deviceFingerprint: string;
  readonly drmPayload: LmsDrmContentTokenDto;
  readonly now?: Date;
}): Promise<OfflineVaultItemSummary> {
  if (!params.drmPayload.licensePolicy.allowOfflineVault) {
    throw new Error(
      'Encrypted offline vault storage is disabled for this study material.'
    );
  }

  const now = params.now ?? new Date();
  const key = await deriveAesGcmVaultKey({
    studentId: params.studentId,
    deviceFingerprint: params.deviceFingerprint,
    keyId: params.drmPayload.vaultWrapping.keyId,
    saltBase64: params.drmPayload.vaultWrapping.saltBase64,
    iterations: params.drmPayload.vaultWrapping.iterations,
  });

  const payloadObject: DecryptedOfflineVaultPayload = {
    materialId: params.drmPayload.protectedDocument.materialId,
    courseId: params.courseId,
    licensePolicy: params.drmPayload.licensePolicy,
    watermark: params.drmPayload.watermark,
    protectedDocument: params.drmPayload.protectedDocument,
    syncedAt: now.toISOString(),
    expiresAt: params.drmPayload.vaultWrapping.vaultExpiresAt,
  };

  const plaintextBytes = new TextEncoder().encode(
    JSON.stringify(payloadObject)
  );
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);

  const subtle = getSubtleCrypto();
  const encryptedBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintextBytes
  );
  const ciphertextBytes = new Uint8Array(encryptedBuffer);

  const record: EncryptedVaultRecord = {
    materialId: params.drmPayload.protectedDocument.materialId,
    materialCode: params.drmPayload.protectedDocument.materialCode,
    courseId: params.courseId,
    courseTitle: params.drmPayload.protectedDocument.courseTitle,
    studentId: params.studentId,
    title: params.drmPayload.protectedDocument.title,
    resourceType: params.drmPayload.protectedDocument.resourceType,
    versionLabel: params.drmPayload.protectedDocument.versionLabel,
    licenseTier: params.drmPayload.licensePolicy.licenseTier,
    allowAuthorizedPrint: params.drmPayload.licensePolicy.allowAuthorizedPrint,
    keyId: params.drmPayload.vaultWrapping.keyId,
    saltBase64: params.drmPayload.vaultWrapping.saltBase64,
    iterations: params.drmPayload.vaultWrapping.iterations,
    ivBase64: toBase64(iv),
    ciphertextBase64: toBase64(ciphertextBytes),
    syncedAt: now.toISOString(),
    expiresAt: params.drmPayload.vaultWrapping.vaultExpiresAt,
    byteSize: ciphertextBytes.byteLength,
  };

  await idbPutRecord(record);
  return toSummary(record, now.getTime());
}

export async function readMaterialFromEncryptedVault(params: {
  readonly materialId: string;
  readonly studentId: string;
  readonly deviceFingerprint: string;
  readonly now?: Date;
}): Promise<DecryptedOfflineVaultPayload | null> {
  const rec = await idbGetRecord(params.materialId);
  if (!rec) return null;
  if (rec.studentId !== params.studentId) {
    return null;
  }

  const nowMs = (params.now ?? new Date()).getTime();
  const expiresMs = new Date(rec.expiresAt).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    await idbDeleteRecord(rec.materialId);
    return null;
  }

  const key = await deriveAesGcmVaultKey({
    studentId: params.studentId,
    deviceFingerprint: params.deviceFingerprint,
    keyId: rec.keyId,
    saltBase64: rec.saltBase64,
    iterations: rec.iterations,
  });

  const iv = fromBase64(rec.ivBase64);
  const ciphertext = fromBase64(rec.ciphertextBase64);
  const subtle = getSubtleCrypto();
  try {
    const decryptedBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    const json = new TextDecoder().decode(decryptedBuffer);
    return JSON.parse(json) as DecryptedOfflineVaultPayload;
  } catch {
    // Key mismatch (e.g., copied to another device or tampered record)
    return null;
  }
}

export async function purgeExpiredVaultEntries(params: {
  readonly studentId?: string;
  readonly activeCourseIds?: ReadonlySet<string>;
  readonly now?: Date;
} = {}): Promise<number> {
  const nowMs = (params.now ?? new Date()).getTime();
  const all = await idbGetAllRecords();
  let purged = 0;

  for (const rec of all) {
    if (params.studentId && rec.studentId !== params.studentId) {
      continue;
    }
    const expiresMs = new Date(rec.expiresAt).getTime();
    const expired = !Number.isFinite(expiresMs) || expiresMs <= nowMs;
    const revokedCourse =
      params.activeCourseIds !== undefined &&
      !params.activeCourseIds.has(rec.courseId);

    if (expired || revokedCourse) {
      await idbDeleteRecord(rec.materialId);
      purged += 1;
    }
  }
  return purged;
}

export async function listEncryptedVaultEntries(params: {
  readonly studentId: string;
  readonly activeCourseIds?: ReadonlySet<string>;
  readonly now?: Date;
}): Promise<readonly OfflineVaultItemSummary[]> {
  await purgeExpiredVaultEntries({
    studentId: params.studentId,
    activeCourseIds: params.activeCourseIds,
    now: params.now,
  });
  const nowMs = (params.now ?? new Date()).getTime();
  const all = await idbGetAllRecords();
  return all
    .filter((rec) => rec.studentId === params.studentId)
    .sort((a, b) => b.syncedAt.localeCompare(a.syncedAt))
    .map((rec) => toSummary(rec, nowMs));
}

export async function removeEncryptedVaultEntry(
  materialId: string
): Promise<void> {
  await idbDeleteRecord(materialId);
}

export async function clearAllVaultEntries(): Promise<void> {
  const all = await idbGetAllRecords();
  for (const rec of all) {
    await idbDeleteRecord(rec.materialId);
  }
}

export async function inspectRawEncryptedRecordForDiagnostics(
  materialId: string
): Promise<EncryptedVaultRecord | null> {
  return idbGetRecord(materialId);
}
