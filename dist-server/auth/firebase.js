import { randomUUID } from 'node:crypto';
import { applicationDefault, cert, deleteApp, initializeApp, } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
export class FirebaseVerificationError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.name = 'FirebaseVerificationError';
        this.code = code;
    }
}
/**
 * Validates decoded Firebase ID token claims against the explicitly configured
 * Firebase project ID (`aud` and `iss`), requiring a non-empty UID and verified email.
 * Exported for deterministic unit testing of claim validation rules.
 */
export function validateDecodedFirebaseToken(decoded, expectedProjectId) {
    const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
    if (decoded.aud !== expectedProjectId || decoded.iss !== expectedIssuer) {
        throw new FirebaseVerificationError('PROJECT_MISMATCH', 'Firebase token audience or issuer does not match the configured project.');
    }
    const uid = typeof decoded.uid === 'string' ? decoded.uid.trim() : '';
    if (!uid || uid.length > 128) {
        throw new FirebaseVerificationError('INVALID_TOKEN', 'Firebase token is missing a valid user identifier.');
    }
    const rawEmail = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!rawEmail || decoded.email_verified !== true) {
        throw new FirebaseVerificationError('EMAIL_NOT_VERIFIED', 'Firebase identity must have a verified email address.');
    }
    const displayName = typeof decoded.name === 'string' && decoded.name.trim().length > 0
        ? decoded.name.trim().slice(0, 160)
        : null;
    const authTimeSeconds = typeof decoded.auth_time === 'number' && Number.isFinite(decoded.auth_time)
        ? decoded.auth_time
        : null;
    return {
        uid,
        email: rawEmail,
        emailVerified: true,
        displayName,
        authTimeSeconds,
    };
}
function mapFirebaseAdminError(err) {
    if (err instanceof FirebaseVerificationError) {
        return err;
    }
    const errorCode = typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        typeof err.code === 'string'
        ? err.code
        : '';
    switch (errorCode) {
        case 'auth/id-token-expired':
            return new FirebaseVerificationError('EXPIRED_TOKEN', 'Firebase ID token has expired.');
        case 'auth/id-token-revoked':
            return new FirebaseVerificationError('REVOKED_TOKEN', 'Firebase ID token has been revoked.');
        case 'auth/user-disabled':
            return new FirebaseVerificationError('USER_DISABLED', 'Firebase identity is disabled.');
        case 'auth/argument-error':
        case 'auth/invalid-id-token':
            return new FirebaseVerificationError('INVALID_TOKEN', 'Firebase ID token is invalid.');
        default:
            return new FirebaseVerificationError('VERIFICATION_FAILED', 'Firebase ID token verification failed.');
    }
}
/**
 * Creates an isolated Firebase Admin verifier instance bound strictly to
 * `env.FIREBASE_PROJECT_ID`.
 *
 * - Prefers Application Default Credentials (ADC) when explicit service-account
 *   variables are omitted.
 * - Fails closed when `FIREBASE_PROJECT_ID` is not configured.
 */
export function createFirebaseIdentityVerifier(env) {
    const projectId = env.FIREBASE_PROJECT_ID;
    if (!projectId) {
        return {
            isConfigured: false,
            projectId: null,
            async verifyIdToken() {
                throw new FirebaseVerificationError('FIREBASE_NOT_CONFIGURED', 'Firebase identity verification is not configured.');
            },
            async getUserByUid() {
                throw new FirebaseVerificationError('FIREBASE_NOT_CONFIGURED', 'Firebase identity verification is not configured.');
            },
            async close() {
                return undefined;
            },
        };
    }
    let firebaseApp = null;
    let firebaseAuth = null;
    const ensureAuth = () => {
        if (firebaseAuth) {
            return firebaseAuth;
        }
        const credential = env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY
            ? cert({
                projectId,
                clientEmail: env.FIREBASE_CLIENT_EMAIL,
                privateKey: env.FIREBASE_PRIVATE_KEY,
            })
            : applicationDefault();
        firebaseApp = initializeApp({
            credential,
            projectId,
        }, `master-admin-auth-${randomUUID()}`);
        firebaseAuth = getAuth(firebaseApp);
        return firebaseAuth;
    };
    return {
        isConfigured: true,
        projectId,
        async verifyIdToken(rawIdToken) {
            const trimmed = rawIdToken.trim();
            if (!trimmed || trimmed.length > 8192 || trimmed.split('.').length !== 3) {
                throw new FirebaseVerificationError('INVALID_TOKEN', 'Malformed Firebase ID token.');
            }
            try {
                const auth = ensureAuth();
                // checkRevoked = true rejects revoked sessions and disabled Firebase users.
                const decoded = await auth.verifyIdToken(trimmed, true);
                return validateDecodedFirebaseToken(decoded, projectId);
            }
            catch (err) {
                throw mapFirebaseAdminError(err);
            }
        },
        async getUserByUid(uid) {
            const trimmed = uid.trim();
            if (!trimmed) {
                return null;
            }
            try {
                const auth = ensureAuth();
                const userRecord = await auth.getUser(trimmed);
                return {
                    uid: userRecord.uid,
                    email: (userRecord.email ?? '').trim().toLowerCase(),
                    emailVerified: userRecord.emailVerified === true,
                    disabled: userRecord.disabled === true,
                    displayName: userRecord.displayName?.trim() || null,
                };
            }
            catch (err) {
                const code = typeof err === 'object' &&
                    err !== null &&
                    'code' in err &&
                    typeof err.code === 'string'
                    ? err.code
                    : '';
                if (code === 'auth/user-not-found') {
                    return null;
                }
                throw mapFirebaseAdminError(err);
            }
        },
        async close() {
            if (firebaseApp) {
                const appToDelete = firebaseApp;
                firebaseApp = null;
                firebaseAuth = null;
                await deleteApp(appToDelete).catch(() => undefined);
            }
        },
    };
}
//# sourceMappingURL=firebase.js.map