import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile, UserRole } from '../types';

interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: Exclude<UserRole, 'admin'>;
  district: string;
  village: string;
  language: 'ta' | 'en';
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: SignUpParams) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Pick<Profile, 'full_name' | 'phone' | 'district' | 'village' | 'state' | 'preferred_language'>>) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const fetchProfile = async (authUser: User) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (!error && data) {
      if ((data as Profile).is_blocked) {
        await supabase.auth.signOut();
        setProfile(null);
        setUser(null);
        setSession(null);
        return;
      }
      setProfile(data as Profile);
      return;
    }

    // Auto-create missing profile row from sign-up metadata (handles email-confirmation sign-ups)
    const meta = authUser.user_metadata || {};
    const role = (['farmer', 'buyer', 'equipment_owner', 'admin'].includes(meta.role)
      ? meta.role
      : 'farmer') as Profile['role'];

    const { data: created, error: upsertError } = await supabase
      .from('profiles')
      .upsert({
        id: authUser.id,
        role,
        full_name: meta.full_name || authUser.email?.split('@')[0] || 'User',
        phone: meta.phone || null,
        district: meta.district || null,
        village: meta.village || null,
        preferred_language: meta.preferred_language === 'en' ? 'en' : 'ta',
        state: 'Tamil Nadu',
      })
      .select()
      .maybeSingle();

    if (!upsertError && created) {
      setProfile(created as Profile);
    } else {
      // Fall back to metadata in memory so role-specific dashboard still renders
      setProfile({
        id: authUser.id,
        role,
        full_name: meta.full_name || authUser.email?.split('@')[0] || 'User',
        phone: meta.phone || null,
        preferred_language: meta.preferred_language === 'en' ? 'en' : 'ta',
        state: 'Tamil Nadu',
        district: meta.district || null,
        village: meta.village || null,
        is_verified: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  };

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      if (currentSession?.user) {
        fetchProfile(currentSession.user).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        fetchProfile(nextSession.user);
      } else {
        setProfile(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    if (data.user) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('is_blocked')
        .eq('id', data.user.id)
        .maybeSingle();
      if (prof?.is_blocked) {
        await supabase.auth.signOut();
        return { error: 'Your account has been suspended by an administrator.' };
      }
    }
    return { error: null };
  };

  const signUp = async (params: SignUpParams) => {
    if (!supabase) return { error: 'Supabase is not configured.', needsConfirmation: false };

    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        data: {
          role: params.role,
          full_name: params.fullName,
          phone: params.phone,
          district: params.district,
          village: params.village,
          preferred_language: params.language,
        },
      },
    });

    if (error) return { error: error.message, needsConfirmation: false };

    if (data.user && data.session) {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: data.user.id,
        role: params.role,
        full_name: params.fullName,
        phone: params.phone || null,
        district: params.district || null,
        village: params.village || null,
        preferred_language: params.language,
        state: 'Tamil Nadu',
      });
      if (profileError) return { error: profileError.message, needsConfirmation: false };
      await fetchProfile(data.user);
      return { error: null, needsConfirmation: false };
    }

    return { error: null, needsConfirmation: true };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
  };

  const updateProfile = async (
    updates: Partial<Pick<Profile, 'full_name' | 'phone' | 'district' | 'village' | 'state' | 'preferred_language'>>
  ) => {
    if (!supabase || !user) return { error: 'Not authenticated.' };
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select()
      .single();

    if (error) return { error: error.message };
    setProfile(data as Profile);
    return { error: null };
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        updateProfile,
        refreshProfile,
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
