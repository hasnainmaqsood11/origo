# Origo: design and plan (23 December 2026)

**What it is.** A website for medical and physiotherapy students to learn every muscle on a real 3D body, then keep it with daily review. "Origo" is Latin for *origin*; the name lives in `src/lib/site.ts` and is easy to change.

**Decided by the owner:** new brand, own system; Vercel hosting; Neon database; Resend for forgot-password email.

**Builder's calls:** Next.js, three.js, Better Auth (email + password). Z-Anatomy body (CC BY-SA 4.0). Accounts moved into version 1 because password reset needs them.

**Approaches considered**
1. *Next.js on Vercel with our own auth tables in Neon* (chosen): one codebase, own data, Resend plugs straight in.
2. *Hosted auth service:* quicker, but user data lives elsewhere and reset emails are not ours.
3. *Static site with browser-only progress:* cheapest, but no accounts.

**Goals:** real origin/insertion areas light up; quizzes and lessons work with no 3D; guests can use everything; English and Urdu. **Not in version 1:** nerves and vessels in 3D, leaderboard, classes, joint movement animation. **Would be a failure:** copying ANATOMIQ's name, text, art or code; a button that does not work.

**Look.** Surgical-drape green, because it is the complement of muscle red. Origin red and insertion blue follow the textbook convention. One typeface, Archivo, whose width axis lets muscle names contract and stretch.

**Plan.** (1) convert models (2) content + tests (3) viewer and home (4) study tools + tests (5) accounts, sync, reset + tests (6) browser checks, deploy.
