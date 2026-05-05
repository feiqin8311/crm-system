import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSessionCookie,
  isAuthenticatedRequest,
  renderLoginPage
} from './share-auth.mjs';

test('buildSessionCookie creates a verifiable session cookie', () => {
  const cookie = buildSessionCookie({
    secret: 'top-secret',
    ttlSeconds: 3600,
    now: new Date('2026-04-06T14:00:00.000Z')
  });

  assert.match(cookie, /^crm_session=/);
  assert.equal(
    isAuthenticatedRequest({
      cookieHeader: cookie,
      secret: 'top-secret',
      now: new Date('2026-04-06T14:30:00.000Z')
    }),
    true
  );
});

test('isAuthenticatedRequest rejects expired or tampered cookies', () => {
  const cookie = buildSessionCookie({
    secret: 'top-secret',
    ttlSeconds: 60,
    now: new Date('2026-04-06T14:00:00.000Z')
  });

  assert.equal(
    isAuthenticatedRequest({
      cookieHeader: cookie,
      secret: 'top-secret',
      now: new Date('2026-04-06T14:02:00.000Z')
    }),
    false
  );

  assert.equal(
    isAuthenticatedRequest({
      cookieHeader: cookie.replace('a', 'b'),
      secret: 'top-secret',
      now: new Date('2026-04-06T14:00:30.000Z')
    }),
    false
  );
});

test('renderLoginPage renders a mobile-friendly custom login screen', () => {
  const html = renderLoginPage({
    title: 'CRM Secure Access',
    subtitle: '请输入共享账号密码进入系统',
    errorMessage: '账号或密码错误'
  });

  assert.match(html, /<meta name="viewport"/);
  assert.match(html, /login-stage/);
  assert.match(html, /login-hero/);
  assert.match(html, /login-info/);
  assert.match(html, /账号或密码错误/);
  assert.match(html, /form method="POST" action="\/login"/);
});
