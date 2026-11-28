/* ============================================================
 * SMTP 邮件配置与发送
 *
 * 配置存在 app_config 表（整站级），由管理员在管理面板维护：
 *   smtp.host / smtp.port / smtp.secure(starttls|ssl|none)
 *   smtp.user / smtp.pass / smtp.from / smtp.fromName
 *
 * 密码只保存在服务端，任何接口都不会把它下发（只回报 hasPass）。
 * 目前用于「发送测试邮件」验证配置；后续需要系统通知邮件时直接复用 sendMail()。
 * ============================================================ */
import nodemailer, { type Transporter } from 'nodemailer';
import { get, set } from './appconfig';

export type SmtpSecure = 'starttls' | 'ssl' | 'none';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: SmtpSecure;
  user: string;
  pass: string;
  from: string;
  fromName: string;
}

const K = {
  host: 'smtp.host',
  port: 'smtp.port',
  secure: 'smtp.secure',
  user: 'smtp.user',
  pass: 'smtp.pass',
  from: 'smtp.from',
  fromName: 'smtp.fromName'
} as const;

export function readConfig(): SmtpConfig {
  const port = parseInt(get(K.port), 10);
  const secure = get(K.secure);
  return {
    host: get(K.host),
    port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 587,
    secure: secure === 'ssl' || secure === 'none' ? secure : 'starttls',
    user: get(K.user),
    pass: get(K.pass),
    from: get(K.from),
    fromName: get(K.fromName) || 'CircleChat'
  };
}

/** 有服务器地址和发件人地址就算可发信（用户名/密码可选） */
export function isConfigured(c: SmtpConfig = readConfig()): boolean {
  return !!(c.host && c.from);
}

/** 保存配置；空字符串会删除对应键（密码留空由调用方决定是否保留旧值） */
export function writeConfig(c: SmtpConfig): void {
  set(K.host, c.host);
  set(K.port, String(c.port));
  set(K.secure, c.secure);
  set(K.user, c.user);
  set(K.pass, c.pass);
  set(K.from, c.from);
  set(K.fromName, c.fromName);
}

export function clearConfig(): void {
  for (const key of Object.values(K)) set(key, '');
}

export type MailErrorCode =
  | 'not_configured'
  | 'auth'
  | 'connect'
  | 'timeout'
  | 'tls'
  | 'mail'
  | 'message'
  | 'unknown';

export class MailError extends Error {
  code: MailErrorCode;

  constructor(code: MailErrorCode, message?: string) {
    super(message || code);
    this.name = 'MailError';
    this.code = code;
  }
}

function errText(e: unknown): string {
  return String((e as { message?: string })?.message || '');
}

/** nodemailer 的底层错误码 → 我们自己的分类（前端按分类出文案） */
function mapError(e: unknown): MailError {
  const code = String((e as { code?: string })?.code || '').toUpperCase();
  if (code === 'EAUTH' || code === 'EAUTHTIMEOUT') return new MailError('auth', errText(e));
  if (
    code === 'ECONNECTION' ||
    code === 'ESOCKET' ||
    code === 'EDNS' ||
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH'
  ) {
    return new MailError('connect', errText(e));
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNTIMEOUT' || code === 'ESOCKETTIMEOUT') {
    return new MailError('timeout', errText(e));
  }
  if (
    code === 'ETLS' ||
    code === 'EPROTO' ||
    code.startsWith('ERR_TLS') ||
    code.indexOf('CERT') !== -1 ||
    code.indexOf('SELF_SIGNED') !== -1
  ) {
    return new MailError('tls', errText(e));
  }
  if (code === 'EENVELOPE') return new MailError('mail', errText(e));
  if (code === 'EMESSAGE') return new MailError('message', errText(e));
  return new MailError('unknown', errText(e));
}

function createTransport(c: SmtpConfig): Transporter {
  // 允许管理员填 [::1] 这种带方括号的 IPv6；net.connect 只认裸地址
  const host = c.host.replace(/^\[|\]$/g, '');
  // IPv4 / IPv6 字面量不能作为 TLS SNI servername，跳过以免握手告警/失败
  const isIp = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':');
  return nodemailer.createTransport({
    host,
    port: c.port,
    secure: c.secure === 'ssl',
    requireTLS: c.secure === 'starttls',
    ignoreTLS: c.secure === 'none',
    auth: c.user ? { user: c.user, pass: c.pass } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    tls: isIp ? { rejectUnauthorized: true } : { rejectUnauthorized: true, servername: host }
  });
}

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** 用当前 SMTP 配置发一封邮件；失败抛 MailError（不把原始堆栈/凭据带出去） */
export async function sendMail(o: SendMailOptions): Promise<void> {
  const c = readConfig();
  if (!isConfigured(c)) throw new MailError('not_configured');
  const transport = createTransport(c);
  try {
    await transport.sendMail({
      from: { name: c.fromName, address: c.from },
      to: o.to,
      subject: o.subject,
      text: o.text,
      html: o.html
    });
  } catch (e) {
    throw mapError(e);
  } finally {
    try {
      transport.close();
    } catch {
      /* 关闭失败不影响本次发送结果 */
    }
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string;
  });
}

type TestLang = 'zh' | 'en' | 'ja';

const TEST: Record<
  TestLang,
  { subject: string; text: (host: string, from: string, time: string) => string; html: (host: string, from: string, time: string) => string }
> = {
  zh: {
    subject: '[CircleChat] SMTP 测试邮件',
    text: (host, from, time) =>
      '这是一封来自 CircleChat 的测试邮件。\n\n' +
      `SMTP 服务器：${host}\n发件人：${from}\n时间：${time}\n\n` +
      '收到这封邮件说明 SMTP 配置可用。',
    html: (host, from, time) =>
      '<div style="font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;line-height:1.6;color:#222">' +
      '<h2 style="font-size:16px;margin:0 0 10px">CircleChat SMTP 测试邮件</h2>' +
      '<p>这是一封来自 CircleChat 的测试邮件。</p>' +
      `<p>SMTP 服务器：<b>${esc(host)}</b><br>发件人：${esc(from)}<br>时间：${esc(time)}</p>` +
      '<p style="color:#666">收到这封邮件说明 SMTP 配置可用。</p></div>'
  },
  en: {
    subject: '[CircleChat] SMTP test email',
    text: (host, from, time) =>
      'This is a test email from CircleChat.\n\n' +
      `SMTP server: ${host}\nFrom: ${from}\nTime: ${time}\n\n` +
      'If you received this, the SMTP configuration works.',
    html: (host, from, time) =>
      '<div style="font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;line-height:1.6;color:#222">' +
      '<h2 style="font-size:16px;margin:0 0 10px">CircleChat SMTP test email</h2>' +
      '<p>This is a test email from CircleChat.</p>' +
      `<p>SMTP server: <b>${esc(host)}</b><br>From: ${esc(from)}<br>Time: ${esc(time)}</p>` +
      '<p style="color:#666">If you received this, the SMTP configuration works.</p></div>'
  },
  ja: {
    subject: '[CircleChat] SMTP テストメール',
    text: (host, from, time) =>
      'これは CircleChat からのテストメールです。\n\n' +
      `SMTP サーバー：${host}\n送信元：${from}\n時刻：${time}\n\n` +
      'このメールが届けば SMTP 設定は利用可能です。',
    html: (host, from, time) =>
      '<div style="font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;line-height:1.6;color:#222">' +
      '<h2 style="font-size:16px;margin:0 0 10px">CircleChat SMTP テストメール</h2>' +
      '<p>これは CircleChat からのテストメールです。</p>' +
      `<p>SMTP サーバー：<b>${esc(host)}</b><br>送信元：${esc(from)}<br>時刻：${esc(time)}</p>` +
      '<p style="color:#666">このメールが届けば SMTP 設定は利用可能です。</p></div>'
  }
};

/** 发送测试邮件；lang 用于让邮件正文跟随管理页当前语言 */
export async function sendTest(to: string, lang: string): Promise<void> {
  const l: TestLang = lang === 'en' || lang === 'ja' ? lang : 'zh';
  const c = readConfig();
  const t = TEST[l];
  const time = new Date().toISOString();
  await sendMail({
    to,
    subject: t.subject,
    text: t.text(c.host, c.from, time),
    html: t.html(c.host, c.from, time)
  });
}
