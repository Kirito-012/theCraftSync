
import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { promises as dns } from 'dns';
import { checkBusinessEmail } from '@/app/lib/emailPolicy';

export const runtime = 'nodejs';

const resend = new Resend(process.env.RESEND_API_KEY);

// Best-effort in-memory throttle (per server instance): 5 submissions / 10 min / IP
const hits = new Map<string, number[]>();
function throttled(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Trim, strip control characters, cap the length
const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '';

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u;
const DEFINITIVE_DNS_MISS = ['ENODATA', 'ENOTFOUND'];

// Does the email's domain actually accept mail? Only a definitive "no such domain / no records"
// blocks; timeouts and resolver hiccups never reject a real customer.
async function domainCanReceiveMail(domain: string): Promise<boolean> {
  const withTimeout = <T,>(p: Promise<T>) =>
    Promise.race([
      p,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), 3000)
      ),
    ]);
  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    if (mx.length > 0) return true;
  } catch (e) {
    if (!DEFINITIVE_DNS_MISS.includes((e as { code?: string })?.code ?? '')) return true;
  }
  try {
    const a = await withTimeout(dns.resolve4(domain)); // no MX: mail falls back to the A record
    return a.length > 0;
  } catch (e) {
    return !DEFINITIVE_DNS_MISS.includes((e as { code?: string })?.code ?? '');
  }
}

const fail = (error: string, field: string, status = 400) =>
  NextResponse.json({ error, field }, { status });

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return fail('Invalid submission', 'form');

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (throttled(ip)) return fail('Too many messages. Please try again in a few minutes.', 'form', 429);

    // Validate + normalise every field
    const name = clean(body.name, 80).replace(/\s+/g, ' '); // single line, so it is safe in the subject
    if (name.length < 2 || !NAME_RE.test(name)) return fail('Enter your name (letters only, at least 2 characters)', 'name');

    const emailCheck = checkBusinessEmail(body.email);
    if (!emailCheck.ok) return fail(emailCheck.message, 'email');
    const email = emailCheck.email;
    if (!(await domainCanReceiveMail(emailCheck.domain))) {
      return fail(`We couldn't find a mail server for ${emailCheck.domain}. Please check your company email address.`, 'email');
    }

    const message = clean(body.message, 4000);
    if (message.length < 10) return fail('Please provide more details (min 10 characters)', 'message');

    const company = clean(body.company, 120);
    const budget = clean(body.budget, 60);
    const services: string[] = Array.isArray(body.services)
      ? body.services.filter((s: unknown): s is string => typeof s === 'string').map((s: string) => clean(s, 60)).filter(Boolean).slice(0, 12)
      : [];

    // Everything interpolated into the email HTML below is escaped
    const safeName = esc(name);
    const safeEmail = esc(email);
    const safeCompany = esc(company);
    const safeBudget = esc(budget);
    const safeServices = services.map(esc).join(', ');
    const safeMessage = esc(message).replace(/\n/g, '<br>');

    const data = await resend.emails.send({
      from: 'TheCraftSync Contact <onboarding@resend.dev>', // Or a configured domain if available
      to: ['manikbansal@thecraftsync.com'],
      subject: `New Project Inquiry from ${name}`,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>New Project Inquiry</title>
          </head>
          <body style="background-color: #f4f4f5; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; margin: 0; padding: 0;">
            <div style="max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
              <!-- Header -->
              <div style="background-color: #000000; padding: 40px 30px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 300; letter-spacing: 2px;">THECRAFTSYNC</h1>
                <p style="color: #888888; font-size: 12px; margin-top: 10px; text-transform: uppercase; letter-spacing: 1px;">New Project Inquiry</p>
              </div>

              <!-- Content -->
              <div style="padding: 40px 30px;">
                <h2 style="color: #111111; font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 30px;">You received a new inquiry</h2>
                
                <!-- Client Details Grid -->
                <table style="width: 100%; border-spacing: 0; margin-bottom: 30px;">
                  <tr>
                    <td style="width: 50%; padding-right: 15px; vertical-align: top; padding-bottom: 20px;">
                      <p style="color: #888888; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px;">NAME</p>
                      <p style="color: #111111; font-size: 16px; font-weight: 500; margin: 0;">${safeName}</p>
                    </td>
                    <td style="width: 50%; padding-left: 15px; vertical-align: top; padding-bottom: 20px;">
                      <p style="color: #888888; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px;">EMAIL</p>
                      <p style="color: #111111; font-size: 16px; font-weight: 500; margin: 0;">
                        <a href="mailto:${safeEmail}" style="color: #111111; text-decoration: none; border-bottom: 1px solid #ddd;">${safeEmail}</a>
                      </p>
                    </td>
                  </tr>
                  <tr>
                   <td style="width: 50%; padding-right: 15px; vertical-align: top;">
                      <p style="color: #888888; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px;">COMPANY</p>
                      <p style="color: #111111; font-size: 16px; font-weight: 500; margin: 0;">${safeCompany || 'N/A'}</p>
                    </td>
                    <td style="width: 50%; padding-left: 15px; vertical-align: top;">
                      <p style="color: #888888; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px;">BUDGET</p>
                      <p style="color: #111111; font-size: 16px; font-weight: 500; margin: 0;">${safeBudget || 'N/A'}</p>
                    </td>
                  </tr>
                </table>

                <!-- Services Section -->
                <div style="margin-bottom: 30px;">
                  <p style="color: #888888; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 10px;">INTERESTED IN</p>
                  <div style="background-color: #f9f9fa; padding: 15px; border-radius: 4px; border: 1px solid #eeeeee;">
                    <p style="color: #333333; font-size: 14px; margin: 0; font-weight: 500;">
                      ${safeServices || 'No specific services selected'}
                    </p>
                  </div>
                </div>

                <!-- Message Section -->
                <div style="margin-bottom: 30px;">
                  <p style="color: #888888; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 10px;">PROJECT DETAILS</p>
                  <div style="background-color: #f9f9fa; border-left: 4px solid #000000; padding: 20px; border-radius: 4px;">
                    <p style="color: #333333; font-size: 16px; line-height: 1.6; margin: 0;">${safeMessage}</p>
                  </div>
                </div>

                <!-- Timestamp -->
                <div style="margin-top: 40px; padding-top: 30px; border-top: 1px solid #f0f0f0;">
                  <p style="color: #999999; font-size: 13px; margin: 0; font-style: italic;">
                    Captured via TheCraftSync Contact Form • ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                </div>
              </div>

              <!-- Footer -->
              <div style="background-color: #f9f9fa; padding: 25px; text-align: center; border-top: 1px solid #eaeaea;">
                <p style="color: #aaaaaa; font-size: 12px; margin: 0;">
                  &copy; ${new Date().getFullYear()} TheCraftSync. All rights reserved.
                </p>
              </div>
            </div>
          </body>
        </html>
      `,
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Error sending email:', error);
    return NextResponse.json(
      { error: 'Failed to send email' },
      { status: 500 }
    );
  }
}
