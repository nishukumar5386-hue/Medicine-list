import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Languages,
  Lock,
  Mail,
  Pill,
  ShieldCheck,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { getDict } from '../lib/i18n';
import type { LanguageCode } from '../types/models';

interface AuthScreenProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
}

type AuthMode = 'signin' | 'signup' | 'forgot';

export const AuthScreen: React.FC<AuthScreenProps> = ({ language, onLanguageChange }) => {
  const t = getDict(language);
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('operation-not-allowed')) {
      return language === 'hi'
        ? 'ईमेल/पासवर्ड लॉगिन Firebase Console में सक्षम नहीं है। कृपया Google साइन-इन उपयोग करें या Firebase Authentication में Email/Password चालू करें।'
        : 'Email/Password sign-in is not yet enabled in Firebase Console. Please use Google Sign-In, or enable Email/Password under Authentication → Sign-in method.';
    }
    if (msg.includes('popup-closed-by-user')) {
      return language === 'hi' ? 'साइन-इन विंडो बंद कर दी गई।' : 'Sign-in popup was closed before completing.';
    }
    if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
      return language === 'hi' ? 'गलत ईमेल या पासवर्ड।' : 'Invalid email or password.';
    }
    if (msg.includes('email-already-in-use')) {
      return language === 'hi' ? 'यह ईमेल पहले से पंजीकृत है।' : 'An account with this email already exists.';
    }
    if (msg.includes('weak-password')) {
      return language === 'hi' ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' : 'Password must be at least 6 characters.';
    }
    return msg.replace('Firebase: ', '');
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo(t.resetSent);
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfo(t.verificationSent);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F7FB] dark:bg-[#0B1220]">
      {/* Left Brand Showcase Panel */}
      <div className="hidden lg:flex lg:w-[48%] bg-[#0F2A4A] text-white flex-col justify-between p-12 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, #22C55E 0%, transparent 45%), radial-gradient(circle at 80% 80%, #2563EB 0%, transparent 50%)',
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
            <Pill className="w-5 h-5 text-[#4ADE80]" />
          </div>
          <span className="text-lg font-semibold tracking-tight">{t.appName}</span>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-3xl font-bold leading-tight [text-wrap:balance]">
            {language === 'hi'
              ? 'अपने खर्च, आय और दवा स्टॉक का सुरक्षित प्रबंधन'
              : 'Track personal finances and medicine inventory in one secure workspace.'}
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            {language === 'hi'
              ? 'बैच-वाइज स्टॉक, एक्सपायरी अलर्ट, खरीद और बिक्री लाभ, तथा PDF/Excel रिपोर्ट्स।'
              : 'Real-time cloud sync with batch tracking, automatic expiry alerts, purchase & sales profit ledgers, and PDF/Excel exports.'}
          </p>
          <div className="space-y-4 pt-2 border-t border-white/15">
            <div className="flex items-start gap-3">
              <TrendingUp className="w-5 h-5 text-[#4ADE80] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">
                  {language === 'hi' ? 'दैनिक, मासिक और वार्षिक रिपोर्ट्स' : 'Expense & Income Analytics'}
                </p>
                <p className="text-xs text-slate-300">
                  {language === 'hi' ? 'श्रेणी अनुसार खर्च और बचत विश्लेषण।' : 'Category breakdowns, multi-row entry, and balance summaries.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Pill className="w-5 h-5 text-[#4ADE80] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">
                  {language === 'hi' ? 'ऑटो एक्सपायरी और कम स्टॉक अलर्ट' : 'Batch Expiry & Stock Safeguards'}
                </p>
                <p className="text-xs text-slate-300">
                  {language === 'hi' ? '180 से 1 दिन पहले तक कस्टम रिमाइंडर।' : 'Configurable reminders from 180 to 1 day; expired batches blocked from sale.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#4ADE80] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">
                  {language === 'hi' ? 'हर यूज़र का अलग निजी डेटाबेस' : 'Private Per-User Cloud Storage'}
                </p>
                <p className="text-xs text-slate-300">
                  {language === 'hi' ? 'Google सुरक्षा नियमों से सुरक्षित डेटा।' : 'Strict UID-isolated Firestore security rules and JSON backup.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">{t.authFooterNote}</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10 relative">
        <div className="w-full max-w-md flex justify-between items-center mb-6 lg:justify-end">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="w-9 h-9 rounded-lg bg-[#0F2A4A] flex items-center justify-center">
              <Pill className="w-5 h-5 text-[#4ADE80]" />
            </div>
            <span className="font-semibold text-slate-900 dark:text-white">{t.shortBrand}</span>
          </div>
          <button
            type="button"
            onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
          </button>
        </div>

        <div className="w-full max-w-md bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {mode === 'signin' ? t.signInTitle : mode === 'signup' ? t.signUpTitle : t.forgotTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.tagline}</p>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mt-4 flex items-start gap-2.5 p-3 rounded-lg bg-green-50 dark:bg-green-950/50 border border-green-200 dark:border-green-900 text-xs text-green-800 dark:text-green-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>{t.continueGoogle}</span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span>or</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t.fullName}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[44px]"
                    placeholder="e.g. Rajesh Kumar"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {t.email}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[44px]"
                  placeholder="name@example.com"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t.password}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError('');
                        setInfo('');
                      }}
                      className="text-xs text-[#0F2A4A] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {t.forgotLink}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[44px]"
                    placeholder="••••••••"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#173A63] text-white text-sm font-semibold transition-colors min-h-[44px] disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? '...'
                : mode === 'signin'
                  ? t.signInBtn
                  : mode === 'signup'
                    ? t.signUpBtn
                    : t.resetBtn}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
            {mode === 'signin' && (
              <>
                {t.noAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                    setInfo('');
                  }}
                  className="font-semibold text-[#15803D] dark:text-[#4ADE80] hover:underline cursor-pointer"
                >
                  {t.signUpBtn}
                </button>
              </>
            )}
            {mode === 'signup' && (
              <>
                {t.hasAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError('');
                    setInfo('');
                  }}
                  className="font-semibold text-[#0F2A4A] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t.signInBtn}
                </button>
              </>
            )}
            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setInfo('');
                }}
                className="font-semibold text-[#0F2A4A] dark:text-blue-400 hover:underline cursor-pointer"
              >
                {t.backToSignIn}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
