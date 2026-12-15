import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi } from '../services/authApi';
import { registerRefreshHandler, setAccessToken } from '../services/apiClient';
import type { AuthResponse, PermissionKey, RoleName, UserDTO } from '../types/auth.types';

interface AuthContextValue {
  user: UserDTO | null;
  isInitializing: boolean;
  needsBootstrap: boolean;
  setAuthenticatedSession: (auth: AuthResponse) => void;
  updateUser: (user: UserDTO) => void;
  logout: () => Promise<void>;
  refreshBootstrapStatus: () => Promise<void>;
  hasPermission: (permission: PermissionKey) => boolean;
  hasRole: (roles: RoleName[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const setAuthenticatedSession = useCallback((auth: AuthResponse) => {
    setAccessToken(auth.accessToken);
    setUser(auth.user);
    setNeedsBootstrap(false);
  }, []);

  const updateUser = useCallback((updatedUser: UserDTO) => {
    setUser(updatedUser);
  }, []);

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    try {
      const res = await authApi.refresh();
      setAccessToken(res.accessToken);
      setUser(res.user);
      return res.accessToken;
    } catch {
      setAccessToken(null);
      setUser(null);
      return null;
    }
  }, []);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const status = await authApi.getBootstrapStatus();
      setNeedsBootstrap(status.needsBootstrap);
    } catch {
      setNeedsBootstrap(false);
    }
  }, []);

  useEffect(() => {
    registerRefreshHandler(refreshAccessToken);
    let mounted = true;

    async function hydrateSession() {
      try {
        const status = await authApi.getBootstrapStatus();
        if (!mounted) return;
        setNeedsBootstrap(status.needsBootstrap);
        if (!status.needsBootstrap) {
          const auth = await authApi.refresh();
          if (!mounted) return;
          setAccessToken(auth.accessToken);
          setUser(auth.user);
        }
      } catch {
        if (!mounted) return;
        setAccessToken(null);
        setUser(null);
      } finally {
        if (mounted) setIsInitializing(false);
      }
    }

    void hydrateSession();
    return () => {
      mounted = false;
    };
  }, [refreshAccessToken]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const hasPermission = useCallback(
    (permission: PermissionKey) => {
      return Boolean(user?.permissions.includes(permission));
    },
    [user]
  );

  const hasRole = useCallback(
    (roles: RoleName[]) => {
      return Boolean(user && roles.includes(user.role));
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isInitializing,
        needsBootstrap,
        setAuthenticatedSession,
        updateUser,
        logout,
        refreshBootstrapStatus,
        hasPermission,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
