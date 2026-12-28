import { ERROR_CODES, type OrgType } from '@supply-chain/contracts';
import { ApiClientError } from '@supply-chain/contracts/client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, type AuthUser } from '@/lib/api';
import { getErrorCode, getErrorMessage } from '@/lib/errors';

export type SessionStatus = 'loading' | 'anonymous' | 'authenticated' | 'pending' | 'suspended';

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  organizationName: string;
  organizationType: OrgType;
  organizationEmail?: string;
  phone?: string;
  address?: string;
  country?: string;
}

interface AuthContextValue {
  status: SessionStatus;
  user: AuthUser | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  refreshProfile: () => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<SessionStatus>;
  register: (payload: RegisterPayload) => Promise<SessionStatus>;
  logout: () => Promise<void>;
  localSignOut: (notice?: string) => void;
  handleApiError: (err: unknown) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveStatus(user: AuthUser): SessionStatus {
  if (user.organization?.status === 'SUSPENDED') {
    return 'suspended';
  }
  if (user.organization?.status === 'PENDING') {
    return 'pending';
  }
  return 'authenticated';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const localSignOut = useCallback((notice?: string) => {
    setUser(null);
    setStatus('anonymous');
    if (notice) {
      setSessionNotice(notice);
    }
  }, []);

  const applyAuthenticatedUser = useCallback((nextUser: AuthUser): SessionStatus => {
    const nextStatus = deriveStatus(nextUser);
    setUser(nextStatus === 'suspended' ? null : nextUser);
    setStatus(nextStatus);
    setSessionNotice(null);
    return nextStatus;
  }, []);

  const refreshProfile = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const me = (await api.auth.me()) as AuthUser;
      applyAuthenticatedUser(me);
      return me;
    } catch (err: unknown) {
      const code = getErrorCode(err);
      if (code === ERROR_CODES.ORG_SUSPENDED) {
        setUser(null);
        setStatus('suspended');
        return null;
      }
      if (err instanceof ApiClientError && err.status === 401) {
        setUser(null);
        setStatus('anonymous');
        return null;
      }
      setUser(null);
      setStatus('anonymous');
      return null;
    }
  }, [applyAuthenticatedUser]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(
    async (email: string, password: string): Promise<SessionStatus> => {
      try {
        const loggedIn = (await api.auth.login({ email, password })) as AuthUser;
        return applyAuthenticatedUser(loggedIn);
      } catch (err: unknown) {
        if (getErrorCode(err) === ERROR_CODES.ORG_SUSPENDED) {
          setUser(null);
          setStatus('suspended');
          return 'suspended';
        }
        throw err;
      }
    },
    [applyAuthenticatedUser],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<SessionStatus> => {
      const created = (await api.auth.register(payload)) as AuthUser;
      return applyAuthenticatedUser(created);
    },
    [applyAuthenticatedUser],
  );

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // Even if logout fails (e.g. ORG_SUSPENDED or already expired), clear local session state.
    } finally {
      setUser(null);
      setStatus('anonymous');
      setSessionNotice(null);
    }
  }, []);

  // Global error handler for authenticated routes. Returns true if it took over navigation/state.
  const handleApiError = useCallback(
    (err: unknown): boolean => {
      const code = getErrorCode(err);
      if (code === ERROR_CODES.ORG_SUSPENDED) {
        setUser(null);
        setStatus('suspended');
        return true;
      }
      if (code === ERROR_CODES.ORG_PENDING) {
        setStatus('pending');
        return true;
      }
      if (err instanceof ApiClientError && err.status === 401) {
        localSignOut(
          code === ERROR_CODES.AUTH_REFRESH_REUSED
            ? getErrorMessage(err)
            : 'Session expired. Please sign in again.',
        );
        return true;
      }
      return false;
    },
    [localSignOut],
  );

  const value = useMemo(
    () => ({
      status,
      user,
      sessionNotice,
      clearSessionNotice,
      refreshProfile,
      login,
      register,
      logout,
      localSignOut,
      handleApiError,
    }),
    [
      status,
      user,
      sessionNotice,
      clearSessionNotice,
      refreshProfile,
      login,
      register,
      logout,
      localSignOut,
      handleApiError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
