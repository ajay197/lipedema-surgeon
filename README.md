# lipedemasurgeon.com: Vercel deployment

This folder is the complete website, ready for Vercel. No build step is needed.

```
index.html          Landing page (pre-rendered, so it shows instantly and is readable by Google)
privacy.html        Privacy policy (served at /privacy)
assets/             Page scripts: self-check quiz, menu, FAQ, video modal
media/              Images and videos
api/enquiry.js      Serverless function that emails each self-check to the practice
fonts/              Self-hosted web fonts (no Google Fonts request)
vercel.json         Clean URLs, caching and security headers
robots.txt, sitemap.xml, favicon.svg
```

## 1. Deploy

**Option A: GitHub (recommended, easy to update later)**
1. Create a new GitHub repository and upload the contents of this folder (not the folder itself) to it.
2. In Vercel, click **Add New → Project**, import the repository.
3. Framework preset: **Other**. Leave Build Command and Output Directory empty. Click **Deploy**.

**Option B: Vercel CLI**
1. Install Node.js, then in this folder run `npx vercel` and follow the prompts.
2. Run `npx vercel --prod` to publish to production.

## 2. Make the self-check form send emails

The form posts to `/api/enquiry`, which sends the answers by email through **Resend** (free tier is enough).

1. Create an account at resend.com.
2. **Domains → Add domain** → `lipedemasurgeon.com`. Resend shows a few DNS records (DKIM / SPF).
   Add them where the domain's DNS is managed (see step 3), then click **Verify**.
3. **API Keys → Create API key** (sending access is enough). Copy it.
4. In Vercel → your project → **Settings → Environment Variables**, add:

| Name | Value |
|---|---|
| `RESEND_API_KEY` | the key from step 3 |
| `ENQUIRY_FROM` | `Lipedema Surgery <enquiries@lipedemasurgeon.com>` |
| `ENQUIRY_TO` | `info@shahplasticsurgerynyc.com` (optional, this is the default; separate several with commas) |

5. **Deployments → … → Redeploy** so the variables take effect.
6. Test the self-check on the live site. Each request arrives as an email with the contact details and all answers; replying goes straight to the patient.

Until these variables are set, the form shows "Your request wasn't sent … call 212-203-1020". It never pretends to succeed.

## 3. Connect the domain

1. In Vercel → project → **Settings → Domains**, add `lipedemasurgeon.com` and `www.lipedemasurgeon.com`.
2. Vercel shows the DNS records to create, typically an **A** record for `@` and a **CNAME** for `www`. Use the exact values Vercel shows.
3. Add them where the domain's DNS is currently managed. The domain's nameservers point to Bluehost
   (`ns1/ns2.bluehost.com`), so edit **Bluehost cPanel → Zone Editor**: replace the existing `@` A record and `www` record
   with Vercel's values. (Or set the nameservers in GoDaddy back to GoDaddy's defaults and add the records in GoDaddy DNS.)
4. Leave the MX records alone so the domain's email keeps working.
5. Vercel issues the SSL certificate automatically once DNS has updated (minutes to a few hours).

## Notes

- Tested before export: 11 screen widths from 320px phones to 1920px desktops (no sideways scrolling, no broken images),
  plus iPhone, Android, iPad and desktop profiles for the self-check, menu, FAQ, videos, keyboard use and reduced-motion settings.
- The form allows 5 requests per visitor every 10 minutes to stop spam floods.

- Symptom answers are health-related information. Confirm with the practice whether these enquiries must be handled under HIPAA;
  if so, use a HIPAA-eligible form/email service with a signed BAA instead of plain email.
- Media is cached for 30 days. If you replace an image or video, give the new file a new name.
