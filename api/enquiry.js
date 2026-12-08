// Vercel serverless function: receives the 60-second self-check and emails it to the practice.
// Email is sent through Resend (https://resend.com). Set these in Vercel → Project → Settings → Environment Variables:
//   RESEND_API_KEY   (required)  your Resend API key
//   ENQUIRY_FROM     (required)  a sender on a domain you verified in Resend, e.g. "Lipedema Surgery <enquiries@lipedemasurgeon.com>"
//   ENQUIRY_TO       (optional)  where enquiries go; defaults to info@shahplasticsurgerynyc.com
//                                (several addresses: separate them with commas)

const DEFAULT_TO = 'info@shahplasticsurgerynyc.com';

const QUESTIONS = [
  ['q1', 'Where they notice stubborn, symmetrical fullness'],
  ['q2', 'Painful or tender to the touch'],
  ['q3', 'Bruises easily there'],
  ['q4', 'Do these areas change with weight loss'],
  ['q5', 'When they first noticed it'],
  ['q6', 'Legs heavy or tired by end of day'],
  ['q7', 'Already tried'],
  ['q8', 'Has a doctor mentioned Lipedema'],
  ['q9', 'Preferred office'],
  ['q10', 'How soon they would like a consultation']
];
const METHODS = { phone: 'Phone call', text: 'Text message', email: 'Email' };
const TIMES = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

// Best-effort flood protection (per server instance).
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ ok: false, error: 'bad_request' });

  const c = body.contact || {};
  // Honeypot: real people never fill this hidden field. Pretend success so bots move on.
  if (clean(c.website, 200)) return res.status(200).json({ ok: true });

  const first = clean(c.first, 80);
  const last = clean(c.last, 80);
  const email = clean(c.email, 160);
  const phone = clean(c.phone, 40);
  const digits = phone.replace(/\D/g, '');
  const errors = [];
  if (!first) errors.push('first');
  if (!last) errors.push('last');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.push('email');
  if (digits.length < 7 || digits.length > 15) errors.push('phone');
  if (c.consent !== true) errors.push('consent');
  if (errors.length) return res.status(422).json({ ok: false, error: 'invalid', fields: errors });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ ok: false, error: 'too_many_requests' });

  const key = process.env.RESEND_API_KEY;
  const from = process.env.ENQUIRY_FROM;
  const to = (process.env.ENQUIRY_TO || DEFAULT_TO).split(',').map((s) => s.trim()).filter(Boolean);
  if (!key || !from) {
    console.error('Enquiry not sent: RESEND_API_KEY and ENQUIRY_FROM must be set in Vercel.');
    return res.status(500).json({ ok: false, error: 'not_configured' });
  }

  const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
  const rows = QUESTIONS.map(([id, label]) => {
    const a = answers[id];
    const val = Array.isArray(a) ? a.map((x) => clean(x, 80)).filter(Boolean).join(', ') : clean(a, 120);
    return [label, val || 'Skipped'];
  });
  const signs = Number.isFinite(+body.signs) ? Math.max(0, Math.min(6, Math.round(+body.signs))) : null;

  const details = [
    ['Name', first + ' ' + last],
    ['Email', email],
    ['Mobile', phone],
    ['Preferred contact', METHODS[c.method] || 'Phone call'],
    ['Best time', TIMES[c.time] || 'Morning'],
    ['Consent to be contacted', 'Yes']
  ];
  if (signs !== null) details.push(['Self-check result', signs + ' of 6 commonly reported signs']);

  const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' (New York time)';
  const tr = (k, v) => `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666;vertical-align:top;width:42%">${esc(k)}</td><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#111">${esc(v)}</td></tr>`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:640px">
<h2 style="margin:0 0 4px;font-size:20px">New consultation request</h2>
<p style="margin:0 0 18px;color:#666">From the 60-second self-check on lipedemasurgeon.com · ${esc(when)}</p>
<h3 style="margin:18px 0 6px;font-size:16px">Contact details</h3>
<table style="border-collapse:collapse;width:100%">${details.map(([k, v]) => tr(k, v)).join('')}</table>
<h3 style="margin:22px 0 6px;font-size:16px">Self-check answers</h3>
<table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => tr(k, v)).join('')}</table>
<p style="margin:20px 0 0;color:#888;font-size:13px">The self-check is educational and is not a diagnosis. Reply to this email to answer the patient directly.</p>
</div>`;
  const text = ['New consultation request — lipedemasurgeon.com', when, '', 'CONTACT DETAILS']
    .concat(details.map(([k, v]) => k + ': ' + v), ['', 'SELF-CHECK ANSWERS'], rows.map(([k, v]) => k + ': ' + v))
    .join('\n');

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to,
        reply_to: email,
        subject: 'New Lipedema consultation request: ' + first + ' ' + last,
        html,
        text
      })
    });
    if (!r.ok) {
      console.error('Resend error', r.status, await r.text().catch(() => ''));
      return res.status(502).json({ ok: false, error: 'send_failed' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Resend request failed', e);
    return res.status(502).json({ ok: false, error: 'send_failed' });
  }
};
