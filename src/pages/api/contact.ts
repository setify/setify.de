export const prerender = false;

import type { APIRoute } from 'astro';
import { CONTACT_TO, RESEND_API_KEY, RESEND_FROM, TURNSTILE_SECRET_KEY } from 'astro:env/server';
import { parseContactInput, formDataToObject } from '@/lib/contact-schema';
import { sendContactEmails } from '@/lib/mail';
import { verifyTurnstile } from '@/lib/turnstile';
import { checkRateLimit } from '@/lib/rate-limit';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

function wantsJson(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  const type = request.headers.get('content-type') ?? '';
  return accept.includes('application/json') || type.includes('application/json');
}

function redirect(path: string): Response {
  return new Response(null, { status: 303, headers: { location: path } });
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const asJson = wantsJson(request);
  // Hinter dem Reverse Proxy (Traefik in Coolify) ist clientAddress die Proxy-IP,
  // daher zuerst die vom Proxy gesetzten Header auswerten.
  let ip = request.headers.get('x-real-ip')?.trim() || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (ip === 'unknown') {
    try {
      ip = clientAddress || ip;
    } catch {
      /* clientAddress unavailable in this environment */
    }
  }

  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return asJson ? json({ ok: false, message: 'Zu viele Anfragen. Bitte versuche es in ein paar Minuten erneut.' }, 429) : redirect('/?error=rate#kontakt');
  }

  let raw: Record<string, unknown>;
  try {
    const type = request.headers.get('content-type') ?? '';
    raw = type.includes('application/json') ? ((await request.json()) as Record<string, unknown>) : formDataToObject(await request.formData());
  } catch {
    return asJson ? json({ ok: false, message: 'Ungültige Anfrage.' }, 400) : redirect('/?error=1#kontakt');
  }

  const parsed = parseContactInput(raw);
  if (!parsed.ok) {
    return asJson ? json({ ok: false, fieldErrors: parsed.fieldErrors }, 400) : redirect('/?error=1#kontakt');
  }
  if (parsed.honeypot) {
    return asJson ? json({ ok: true }) : redirect('/?sent=1#kontakt');
  }

  // In Produktion nie ohne Spam-Prüfung annehmen und nie Erfolg melden, wenn keine Mail rausgeht.
  // Dry-Run und übersprungene Prüfung gibt es nur in der Entwicklung.
  if (import.meta.env.PROD && (!RESEND_API_KEY || !TURNSTILE_SECRET_KEY)) {
    console.error('[contact] RESEND_API_KEY oder TURNSTILE_SECRET_KEY fehlt, Anfrage abgelehnt');
    return asJson ? json({ ok: false, message: 'Das Formular ist gerade nicht verfügbar. Bitte schreib uns direkt an mail@setify.de.' }, 503) : redirect('/?error=1#kontakt');
  }

  const turnstile = await verifyTurnstile(parsed.data.turnstileToken, TURNSTILE_SECRET_KEY, ip);
  if (!turnstile.ok) {
    return asJson ? json({ ok: false, message: 'Die Spam-Prüfung ist fehlgeschlagen. Bitte lade die Seite neu und versuche es erneut.' }, 400) : redirect('/?error=1#kontakt');
  }

  try {
    const result = await sendContactEmails(parsed.data, { RESEND_API_KEY, RESEND_FROM, CONTACT_TO });
    return asJson ? json({ ok: true, dryRun: result.dryRun }) : redirect('/?sent=1#kontakt');
  } catch (err) {
    console.error('[contact] send failed', err);
    return asJson ? json({ ok: false, message: 'Versand fehlgeschlagen. Bitte schreib uns direkt an mail@setify.de.' }, 502) : redirect('/?error=1#kontakt');
  }
};
