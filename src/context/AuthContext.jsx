import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { db } from '../data/db';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    db.auth
      .getSession()
      .then((session) => {
        if (alive) setProfile(session);
      })
      .catch(() => {
        if (alive) setProfile(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    const unsubscribe = db.auth.onChange
      ? db.auth.onChange(async () => {
          try {
            const session = await db.auth.getSession();
            if (alive) setProfile(session);
          } catch {
            if (alive) setProfile(null);
          }
        })
      : null;

    return () => {
      alive = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const next = await db.auth.signIn(credentials);
    setProfile(next);
    return next;
  }, []);

  const signUp = useCallback(async (payload) => {
    const result = await db.auth.signUp(payload);
    if (result && !result.needsEmailConfirmation) setProfile(result);
    return result;
  }, []);

  const signOut = useCallback(async () => {
    await db.auth.signOut();
    setProfile(null);
  }, []);

  const resetPassword = useCallback((email) => db.auth.resetPassword(email), []);

  const updatePassword = useCallback((password) => db.auth.updatePassword(password), []);

  const updateProfile = useCallback(async (patch) => {
    const next = await db.auth.updateProfile(patch);
    setProfile((prev) => ({ ...prev, ...next }));
    return next;
  }, []);

  const value = useMemo(
    () => ({
      profile,
      user: profile,
      loading,
      isAdmin: profile?.role === 'admin',
      isStudent: profile?.role === 'student',
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      updateProfile,
    }),
    [profile, loading, signIn, signUp, signOut, resetPassword, updatePassword, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
