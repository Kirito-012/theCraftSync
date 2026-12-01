// Business-email policy for the public contact form.
// Pure TypeScript (no Node APIs) so the browser and the API route share the same rules.

export type EmailCheck =
	| { ok: true; email: string; domain: string }
	| { ok: false; reason: 'empty' | 'format' | 'free' | 'disposable'; message: string }

// Personal / consumer mailbox providers. Mail from these is not an "official company" address.
const FREE_DOMAINS = new Set([
	'gmail.com', 'googlemail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'aim.com',
	'mail.com', 'email.com', 'inbox.com', 'usa.com', 'myself.com', 'writeme.com', 'post.com',
	'rediffmail.com', 'rediff.com', 'sify.com', 'indiatimes.com', 'in.com',
	'protonmail.com', 'proton.me', 'pm.me', 'tutanota.com', 'tutanota.de', 'tuta.io', 'tuta.com',
	'hushmail.com', 'zohomail.com', 'zohomail.in', 'ymail.com', 'rocketmail.com', 'msn.com',
	'web.de', 't-online.de', 'libero.it', 'orange.fr', 'wanadoo.fr', 'free.fr', 'laposte.net',
	'bigpond.com', 'sbcglobal.net', 'att.net', 'comcast.net', 'verizon.net', 'cox.net',
	'btinternet.com', 'sky.com', 'virginmedia.com', 'ntlworld.com',
	'qq.com', '163.com', '126.com', 'sina.com', 'naver.com', 'daum.net', 'hanmail.net', 'mail.ru',
])

// Provider families that exist under many country domains (yahoo.in, outlook.co.uk, gmx.net ...)
const FREE_FAMILIES: RegExp[] = [
	/^(?:[a-z0-9-]+\.)?yahoo\.[a-z.]{2,}$/,
	/^(?:[a-z0-9-]+\.)?hotmail\.[a-z.]{2,}$/,
	/^outlook\.[a-z.]{2,}$/,
	/^live\.[a-z.]{2,}$/,
	/^gmx\.[a-z.]{2,}$/,
	/^yandex\.[a-z.]{2,}$/,
	/^(?:[a-z0-9-]+\.)?googlemail\.[a-z.]{2,}$/,
]

// Throwaway-inbox services
const DISPOSABLE_DOMAINS = new Set([
	'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com',
	'sharklasers.com', 'grr.la', 'pokemail.net', 'spam4.me', '10minutemail.com', '10minutemail.net',
	'20minutemail.com', 'temp-mail.org', 'tempmail.com', 'tempmail.net', 'temp-mail.io', 'tempmailo.com',
	'tempail.com', 'yopmail.com', 'yopmail.net', 'yopmail.fr', 'trashmail.com', 'trashmail.net',
	'trash-mail.com', 'getnada.com', 'nada.email', 'maildrop.cc', 'mailnesia.com', 'mailcatch.com',
	'throwawaymail.com', 'dispostable.com', 'fakeinbox.com', 'fakemail.net', 'mintemail.com',
	'mohmal.com', 'emailondeck.com', 'moakt.com', 'discard.email', 'burnermail.io', 'spamgourmet.com',
	'mytemp.email', 'tmpmail.org', 'tmpmail.net', 'tempinbox.com', 'inboxkitten.com', 'mail.tm',
	'harakirimail.com', 'getairmail.com', 'dropmail.me', 'emailfake.com', 'crazymailing.com',
	'33mail.com', 'anonaddy.com', 'simplelogin.com',
])
const DISPOSABLE_HINTS = /(temp-?mail|trash-?mail|guerrilla|10-?minute|mailinator|yopmail|throwaway|disposable|burner|fakeinbox|spamgourmet)/

export function isFreeEmailDomain(domain: string): boolean {
	const d = domain.toLowerCase()
	return FREE_DOMAINS.has(d) || FREE_FAMILIES.some((re) => re.test(d))
}

export function isDisposableEmailDomain(domain: string): boolean {
	const d = domain.toLowerCase()
	return DISPOSABLE_DOMAINS.has(d) || DISPOSABLE_HINTS.test(d)
}

const LOCAL_RE = /^[a-z0-9](?:[a-z0-9._%+'-]{0,62}[a-z0-9])?$/i
const DOMAIN_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i

export const BUSINESS_EMAIL_MESSAGE =
	'Please use your official company email address. Personal emails (Gmail, Yahoo, Outlook, etc.) are not accepted.'

/** Strict format check plus the business-email rule. Returns the normalised address on success. */
export function checkBusinessEmail(input: unknown): EmailCheck {
	const raw = typeof input === 'string' ? input.trim().toLowerCase() : ''
	if (!raw) return { ok: false, reason: 'empty', message: 'Email is required' }

	const bad = (message = 'Enter a valid email address, e.g. name@yourcompany.com'): EmailCheck => ({
		ok: false,
		reason: 'format',
		message,
	})

	if (raw.length > 254 || /\s/.test(raw)) return bad()
	const parts = raw.split('@')
	if (parts.length !== 2) return bad()
	const [local, domain] = parts
	if (!LOCAL_RE.test(local) || local.includes('..')) return bad()
	if (!DOMAIN_RE.test(domain) || domain.includes('..')) return bad()

	if (isDisposableEmailDomain(domain)) {
		return { ok: false, reason: 'disposable', message: 'Temporary or disposable email addresses are not accepted. Please use your company email.' }
	}
	if (isFreeEmailDomain(domain)) {
		return { ok: false, reason: 'free', message: BUSINESS_EMAIL_MESSAGE }
	}
	return { ok: true, email: raw, domain }
}
