/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Supabase environment variables are missing! Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env configuration.");
}

export const supabase = createClient(
  supabaseUrl || 'https://awujofkakqiawwxgjjxz.supabase.co',
  supabaseAnonKey || 'sb_publishable_4pBDYFCDaycAEl17T1FChw_jkzNGNMK'
);
