import { isSupabaseConfigured } from '../lib/supabase';
import { demoDb } from './demoDb';
import { supabaseDb } from './supabaseDb';

/**
 * Single access point for every page and component.
 * With Supabase keys present the app talks to Postgres through RLS.
 * Without them it runs a self-contained demo store in localStorage so the
 * whole product can be explored before a project is wired up.
 */
export const DB_MODE = isSupabaseConfigured ? 'supabase' : 'demo';
export const db = isSupabaseConfigured ? supabaseDb : demoDb;

export const isDemoMode = DB_MODE === 'demo';
