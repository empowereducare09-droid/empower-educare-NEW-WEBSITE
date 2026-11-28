/**
 * EMPOWER EDUCARE MASTER ADMIN — IN-MEMORY FIREBASE AUTH SIGN-IN CLIENT (PHASE A1.5)
 *
 * Uses Google's official Identity Toolkit REST endpoint to obtain a short-lived
 * Firebase ID token strictly in memory, immediately exchanges it with the
 * Master Admin backend (`POST /api/v1/auth/firebase`), and never persists tokens
 * to `localStorage`, `sessionStorage`, or `IndexedDB`.
 *
 * Fail-closed: if `VITE_FIREBASE_API_KEY` is not configured, returns an explicit
 * configuration error instead of bypassing authentication.
 */

export class FirebaseClientAuthError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'FirebaseClientAuthError';
    this.code = code;
  }
}

export function getFirebaseWebApiKey(): string {
  const key =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_FIREBASE_API_KEY === 'string'
      ? import.meta.env.VITE_FIREBASE_API_KEY.trim()
      : '';
  return key;
}

export function isFirebaseWebConfigured(): boolean {
  return getFirebaseWebApiKey().length >= 20;
}

export async function signInWithFirebaseEmailPassword(
  email: string,
  password: string
): Promise<{ readonly idToken: string }> {
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    throw new FirebaseClientAuthError(
      'FIREBASE_WEB_NOT_CONFIGURED',
      'Firebase web sign-in is not configured in this environment (missing VITE_FIREBASE_API_KEY).'
    );
  }

  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim(),
      password,
      returnSecureToken: true,
    }),
  });

  if (!res.ok) {
    // Always return a generic authentication failure message to avoid user enumeration.
    let rawCode = 'AUTHENTICATION_FAILED';
    try {
      const errData = (await res.json()) as {
        error?: { message?: string };
      };
      if (errData?.error?.message === 'TOO_MANY_ATTEMPTS_TRY_LATER') {
        rawCode = 'RATE_LIMITED';
      }
    } catch {
      // Ignore malformed error body.
    }

    if (rawCode === 'RATE_LIMITED') {
      throw new FirebaseClientAuthError(
        'RATE_LIMITED',
        'Too many sign-in attempts. Please wait briefly before trying again.'
      );
    }

    throw new FirebaseClientAuthError(
      'AUTHENTICATION_FAILED',
      'Authentication failed. Verify your administrator credentials and try again.'
    );
  }

  const data = (await res.json()) as { idToken?: string };
  if (!data.idToken) {
    throw new FirebaseClientAuthError(
      'AUTHENTICATION_FAILED',
      'Identity verification did not return a valid credential.'
    );
  }

  return { idToken: data.idToken };
}
