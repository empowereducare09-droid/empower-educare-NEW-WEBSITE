import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEV_PREVIEW_AUTH_ME,
  isAdminDevPreviewEnabled,
} from '../devPreview';
import {
  adminApi,
  AdminApiError,
  clearInMemoryCsrfToken,
  subscribeUnauthorized,
} from '../services/adminApi';
import { signInWithFirebaseEmailPassword } from '../services/firebaseAuthClient';
import type {
  AdminSessionState,
  AuthenticatedAdminUser,
  AuthMeResponse,
  MfaConfirmResponse,
} from '../types';

export type AdminAuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'mfa_enrollment_required'
  | 'mfa_required'
  | 'authenticated';

export interface AdminAuthContextValue {
  readonly status: AdminAuthStatus;
  readonly isDevPreview: boolean;
  readonly sessionState: AdminSessionState | null;
  readonly sessionId: string | null;
  readonly mfaVerifiedAt: string | null;
  readonly user: AuthenticatedAdminUser | null;
  readonly sessionExpiredNotice: string | null;
  readonly backendUnavailableError: string | null;
  readonly refreshSession: () => Promise<void>;
  readonly signInWithEmailPassword: (
    email: string,
    password: string
  ) => Promise<AuthMeResponse>;
  readonly completeMfaEnrollment: (code: string) => Promise<MfaConfirmResponse>;
  readonly verifyMfa: (payload: {
    code?: string;
    recoveryCode?: string;
  }) => Promise<void>;
  readonly logout: () => Promise<void>;
  readonly clearNotices: () => void;
  readonly hasPermission: (permission: string) => boolean;
  readonly hasAnyPermission: (permissions: readonly string[]) => boolean;
  readonly hasRole: (roleKey: string) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

function deriveStatus(me: AuthMeResponse): AdminAuthStatus {
  if (me.authenticated && me.sessionState === 'active') {
    return 'authenticated';
  }
  if (me.sessionState === 'mfa_enrollment_required') {
    return 'mfa_enrollment_required';
  }
  if (me.sessionState === 'mfa_required') {
    return 'mfa_required';
  }
  return 'unauthenticated';
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const devPreviewActive = isAdminDevPreviewEnabled();
  const [status, setStatus] = useState<AdminAuthStatus>(
    devPreviewActive ? 'authenticated' : 'loading'
  );
  const [isDevPreview, setIsDevPreview] = useState<boolean>(devPreviewActive);
  const [sessionState, setSessionState] = useState<AdminSessionState | null>(
    devPreviewActive ? DEV_PREVIEW_AUTH_ME.sessionState : null
  );
  const [sessionId, setSessionId] = useState<string | null>(
    devPreviewActive ? DEV_PREVIEW_AUTH_ME.sessionId ?? null : null
  );
  const [mfaVerifiedAt, setMfaVerifiedAt] = useState<string | null>(
    devPreviewActive ? DEV_PREVIEW_AUTH_ME.mfaVerifiedAt ?? null : null
  );
  const [user, setUser] = useState<AuthenticatedAdminUser | null>(
    devPreviewActive ? DEV_PREVIEW_AUTH_ME.user : null
  );
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<
    string | null
  >(null);
  const [backendUnavailableError, setBackendUnavailableError] = useState<
    string | null
  >(null);

  const applyMeResponse = useCallback((me: AuthMeResponse) => {
    setSessionState(me.sessionState);
    setSessionId(me.sessionId ?? null);
    setMfaVerifiedAt(me.mfaVerifiedAt ?? null);
    setUser(me.user);
    setStatus(deriveStatus(me));
    setBackendUnavailableError(null);
  }, []);

  const resetToUnauthenticated = useCallback((notice?: string) => {
    clearInMemoryCsrfToken();
    setSessionState(null);
    setSessionId(null);
    setMfaVerifiedAt(null);
    setUser(null);
    setStatus('unauthenticated');
    if (notice) {
      setSessionExpiredNotice(notice);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    if (isAdminDevPreviewEnabled()) {
      setIsDevPreview(true);
      applyMeResponse(DEV_PREVIEW_AUTH_ME);
      return;
    }
    setIsDevPreview(false);
    try {
      const me = await adminApi.getMe();
      applyMeResponse(me);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        resetToUnauthenticated();
        return;
      }
      if (err instanceof AdminApiError && err.status >= 500) {
        setBackendUnavailableError(err.message);
        resetToUnauthenticated();
        return;
      }
      setBackendUnavailableError(
        'Master Admin backend is unreachable. Verify the API service is running.'
      );
      resetToUnauthenticated();
    }
  }, [applyMeResponse, resetToUnauthenticated]);

  useEffect(() => {
    if (!devPreviewActive) {
      void refreshSession();
    }
  }, [devPreviewActive, refreshSession]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      resetToUnauthenticated(
        'Your administrative session expired or was revoked. Sign in again to continue.'
      );
    });
  }, [resetToUnauthenticated]);

  const signInWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<AuthMeResponse> => {
      setSessionExpiredNotice(null);
      setBackendUnavailableError(null);
      const { idToken } = await signInWithFirebaseEmailPassword(email, password);
      const me = await adminApi.loginWithFirebaseIdToken(idToken);
      applyMeResponse(me);
      return me;
    },
    [applyMeResponse]
  );

  const completeMfaEnrollment = useCallback(
    async (code: string): Promise<MfaConfirmResponse> => {
      const res = await adminApi.confirmMfaEnrollment(code);
      // Re-fetch authoritative session info from `/api/v1/auth/me` after session rotation.
      const me = await adminApi.getMe();
      applyMeResponse(me);
      return res;
    },
    [applyMeResponse]
  );

  const verifyMfa = useCallback(
    async (payload: { code?: string; recoveryCode?: string }) => {
      await adminApi.verifyMfa(payload);
      const me = await adminApi.getMe();
      applyMeResponse(me);
    },
    [applyMeResponse]
  );

  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } catch {
      // Clear client state even if server session was already expired/revoked.
    } finally {
      resetToUnauthenticated();
    }
  }, [resetToUnauthenticated]);

  const clearNotices = useCallback(() => {
    setSessionExpiredNotice(null);
    setBackendUnavailableError(null);
  }, []);

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user || status !== 'authenticated') return false;
      return user.permissions.includes(permission);
    },
    [status, user]
  );

  const hasAnyPermission = useCallback(
    (permissions: readonly string[]): boolean => {
      if (!user || status !== 'authenticated') return false;
      return permissions.some((p) => user.permissions.includes(p));
    },
    [status, user]
  );

  const hasRole = useCallback(
    (roleKey: string): boolean => {
      if (!user || status !== 'authenticated') return false;
      return user.roles.includes(roleKey);
    },
    [status, user]
  );

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      status,
      isDevPreview,
      sessionState,
      sessionId,
      mfaVerifiedAt,
      user,
      sessionExpiredNotice,
      backendUnavailableError,
      refreshSession,
      signInWithEmailPassword,
      completeMfaEnrollment,
      verifyMfa,
      logout,
      clearNotices,
      hasPermission,
      hasAnyPermission,
      hasRole,
    }),
    [
      status,
      isDevPreview,
      sessionState,
      sessionId,
      mfaVerifiedAt,
      user,
      sessionExpiredNotice,
      backendUnavailableError,
      refreshSession,
      signInWithEmailPassword,
      completeMfaEnrollment,
      verifyMfa,
      logout,
      clearNotices,
      hasPermission,
      hasAnyPermission,
      hasRole,
    ]
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider.');
  }
  return ctx;
}
