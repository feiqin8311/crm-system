import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'crm_session';

function toTimestamp(dateLike) {
  if (dateLike instanceof Date) return dateLike.getTime();
  return new Date(dateLike || Date.now()).getTime();
}

function encodePayload(payload) {
  return Buffer.from(payload, 'utf8').toString('base64url');
}

function decodePayload(value) {
  return Buffer.from(value, 'base64url').toString('utf8');
}

function signPayload(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function parseCookieHeader(cookieHeader = '') {
  return cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((accumulator, part) => {
      const [name, ...rest] = part.split('=');
      accumulator[name] = rest.join('=');
      return accumulator;
    }, {});
}

function safeEquals(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function buildSessionCookie({ secret, ttlSeconds = 43200, now = new Date() }) {
  const expiresAt = toTimestamp(now) + ttlSeconds * 1000;
  const payload = JSON.stringify({ expiresAt });
  const encodedPayload = encodePayload(payload);
  const signature = signPayload(encodedPayload, secret);
  const token = `${encodedPayload}.${signature}`;

  return `${COOKIE_NAME}=${token}; Max-Age=${ttlSeconds}; Path=/; HttpOnly; SameSite=Lax`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`;
}

export function isAuthenticatedRequest({ cookieHeader, secret, now = new Date() }) {
  if (!cookieHeader || !secret) return false;

  const cookies = parseCookieHeader(cookieHeader);
  const token = cookies[COOKIE_NAME];
  if (!token) return false;

  const [encodedPayload, signature] = token.split('.');
  if (!encodedPayload || !signature) return false;

  const expectedSignature = signPayload(encodedPayload, secret);
  if (!safeEquals(signature, expectedSignature)) return false;

  try {
    const payload = JSON.parse(decodePayload(encodedPayload));
    return Number(payload.expiresAt) > toTimestamp(now);
  } catch {
    return false;
  }
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderLoginPage({ title, subtitle, errorMessage = '', username = '' }) {
  const safeError = escapeHtml(errorMessage);
  const safeUsername = escapeHtml(username);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --primary: #00a76f;
      --info: #00b8d9;
      --text-main: #212b36;
      --text-muted: #637381;
      --text-disabled: #919eab;
      --line: rgba(145, 158, 171, 0.2);
      --field: rgba(145, 158, 171, 0.24);
      --dark: #212b36;
      --hint-bg: #ccfbf1;
      --hint-text: #006c9c;
      --danger-bg: #fff1f2;
      --danger-text: #be123c;
      --font-body: "Public Sans", "Segoe UI", "PingFang SC", "Hiragino Sans GB", sans-serif;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: var(--font-body);
      color: var(--text-main);
      background: #ffffff;
      -webkit-font-smoothing: antialiased;
    }

    .login-stage {
      min-height: 100vh;
      display: grid;
      grid-template-columns: clamp(360px, 28vw, 460px) 1fr;
      background: #ffffff;
      position: relative;
      overflow: hidden;
    }

    .login-logo {
      position: fixed;
      top: 26px;
      left: 30px;
      z-index: 5;
    }

    .login-help {
      position: fixed;
      top: 25px;
      right: 34px;
      z-index: 5;
      display: inline-flex;
      align-items: center;
      gap: 16px;
      color: var(--text-main);
      font-size: 13px;
      font-weight: 700;
    }

    .login-help svg {
      color: #c4cdd5;
    }

    .login-hero {
      min-height: 100vh;
      background: linear-gradient(180deg, #fafafa 0%, #f7f8fa 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 96px 52px 74px;
      position: relative;
      text-align: center;
      overflow: hidden;
    }

    .login-hero h1 {
      margin: 0 0 18px;
      font-size: clamp(28px, 2.4vw, 34px);
      line-height: 1.2;
      letter-spacing: -0.035em;
      font-weight: 800;
    }

    .login-hero p {
      margin: 0 0 72px;
      color: var(--text-muted);
      font-size: 16px;
      line-height: 1.5;
    }

    .login-art {
      width: min(78%, 360px);
      max-width: 360px;
      aspect-ratio: 1.28;
      position: relative;
      margin-bottom: 78px;
    }

    .login-art::before {
      content: "";
      position: absolute;
      inset: 9% 0 2%;
      border-radius: 999px;
      background: linear-gradient(135deg, rgba(0, 184, 217, 0.1), rgba(145, 158, 171, 0.08));
      filter: blur(1px);
    }

    .browser-card,
    .image-card,
    .note-card,
    .chart-phone,
    .pie-disc,
    .pencil {
      position: absolute;
      filter: drop-shadow(0 18px 28px rgba(33, 43, 54, 0.16));
    }

    .browser-card {
      left: 8%;
      top: 22%;
      width: 66%;
      height: 52%;
      border-radius: 12px;
      background: #ffffff;
      border: 1px solid rgba(145, 158, 171, 0.16);
    }

    .browser-card::before {
      content: "";
      position: absolute;
      left: 10px;
      top: 10px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #ff5630;
      box-shadow: 10px 0 #ffab00, 20px 0 #00a76f;
    }

    .browser-card i {
      position: absolute;
      left: 20px;
      top: 45px;
      width: 70px;
      height: 8px;
      border-radius: 99px;
      background: #637381;
      opacity: 0.72;
      box-shadow: 54px 0 0 -1px #c4cdd5;
    }

    .chart-phone {
      left: 12%;
      bottom: 2%;
      width: 34%;
      height: 50%;
      border-radius: 14px;
      background: linear-gradient(180deg, #22d3ee, #06b6d4);
      border: 7px solid #18b7d3;
      overflow: hidden;
    }

    .chart-phone::before {
      content: "";
      position: absolute;
      left: 12%;
      right: 12%;
      top: 20%;
      bottom: 22%;
      background:
        linear-gradient(rgba(255,255,255,0.16) 1px, transparent 1px) 0 0 / 20px 20px,
        linear-gradient(90deg, rgba(255,255,255,0.16) 1px, transparent 1px) 0 0 / 20px 20px;
    }

    .chart-phone::after {
      content: "";
      position: absolute;
      left: 19%;
      right: 18%;
      top: 36%;
      height: 42%;
      border: 7px solid transparent;
      border-top-color: #bffaff;
      border-radius: 50% 50% 0 0;
      transform: rotate(12deg);
    }

    .image-card {
      top: 12%;
      left: 45%;
      width: 29%;
      height: 42%;
      border-radius: 14px;
      background: #ffffff;
      border: 9px solid #edf2f7;
    }

    .image-card::before {
      content: "";
      position: absolute;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      left: 16px;
      top: 14px;
      background: #ffd666;
    }

    .image-card::after {
      content: "";
      position: absolute;
      left: 22px;
      right: 18px;
      bottom: 24px;
      height: 38px;
      background: linear-gradient(135deg, #92c6bd 0 48%, transparent 49%), linear-gradient(225deg, #92c6bd 0 48%, transparent 49%);
      background-size: 54% 100%, 54% 100%;
      background-repeat: no-repeat;
      background-position: left bottom, right bottom;
    }

    .note-card {
      right: 2%;
      bottom: 0;
      width: 40%;
      height: 26%;
      border-radius: 12px;
      background: #ffffff;
      border: 1px solid rgba(145, 158, 171, 0.16);
    }

    .note-card::before {
      content: "";
      position: absolute;
      left: 28px;
      right: 30px;
      top: 26px;
      height: 8px;
      border-radius: 99px;
      background: #c4cdd5;
      box-shadow: 0 22px #dfe3e8;
    }

    .pie-disc {
      left: 48%;
      bottom: 5%;
      width: 62px;
      height: 62px;
      border-radius: 50%;
      background: conic-gradient(#00a76f 0 28%, #ff5630 28% 55%, #00b8d9 55% 100%);
    }

    .pencil {
      right: 9%;
      top: 48%;
      width: 18px;
      height: 72px;
      border-radius: 10px;
      background: linear-gradient(#ffab00 0 72%, #ff5630 72% 86%, #212b36 86%);
      transform: rotate(30deg);
    }

    .login-brand-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 25px;
      color: #a6adb6;
      opacity: 0.95;
    }

    .login-brand-row span {
      width: 22px;
      height: 22px;
      display: inline-block;
      background: currentColor;
      clip-path: polygon(50% 0, 64% 34%, 100% 38%, 72% 60%, 82% 100%, 50% 78%, 18% 100%, 28% 60%, 0 38%, 36% 34%);
    }

    .login-brand-row span:nth-child(2) { clip-path: polygon(50% 0, 88% 24%, 75% 100%, 50% 82%, 25% 100%, 12% 24%); color: #9aa0a6; }
    .login-brand-row span:nth-child(3) { clip-path: polygon(50% 0, 100% 88%, 0 88%); color: #ffab00; }
    .login-brand-row span:nth-child(4) { clip-path: polygon(50% 0, 100% 30%, 84% 100%, 50% 78%, 16% 100%, 0 30%); color: #8a919b; }
    .login-brand-row span:nth-child(5) { clip-path: polygon(66% 0, 100% 0, 58% 48%, 88% 48%, 32% 100%, 42% 58%, 0 58%); color: #9aa0a6; }

    .login-panel {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 80px 32px;
      background: #ffffff;
    }

    .login-form-shell {
      width: min(100%, 420px);
    }

    .login-form-shell h2 {
      margin: 0 0 14px;
      font-size: 20px;
      line-height: 1.35;
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .login-register {
      margin: 0 0 40px;
      color: var(--text-muted);
      font-size: 14px;
    }

    .login-register a {
      color: var(--primary);
      font-weight: 700;
      text-decoration: none;
    }

    .login-info {
      margin-bottom: 22px;
      min-height: 50px;
      border-radius: 8px;
      padding: 0 18px;
      display: flex;
      align-items: center;
      gap: 14px;
      color: #075985;
      background: var(--hint-bg);
      font-size: 14px;
      font-weight: 700;
    }

    .login-info svg {
      color: var(--info);
      flex: 0 0 auto;
    }

    .login-error {
      margin-bottom: 16px;
      border: 1px solid #fecdd3;
      border-radius: 8px;
      background: var(--danger-bg);
      color: var(--danger-text);
      padding: 12px 14px;
      font-size: 14px;
      line-height: 1.5;
    }

    .login-form {
      display: grid;
      gap: 22px;
    }

    .field-wrap {
      position: relative;
    }

    .field-label {
      position: absolute;
      left: 13px;
      top: -9px;
      z-index: 1;
      padding: 0 5px;
      background: #ffffff;
      color: var(--text-disabled);
      font-size: 12px;
      font-weight: 700;
    }

    .field-input {
      width: 100%;
      height: 56px;
      border: 1px solid var(--field);
      border-radius: 8px;
      background: #ffffff;
      padding: 0 14px;
      font-size: 14px;
      font-weight: 600;
      color: var(--text-main);
      outline: none;
      transition: border-color 0.18s ease, box-shadow 0.18s ease;
    }

    .field-input:focus {
      border-color: var(--text-main);
      box-shadow: 0 0 0 1px var(--text-main);
    }

    .password-row {
      display: flex;
      justify-content: flex-end;
      margin: -4px 0 -10px;
    }

    .password-row a {
      color: var(--text-main);
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
    }

    .submit-btn {
      margin-top: 10px;
      width: 100%;
      border: none;
      height: 48px;
      border-radius: 8px;
      padding: 0 18px;
      background: #212b36;
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      transition: transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
    }

    .submit-btn:hover { transform: translateY(-1px); box-shadow: 0 14px 28px rgba(33, 43, 54, 0.18); background: #161c24; }
    .submit-btn:active { transform: translateY(0); }

    .login-note {
      display: none;
    }

    @media (max-width: 900px) {
      .login-stage {
        grid-template-columns: 1fr;
      }

      .login-hero {
        min-height: auto;
        padding: 88px 24px 32px;
      }

      .login-hero p {
        margin-bottom: 32px;
      }

      .login-art,
      .login-brand-row {
        display: none;
      }

      .login-panel {
        min-height: auto;
        padding: 32px 24px 56px;
      }

      .login-help {
        display: none;
      }
    }
  </style>
</head>
<body>
  <main class="login-stage">
    <div class="login-logo" aria-label="Minimal CRM">
      <svg width="36" height="24" viewBox="0 0 200 130" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M22 92L55 34C63 20 82 20 90 34L107 66L126 34C135 18 158 22 164 40L180 92" stroke="#00A76F" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="181" cy="94" r="10" fill="#00A76F"/>
        <path d="M22 92L55 34C63 20 82 20 90 34L107 66" stroke="#36E08B" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="login-help">
      <span>Need help?</span>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.43 12.98c.04-.32.07-.65.07-.98s-.02-.66-.07-.98l2.11-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.6-.22l-2.49 1a7.2 7.2 0 0 0-1.69-.98L14.5 2.42A.5.5 0 0 0 14 2h-4a.5.5 0 0 0-.5.42L9.12 5.07c-.61.24-1.18.56-1.69.98l-2.49-1a.5.5 0 0 0-.6.22l-2 3.46a.5.5 0 0 0 .12.64l2.11 1.65c-.04.32-.07.65-.07.98s.02.66.07.98l-2.11 1.65a.5.5 0 0 0-.12.64l2 3.46c.13.22.39.31.6.22l2.49-1c.51.4 1.08.74 1.69.98l.38 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.38-2.65c.61-.24 1.18-.56 1.69-.98l2.49 1c.22.08.48 0 .6-.22l2-3.46a.5.5 0 0 0-.12-.64l-2.11-1.65ZM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5Z"/></svg>
    </div>
    <section class="login-hero">
      <h1>Hi, Welcome back</h1>
      <p>More effectively with optimized workflows.</p>
      <div class="login-art" aria-hidden="true">
        <div class="browser-card"><i></i></div>
        <div class="image-card"></div>
        <div class="chart-phone"></div>
        <div class="note-card"></div>
        <div class="pie-disc"></div>
        <div class="pencil"></div>
      </div>
      <div class="login-brand-row" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
    </section>
    <section class="login-panel">
      <div class="login-form-shell">
        <h2>Sign in to your account</h2>
        <p class="login-register">Don’t have an account? <a href="#">Get started</a></p>
        <div class="login-info">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 17h2v-6h-2v6Zm1-8a1.25 1.25 0 1 0 0-2.5A1.25 1.25 0 0 0 12 9Zm0 13a10 10 0 1 1 0-20 10 10 0 0 1 0 20Z"/></svg>
          <span>Use your authorized CRM account credentials</span>
        </div>
        ${safeError ? `<div class="login-error">${safeError}</div>` : ''}
        <form method="POST" action="/login" class="login-form">
          <div class="field-wrap">
          <label class="field-label" for="username">Email address</label>
          <input id="username" class="field-input" type="text" name="username" autocomplete="username" value="${safeUsername}" required>
          </div>
          <div class="password-row"><a href="#">Forgot password?</a></div>
          <div class="field-wrap">
          <label class="field-label" for="password">Password</label>
          <input id="password" class="field-input" type="password" name="password" autocomplete="current-password" required>
          </div>
          <button class="submit-btn" type="submit">Sign in</button>
        </form>
        <p class="login-note">仅限授权成员访问。登录后会自动进入 CRM 工作台，并保持当前会话。</p>
      </div>
    </section>
  </main>
</body>
</html>`;
}
