/**
 * EMPOWER EDUCARE — PROVIDER-INDEPENDENT MEDIA STORAGE ABSTRACTION (PHASE 2)
 *
 * Keeps Course Media Library decoupled from any single cloud storage vendor
 * (Cloudflare R2, AWS S3, Google Cloud Storage, etc.).
 *
 * HONEST CONFIGURATION GUARANTEE:
 * - Never fakes file uploads, fake public CDN URLs, or mock signed URLs when no
 *   object storage provider is configured in environment variables.
 * - Reports explicit `configured: false` status so administrators can still
 *   manage structured PostgreSQL media metadata and prepare storage keys safely.
 */
export function createMediaStorageProvider(envSource = process.env) {
    const rawProvider = (envSource.MEDIA_STORAGE_PROVIDER ?? '').trim().toLowerCase();
    const bucket = (envSource.MEDIA_STORAGE_BUCKET ?? '').trim() || null;
    const validProvider = rawProvider === 's3' || rawProvider === 'r2' || rawProvider === 'gcs'
        ? rawProvider
        : 'unconfigured';
    const configured = validProvider !== 'unconfigured' && bucket !== null;
    const status = Object.freeze({
        configured,
        provider: configured ? validProvider : 'unconfigured',
        bucketName: configured ? bucket : null,
        directUploadAvailable: false,
        signedReadUrlAvailable: false,
        policyNote: configured
            ? `Object storage provider (${validProvider.toUpperCase()}) metadata configured for bucket "${bucket}". Study materials remain restricted to read-only authenticated student delivery; B2B white-label assets remain partner-only.`
            : 'Live binary object storage provider is NOT configured in this environment. PostgreSQL media metadata registration is active, while binary uploads and signed read URLs remain disabled until a production object storage provider (S3 / R2 / GCS) is connected.',
    });
    return Object.freeze({
        getStatus: () => status,
        getProviderKey: () => status.provider,
    });
}
//# sourceMappingURL=storageProvider.js.map