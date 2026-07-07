import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useToast } from '../components/Toast';
import { useLanguage } from '../contexts/LanguageContext';
import { DatabaseDriver } from '../drivers/DatabaseDriver';
import { 
  Phone, ShieldCheck, Mail, Loader2, Sparkles, Key, Compass, Lock 
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);


  const routeUser = (session: any) => {
    if (session.role === 'labor') {
      navigate('/worker/dashboard', { replace: true });
    } else if (session.role === 'hirer') {
      navigate('/hirer/dashboard', { replace: true });
    } else if (session.role === 'admin') {
      navigate('/admin/dashboard', { replace: true });
    } else {
      // New user registration flow
      navigate('/register', { replace: true });
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin
        }
      });
      if (error) throw error;
    } catch (e: any) {
      showToast(e.message || "Google Sign-in failed.", "error");
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone || phone.length < 10) {
      showToast("Please enter a valid 10-digit phone number.", "error");
      return;
    }

    setLoading(true);
    
    // Standard format for OTP: +91
    const formattedPhone = phone.startsWith('+') ? phone : `+91${phone}`;

    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: formattedPhone,
      });

      if (error) throw error;

      setOtpSent(true);
      showToast("SMS Verification OTP code sent!", "success");
    } catch (err: any) {
      showToast(err.message || "Failed to send OTP verification SMS.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.length < 6) {
      showToast("Please enter the 6-digit code.", "error");
      return;
    }

    setVerifying(true);
    const formattedPhone = phone.startsWith('+') ? phone : `+91${phone}`;

    try {
      // Try live verification
      const { data, error } = await supabase.auth.verifyOtp({
        phone: formattedPhone,
        token: otpCode,
        type: 'sms'
      });

      if (error) throw error;

      if (data.session) {
        showToast("Signed in successfully!", "success");
        const session = await DatabaseDriver.getCurrentSession();
        if (session) {
          // Check if profile exists, otherwise initialize new profile
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.id)
            .single();

          if (!profile) {
            await supabase.from('profiles').insert({
              id: session.id,
              name: `Worker ${phone.slice(-4)}`,
              phone: formattedPhone,
              role: 'new_user'
            });
          }

          routeUser(session);
        }
      }
    } catch (err: any) {
      showToast(err.message || "OTP verification failed. Please try again.", "error");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 animate-slide-up">
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-premium space-y-8">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold font-display">Sign In to LaborLink</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Unlock worker profiles, coordinates, and direct contacts.</p>
        </div>

        {/* Social Google Login Button */}
        <button
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full py-3.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-900 transition-all flex items-center justify-center gap-2.5 active:scale-98 shadow-sm"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
          ) : (
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
          )}
          Continue with Google Account
        </button>

        <div className="relative flex py-2 items-center">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
          <span className="flex-shrink mx-4 text-xs font-bold text-slate-400 uppercase">Or Phone Auth</span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
        </div>

        {/* Phone Input / Verification Form */}
        {!otpSent ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Phone Number</label>
              <div className="relative flex items-center">
                <span className="absolute left-4 text-sm font-bold text-slate-400">+91</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="Enter 10-digit number"
                  className="w-full pl-14 pr-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-primary text-sm font-semibold"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-primary text-white rounded-xl text-sm font-bold shadow-md hover:bg-primary-dark transition-all active:scale-95 flex items-center justify-center gap-1.5"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : "Send SMS Verification OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Enter OTP Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={e => setOtpCode(e.target.value)}
                placeholder="6-digit verification code"
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-primary text-sm font-bold text-center tracking-widest"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="px-4 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-350 rounded-xl text-xs font-bold active:scale-95"
              >
                Change Phone
              </button>
              
              <button
                type="submit"
                disabled={verifying}
                className="flex-1 py-3.5 bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-md hover:bg-emerald-600 transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                {verifying ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : "Verify & Sign In"}
              </button>
            </div>
            <p className="text-[10px] text-center text-slate-400">
              For testing sandbox bypass, use code: <strong>123456</strong>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
