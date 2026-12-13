import type { APIContext } from 'astro';
import { resetRateLimit } from '@/lib/rate-limit';

const keys = vi.hoisted(() => ({
  RESEND_API_KEY: undefined as string | undefined,
  RESEND_FROM: undefined as string | undefined,
  CONTACT_TO: undefined as string | undefined,
  TURNSTILE_SECRET_KEY: undefined as string | undefined,
}));
const sendContactEmails = vi.hoisted(() => vi.fn());
const verifyTurnstile = vi.hoisted(() => vi.fn());

vi.mock('astro:env/server', () => ({
  get RESEND_API_KEY() { return keys.RESEND_API_KEY; },
  get RESEND_FROM() { return keys.RESEND_FROM; },
  get CONTACT_TO() { return keys.CONTACT_TO; },
  get TURNSTILE_SECRET_KEY() { return keys.TURNSTILE_SECRET_KEY; },
}));
vi.mock('@/lib/mail', () => ({ sendContactEmails }));
vi.mock('@/lib/turnstile', () => ({ verifyTurnstile }));

import { POST } from '@/pages/api/contact';

async function submit(): Promise<Response> {
  const request = new Request('http://localhost/api/contact', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      firstName: 'Maria',
      lastName: 'Muster',
      email: 'maria@example.com',
      projectType: 'website',
      message: 'Wir brauchen eine neue Website für unser Unternehmen in Köln.',
      consent: true,
      turnstileToken: 'token',
    }),
  });
  return (await POST({ request, clientAddress: '127.0.0.1' } as APIContext)) as Response;
}

describe('POST /api/contact', () => {
  beforeEach(() => {
    resetRateLimit();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    keys.RESEND_API_KEY = 'resend-test';
    keys.TURNSTILE_SECRET_KEY = 'turnstile-test';
    sendContactEmails.mockReset().mockResolvedValue({ sent: true, dryRun: false });
    verifyTurnstile.mockReset().mockResolvedValue({ ok: true, skipped: false });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(['RESEND_API_KEY', 'TURNSTILE_SECRET_KEY'] as const)('rejects with 503 in production when %s is missing', async (key) => {
    vi.stubEnv('PROD', true);
    keys[key] = undefined;
    const res = await submit();
    expect(res.status).toBe(503);
    expect((await res.json()).ok).toBe(false);
    expect(sendContactEmails).not.toHaveBeenCalled();
  });

  it('sends in production when both keys are set', async () => {
    vi.stubEnv('PROD', true);
    const res = await submit();
    expect(res.status).toBe(200);
    expect(verifyTurnstile).toHaveBeenCalledWith('token', 'turnstile-test', '127.0.0.1');
    expect(sendContactEmails).toHaveBeenCalledWith(expect.objectContaining({ email: 'maria@example.com' }), expect.objectContaining({ RESEND_API_KEY: 'resend-test' }));
  });

  it('still allows the dry run outside production', async () => {
    vi.stubEnv('PROD', false);
    keys.RESEND_API_KEY = undefined;
    keys.TURNSTILE_SECRET_KEY = undefined;
    sendContactEmails.mockResolvedValue({ sent: false, dryRun: true });
    const res = await submit();
    expect(await res.json()).toEqual({ ok: true, dryRun: true });
  });
});
