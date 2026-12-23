import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { waitUntil } from '@vercel/functions';
import { db } from './db';
import { sendReset } from './email';
import { SITE } from './site';
const vercel = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map(h => `https://${h}`);
export const auth = betterAuth({
  appName: SITE.name, database: db, baseURL: process.env.BETTER_AUTH_URL || SITE.url, secret: process.env.BETTER_AUTH_SECRET, trustedOrigins: vercel,
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, revokeSessionsOnPasswordReset: true, resetPasswordTokenExpiresIn: 3600, sendResetPassword: ({ user, url }) => sendReset(user.email, user.name, url) },
  user: { deleteUser: { enabled: true } },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  rateLimit: { enabled: process.env.NODE_ENV === 'production', storage: 'database', window: 60, max: 100, customRules: { '/request-password-reset': { window: 900, max: 5 }, '/sign-in/email': { window: 60, max: 8 }, '/sign-up/email': { window: 900, max: 10 }, '/reset-password': { window: 900, max: 10 } } },
  advanced: process.env.VERCEL ? { backgroundTasks: { handler: waitUntil } } : undefined,
  plugins: [nextCookies()],
});
