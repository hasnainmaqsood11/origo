# Origo

Learn 193 muscles on a real 3D body: lessons, quizzes and daily review, in English and Urdu.
Next.js, three.js, Better Auth, Neon Postgres, Resend, hosted on Vercel.

## Run it
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in
3. `npm run db:migrate` (with `DATABASE_URL` set)
4. `npm run dev`

`npm test` checks the content, quiz questions, review schedule and progress merging.

## Where things are
| What | Where |
|---|---|
| Site name | `src/lib/site.ts` |
| Muscle facts, movements, Urdu | `data/*.txt` (rebuilt on every build) |
| 3D viewer | `src/viewer/BodyViewer.ts` |
| Quiz and review logic | `src/lib/study.ts` |
| Reset email | `src/lib/email.ts` |
| Database tables | `db/*.sql` |
| Model converter | `scripts/build-models.mjs` |

## Forgot-password email
Set `RESEND_API_KEY`. Until you verify a domain in Resend, mail can only go to your own Resend address.
After verifying, set `EMAIL_FROM`, for example `Origo <noreply@your-domain.com>`.

## Licence of the 3D models
`public/models` is adapted from Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D. Keep the credit on the About page and share changed models under the same licence.
