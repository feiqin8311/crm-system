import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export function LoginPage({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (!email || !password) {
      setError('请输入邮箱和密码');
      setIsLoading(false);
      return;
    }

    try {
      await new Promise((resolve) => setTimeout(resolve, 800));
      localStorage.setItem('crm-auth', JSON.stringify({ email, loggedIn: true }));
      if (onLoginSuccess) {
        onLoginSuccess();
      }
    } catch (err) {
      setError('登录失败，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="minimal-login-stage">
      <div className="minimal-login-logo" aria-label="Minimal CRM">
        <svg width="36" height="24" viewBox="0 0 200 130" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M22 92L55 34C63 20 82 20 90 34L107 66L126 34C135 18 158 22 164 40L180 92" stroke="#00A76F" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="181" cy="94" r="10" fill="#00A76F" />
          <path d="M22 92L55 34C63 20 82 20 90 34L107 66" stroke="#36E08B" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div className="minimal-login-help">
        <span>Need help?</span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.43 12.98c.04-.32.07-.65.07-.98s-.02-.66-.07-.98l2.11-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.6-.22l-2.49 1a7.2 7.2 0 0 0-1.69-.98L14.5 2.42A.5.5 0 0 0 14 2h-4a.5.5 0 0 0-.5.42L9.12 5.07c-.61.24-1.18.56-1.69.98l-2.49-1a.5.5 0 0 0-.6.22l-2 3.46a.5.5 0 0 0 .12.64l2.11 1.65c-.04.32-.07.65-.07.98s.02.66.07.98l-2.11 1.65a.5.5 0 0 0-.12.64l2 3.46c.13.22.39.31.6.22l2.49-1c.51.4 1.08.74 1.69.98l.38 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.38-2.65c.61-.24 1.18-.56 1.69-.98l2.49 1c.22.08.48 0 .6-.22l2-3.46a.5.5 0 0 0-.12-.64l-2.11-1.65ZM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5Z" />
        </svg>
      </div>

      <section className="minimal-login-hero">
        <h1>Hi, Welcome back</h1>
        <p>More effectively with optimized workflows.</p>
        <div className="minimal-login-art" aria-hidden="true">
          <div className="minimal-art-browser"><i /></div>
          <div className="minimal-art-image" />
          <div className="minimal-art-phone" />
          <div className="minimal-art-note" />
          <div className="minimal-art-pie" />
          <div className="minimal-art-pencil" />
        </div>
        <div className="minimal-login-brand-row" aria-hidden="true"><span /><span /><span /><span /><span /></div>
      </section>

      <section className="minimal-login-panel">
        <div className="minimal-login-form-shell">
          <h2>Sign in to your account</h2>
          <p className="minimal-login-register">Don’t have an account? <a href="#">Get started</a></p>
          <div className="minimal-login-info">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M11 17h2v-6h-2v6Zm1-8a1.25 1.25 0 1 0 0-2.5A1.25 1.25 0 0 0 12 9Zm0 13a10 10 0 1 1 0-20 10 10 0 0 1 0 20Z" />
            </svg>
            <span>Use your authorized CRM account credentials</span>
          </div>
          {error && (
            <div className="minimal-login-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="minimal-login-form">
            <div className="minimal-login-field">
              <label htmlFor="login-account">
                Email address
            </label>
              <Input
                id="login-account"
                type="text"
                placeholder="demo@minimals.cc"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </div>

            <div className="minimal-login-forgot"><a href="#">Forgot password?</a></div>

            <div className="minimal-login-field">
              <label htmlFor="login-password">
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            <Button
              type="submit"
              className="minimal-login-submit"
              disabled={isLoading}
            >
              {isLoading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
