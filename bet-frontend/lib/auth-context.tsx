"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { User, UserRole } from './dummy-data';
import { api } from './api-client';

const TOKEN_KEY = 'cab-booking-token';
const USER_KEY = 'cab-booking-user';

const VALID_ROLES: UserRole[] = ['employee', 'supervisor', 'admin'];

/** Map backend UserInfo to frontend User */
function mapUserInfoToUser(info: {
  id: number;
  email: string;
  name: string;
  employee_id?: string | null;
  role: string;
  is_active: boolean;
}): User {
  const role: UserRole = VALID_ROLES.includes(info.role as UserRole) ? (info.role as UserRole) : 'employee';
  return {
    id: String(info.id),
    empId: info.employee_id ?? '',
    email: info.email,
    name: info.name,
    role,
    active: info.is_active,
  };
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  /** [DEV] Try backend dev-login (no OTP). Returns success with user if backend has DEV_OTP_BYPASS; otherwise use normal OTP flow. */
  tryDevLogin: (email: string, role?: 'employee' | 'admin' | 'supervisor') => Promise<{ success: boolean; user?: User; error?: string }>;
  requestOtp: (email: string, options?: { name?: string; employee_id?: string }) => Promise<{ success: boolean; otp?: string; error?: string }> | { success: boolean; otp?: string; error?: string };
  loginWithOtp: (email: string, otp: string) => Promise<{ success: boolean; user?: User; error?: string }>;
  registerWithOtp: (data: { name: string; empId: string; email: string; code: string }) => Promise<{ success: boolean; user?: User; error?: string }>;
  userExists: (email: string) => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;
  hasRole: (roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const persistToken = useCallback((t: string | null) => {
    setToken(t);
    if (typeof window !== 'undefined') {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    }
  }, []);

  const persistUser = useCallback((u: User | null) => {
    setUser(u);
    if (typeof window !== 'undefined') {
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
      else localStorage.removeItem(USER_KEY);
    }
  }, []);

  // On load: restore token and validate with profile
  useEffect(() => {
    const storedToken = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
    if (!storedToken) {
      setIsLoading(false);
      return;
    }

    api
      .get<{ id: number; email: string; name: string; employee_id?: string | null; role: string; is_active: boolean }>(
        '/user/profile',
        { token: storedToken }
      )
      .then((profile) => {
        setToken(storedToken);
        persistUser(mapUserInfoToUser(profile));
      })
      .catch(() => {
        persistToken(null);
        persistUser(null);
      })
      .finally(() => setIsLoading(false));
  }, [persistToken, persistUser]);

  /** Try POST /user/dev-login (only works when backend DEV_OTP_BYPASS=true). No throw; returns success or failure so UI can fall back to OTP. */
  const tryDevLogin = useCallback(
    async (
      email: string,
      role: 'employee' | 'admin' | 'supervisor' = 'employee'
    ): Promise<{ success: boolean; user?: User; error?: string }> => {
      try {
        const tokenRes = await api.post<{ access_token: string }>('/user/dev-login', {
          email: email.trim().toLowerCase(),
          role,
        });
        const t = tokenRes.access_token;
        persistToken(t);
        const profile = await api.get<{
          id: number;
          email: string;
          name: string;
          employee_id?: string | null;
          role: string;
          is_active: boolean;
        }>('/user/profile', { token: t });
        const u = mapUserInfoToUser(profile);
        persistUser(u);
        return { success: true, user: u };
      } catch {
        return { success: false, error: 'Dev login not available' };
      }
    },
    [persistToken, persistUser]
  );

  const requestOtp = useCallback(
    (email: string, options?: { name?: string; employee_id?: string }) => {
      const isSignup = options?.name != null && options?.employee_id != null;
      const promise = isSignup
        ? api.post('/auth/signup/send-otp', {
            email: email.trim().toLowerCase(),
            name: options.name,
            employee_id: options.employee_id,
          })
        : api.post('/user/send-otp', { email: email.trim().toLowerCase() });

      return promise
        .then((data: unknown) => ({ success: true, otp: (data as { otp?: string })?.otp }))
        .catch((err: Error & { detail?: unknown }) => ({
          success: false,
          error: err.message || 'Failed to send OTP',
        }));
    },
    []
  );

  const loginWithOtp = useCallback(
    async (email: string, otp: string): Promise<{ success: boolean; user?: User; error?: string }> => {
      try {
        const tokenRes = await api.post<{ access_token: string }>('/user/verify-otp', {
          email: email.trim().toLowerCase(),
          code: otp,
        });
        const t = tokenRes.access_token;
        persistToken(t);

        const profile = await api.get<{
          id: number;
          email: string;
          name: string;
          employee_id?: string | null;
          role: string;
          is_active: boolean;
        }>('/user/profile', { token: t });
        const u = mapUserInfoToUser(profile);
        persistUser(u);
        return { success: true, user: u };
      } catch (err: unknown) {
        const e = err as Error & { status?: number };
        return {
          success: false,
          error: e.message || 'Invalid or expired OTP',
        };
      }
    },
    [persistToken, persistUser]
  );

  const registerWithOtp = useCallback(
    async (data: {
      name: string;
      empId: string;
      email: string;
      code: string;
    }): Promise<{ success: boolean; user?: User; error?: string }> => {
      try {
        const tRes = await api.post<{ access_token: string }>('/auth/signup/verify', {
          email: data.email.trim().toLowerCase(),
          code: data.code,
        });
        const t = tRes.access_token;
        persistToken(t);

        const profile = await api.get<{
          id: number;
          email: string;
          name: string;
          employee_id?: string | null;
          role: string;
          is_active: boolean;
        }>('/user/profile', { token: t });
        const u = mapUserInfoToUser(profile);
        persistUser(u);
        return { success: true, user: u };
      } catch (err: unknown) {
        const e = err as Error & { status?: number };
        return {
          success: false,
          error: e.message || 'Registration failed',
        };
      }
    },
    [persistToken, persistUser]
  );

  const userExists = useCallback((email: string): Promise<boolean> => {
    return api
      .get<{ exists: boolean }>(`/user/check-email?email=${encodeURIComponent(email.trim().toLowerCase())}`)
      .then((r) => r.exists)
      .catch(() => false);
  }, []);

  const logout = useCallback(() => {
    const t = token ?? (typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null);
    if (t) {
      api.post('/user/logout', undefined, { token: t }).catch(() => {});
    }
    persistToken(null);
    persistUser(null);
  }, [token, persistToken, persistUser]);

  const hasRole = useCallback((roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  }, [user]);

  const contextValue = useMemo(
    () => ({
      user,
      token,
      isLoading,
      tryDevLogin,
      requestOtp,
      loginWithOtp,
      registerWithOtp,
      userExists,
      logout,
      isAuthenticated: !!user,
      hasRole,
    }),
    [
      user,
      token,
      isLoading,
      tryDevLogin,
      requestOtp,
      loginWithOtp,
      registerWithOtp,
      userExists,
      logout,
      hasRole,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}