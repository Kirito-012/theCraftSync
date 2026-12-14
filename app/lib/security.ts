// Small shared helpers for the public API routes.

/** Escape text before putting it inside an HTML email. */
export const escapeHtml = (s: unknown): string =>
	String(s ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')

/** Escape and keep line breaks, for multi-line messages. */
export const escapeMultiline = (s: unknown): string => escapeHtml(s).replace(/\r?\n/g, '<br>')

/** Client IP as set by the host / proxy. */
export function clientIp(req: Request): string {
	return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

const buckets = new Map<string, number[]>()

/**
 * In-memory sliding-window limiter (per server instance, so best-effort on serverless).
 * Returns true when the caller is over the limit.
 */
export function rateLimited(key: string, limit: number, windowMs: number): boolean {
	const now = Date.now()
	const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs)
	recent.push(now)
	buckets.set(key, recent)
	// Keep the map from growing forever
	if (buckets.size > 5000) {
		for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k)
	}
	return recent.length > limit
}

export const tooMany = (message = 'Too many requests. Please try again in a few minutes.') =>
	Response.json({ success: false, message }, { status: 429 })
