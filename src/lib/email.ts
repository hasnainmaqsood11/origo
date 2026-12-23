import { Resend } from 'resend';
import { SITE } from './site';
export const emailReady = () => !!process.env.RESEND_API_KEY;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export function resetEmail(name: string, url: string) {
  const text = `Hello ${name},\n\nSomeone asked to reset the password for your ${SITE.name} account. Choose a new one here:\n\n${url}\n\nThe link works once and expires in one hour. If this wasn't you, ignore this email and your password stays the same.\n`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#cfe0d8;font-family:Archivo,Helvetica,Arial,sans-serif;color:#0f2f29"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px"><table role="presentation" width="100%" style="max-width:480px;background:#f3f7f4;border-top:6px solid #9c2a23" cellpadding="0" cellspacing="0"><tr><td style="padding:32px"><p style="margin:0 0 24px;font-size:20px;font-weight:700">${SITE.name}</p><h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">Choose a new password</h1><p style="margin:0 0 24px;font-size:16px;line-height:1.5">Hello ${esc(name)}, someone asked to reset the password for your account.</p><p style="margin:0 0 24px"><a href="${esc(url)}" style="display:inline-block;background:#0f2f29;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:14px 22px">Choose a new password</a></p><p style="margin:0 0 12px;font-size:14px;line-height:1.5">The link works once and expires in one hour. If this wasn't you, ignore this email and your password stays the same.</p><p style="margin:0;font-size:12px;line-height:1.5;word-break:break-all;color:#3f5f57">${esc(url)}</p></td></tr></table></td></tr></table></body></html>`;
  return { subject: `Reset your ${SITE.name} password`, text, html };
}
export async function sendReset(to: string, name: string, url: string) {
  const mail = resetEmail(name, url);
  if (!emailReady()) { if (process.env.NODE_ENV !== 'production' || process.env.ORIGO_LOG_EMAIL === '1') console.info(`[email] to=${to} reset=${url}`); else console.error('[email] RESEND_API_KEY is not set; reset email not sent'); return; }
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM || `${SITE.name} <onboarding@resend.dev>`, to, ...mail });
  if (error) console.error('[email] Resend refused the reset email:', error.name, error.message);
}
