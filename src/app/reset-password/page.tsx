'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase';
import PlatformHeader from '@/components/PlatformHeader';

export default function ResetPasswordPage() {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasValidSession, setHasValidSession] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const router = useRouter();

  useEffect(() => {
    let mounted = true;

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setHasValidSession(true);
        setCheckingSession(false);
      }
    });

    const verifySession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!mounted) return;
      if (session) {
        setHasValidSession(true);
      }
      setCheckingSession(false);
    };

    verifySession();

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please verify both password boxes.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setErrorMsg(error.message || 'Failed to update password.');
        return;
      }

      setSuccessMsg('Password updated! Redirecting you to sign in...');
      await supabase.auth.signOut();

      setTimeout(() => {
        router.replace('/auth');
      }, 1500);
    } catch {
      setErrorMsg('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div style={styles.pageWrapper} className="touch-manipulation">
      <PlatformHeader userTier="" />

      <div style={styles.wrapper} className="touch-manipulation">
        <div style={styles.card} className="touch-manipulation">
          <div style={styles.header}>
            <h2 style={styles.title}>Set New Password</h2>
            <p style={styles.subtitle}>
              Choose a new password for your Music Market account.
            </p>
          </div>

          {errorMsg && <div style={styles.errorBanner}>{errorMsg}</div>}
          {successMsg && <div style={styles.successBanner}>{successMsg}</div>}

          {checkingSession ? (
            <p style={{ textAlign: 'center', fontSize: '13px', color: '#888' }}>
              Verifying reset link...
            </p>
          ) : !hasValidSession ? (
            <div style={{ textAlign: 'center', fontSize: '13px', color: '#aaa' }}>
              <p style={{ marginBottom: '1rem', lineHeight: 1.5 }}>
                This reset link is invalid or has expired. Please request a new one from the sign-in page.
              </p>
              <button
                type="button"
                onClick={() => router.replace('/auth')}
                style={styles.submitBtn}
                className="touch-manipulation"
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleUpdatePassword}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  style={styles.input}
                  required
                />
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Confirm New Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    ...styles.input,
                    borderColor: passwordsMismatch ? '#ef4444' : '#2e2e2e',
                  }}
                  required
                />
                {passwordsMismatch && (
                  <span style={styles.mismatchText}>Passwords do not match yet.</span>
                )}
              </div>

              <button
                type="submit"
                style={styles.submitBtn}
                className="touch-manipulation"
                disabled={loading || Boolean(successMsg)}
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  pageWrapper: { display: 'flex', flexDirection: 'column', minHeight: '100dvh', background: '#121212', color: '#fff' },
  wrapper: { display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, padding: '1rem 1rem 2.5rem', overflowY: 'auto' },
  card: { width: '100%', maxWidth: '440px', margin: 'auto', background: '#161616', border: '1px solid #2e2e2e', borderRadius: '16px', padding: '1.5rem 1.35rem', color: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.6)' },
  header: { marginBottom: '1.15rem', textAlign: 'center' },
  title: { fontSize: '24px', fontWeight: 'bold', marginBottom: '0.35rem' },
  subtitle: { fontSize: '13px', color: '#888' },
  inputGroup: { marginBottom: '0.9rem', display: 'flex', flexDirection: 'column', textAlign: 'left' },
  label: { display: 'block', fontSize: '12px', color: '#aaa', fontWeight: 'bold', marginBottom: '0.4rem' },
  input: { width: '100%', background: '#111', border: '1px solid #2e2e2e', borderRadius: '10px', padding: '0.65rem 0.9rem', fontSize: '16px', color: '#fff', outline: 'none', boxSizing: 'border-box', touchAction: 'manipulation' },
  mismatchText: { fontSize: '11px', color: '#f87171', marginTop: '0.25rem' },
  errorBanner: { background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#f87171', padding: '0.65rem 0.9rem', borderRadius: '10px', fontSize: '12px', marginBottom: '0.9rem' },
  successBanner: { background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#34d399', padding: '0.65rem 0.9rem', borderRadius: '10px', fontSize: '12px', marginBottom: '0.9rem' },
  submitBtn: { width: '100%', background: '#ff8c00', color: '#000', fontWeight: 'bold', border: 'none', borderRadius: '10px', padding: '0.8rem', fontSize: '14px', cursor: 'pointer' },
};
