'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useAuth } from '@/context/AuthContext';
import AuthShell from './AuthShell';

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.18-2.08H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.61-2.42l-3.3-2.56c-.9.6-2.06.96-3.31.96-2.55 0-4.71-1.72-5.48-4.03H3.1v2.64C4.74 19.86 8.11 22 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.52 13.95A5.96 5.96 0 0 1 6.2 12c0-.68.12-1.34.32-1.95V7.41H3.1A9.97 9.97 0 0 0 2 12c0 1.61.39 3.14 1.1 4.59l3.42-2.64z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.02c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3.02 14.7 2 12 2 8.11 2 4.74 4.14 3.1 7.41l3.42 2.64C7.29 7.74 9.45 6.02 12 6.02z"
      />
    </svg>
  );
}

const pillInputClass =
  'w-full px-5 py-3 rounded-full bg-[#F5F5F2]/[0.1] border border-[#F5F5F2]/20 focus:border-[#F5F5F2]/50 focus:bg-[#F5F5F2]/[0.15] text-[#F5F5F2] placeholder:text-[#F5F5F2]/75 text-[13.5px] font-medium outline-none transition-all duration-150';

export function LoginView() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get('error');
    if (errParam === 'google_not_configured') {
      setError('Google sign-in is not configured yet.');
    } else if (errParam) {
      setError('Google sign-in failed. Please try again.');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      router.push('/');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Welcome">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <div className="px-4 py-2.5 rounded-2xl bg-[#EF4444]/20 border border-[#EF4444]/40 text-[#F5F5F2] text-[12.5px] font-medium text-center">
            {error}
          </div>
        )}

        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className={pillInputClass}
        />

        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className={pillInputClass}
        />

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.985 }}
          transition={{ duration: 0.15 }}
          className="mt-1 w-full py-3 rounded-full bg-[#F5F5F2] hover:bg-[#38BDF8] text-[#0B0D12] font-bold text-[13px] tracking-wider uppercase border-none cursor-pointer disabled:opacity-60 transition-colors duration-150"
        >
          {loading ? 'Signing in…' : 'Login'}
        </motion.button>

        <div className="flex items-center justify-between text-[12px] text-[#F5F5F2]/80 px-1 mt-1">
          <Link
            href="/"
            className="text-[#F5F5F2]/75 hover:text-[#F5F5F2] no-underline transition-colors duration-150"
          >
            Back to Home
          </Link>
          <Link
            href="/signup"
            className="text-[#F5F5F2] hover:text-[#38BDF8] font-semibold no-underline transition-colors duration-150"
          >
            Sign Up
          </Link>
        </div>

        <div className="h-px bg-[#F5F5F2]/15 my-2" />

        <p className="text-center text-[11px] font-semibold tracking-widest uppercase text-[#F5F5F2]/75 m-0">
          Or login with
        </p>

        <div className="flex justify-center mt-1">
          <motion.button
            type="button"
            aria-label="Continue with Google"
            whileHover={{ y: -1, scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            transition={{ duration: 0.15 }}
            onClick={() => {
              window.location.href = '/api/auth/google';
            }}
            className="w-11 h-11 rounded-full bg-[#F5F5F2] hover:bg-[#F5F5F2]/90 border-none cursor-pointer flex items-center justify-center shadow-lg"
          >
            <GoogleIcon />
          </motion.button>
        </div>
      </form>
    </AuthShell>
  );
}

export function SignupView() {
  const { register } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(username, email, password);
      router.push('/');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create Account">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <div className="px-4 py-2.5 rounded-2xl bg-[#EF4444]/20 border border-[#EF4444]/40 text-[#F5F5F2] text-[12.5px] font-medium text-center">
            {error}
          </div>
        )}

        <input
          type="text"
          required
          minLength={3}
          maxLength={20}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          className={pillInputClass}
        />

        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className={pillInputClass}
        />

        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className={pillInputClass}
        />

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.985 }}
          transition={{ duration: 0.15 }}
          className="mt-1 w-full py-3 rounded-full bg-[#F5F5F2] hover:bg-[#38BDF8] text-[#0B0D12] font-bold text-[13px] tracking-wider uppercase border-none cursor-pointer disabled:opacity-60 transition-colors duration-150"
        >
          {loading ? 'Creating account…' : 'Sign Up'}
        </motion.button>

        <div className="flex items-center justify-between text-[12px] text-[#F5F5F2]/80 px-1 mt-1">
          <Link
            href="/"
            className="text-[#F5F5F2]/75 hover:text-[#F5F5F2] no-underline transition-colors duration-150"
          >
            Back to Home
          </Link>
          <Link
            href="/login"
            className="text-[#F5F5F2] hover:text-[#38BDF8] font-semibold no-underline transition-colors duration-150"
          >
            Login
          </Link>
        </div>

        <div className="h-px bg-[#F5F5F2]/15 my-2" />

        <p className="text-center text-[11px] font-semibold tracking-widest uppercase text-[#F5F5F2]/75 m-0">
          Or sign up with
        </p>

        <div className="flex justify-center mt-1">
          <motion.button
            type="button"
            aria-label="Continue with Google"
            whileHover={{ y: -1, scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            transition={{ duration: 0.15 }}
            onClick={() => {
              window.location.href = '/api/auth/google';
            }}
            className="w-11 h-11 rounded-full bg-[#F5F5F2] hover:bg-[#F5F5F2]/90 border-none cursor-pointer flex items-center justify-center shadow-lg"
          >
            <GoogleIcon />
          </motion.button>
        </div>
      </form>
    </AuthShell>
  );
}
