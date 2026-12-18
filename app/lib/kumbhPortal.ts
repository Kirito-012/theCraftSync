/**
 * Sending Kumbh applications from the website to the Kumbh portal, where they are reviewed and approved.
 * Used by the public form route, the admin "Send to portal" button and scripts/kumbh-sync-portal.ts.
 * Keep this file free of `@/` imports and Next-only APIs: the sync script runs it with plain Node.
 */

export type PortalResult = { refId: string; error: string }

/** What the portal returned when it already holds an application with this email (HTTP 409). */
export const DUPLICATE_REF = 'already-in-portal'

/**
 * POSTs one application to the portal. Never throws: a failure comes back as `error`.
 * HTTP 409 means the portal already has an application with this email, so it counts as synced:
 * refId is the portal's reference when its message names one, otherwise DUPLICATE_REF.
 */
export async function forwardToPortal(type: string, data: Record<string, unknown>, websiteId: string): Promise<PortalResult> {
	const base = process.env.KUMBH_PORTAL_URL
	const secret = process.env.PORTAL_INTAKE_SECRET
	if (!base || !secret) return { refId: '', error: 'KUMBH_PORTAL_URL or PORTAL_INTAKE_SECRET is not set' }
	try {
		const res = await fetch(`${base.replace(/\/$/, '')}/api/public/applications`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-portal-secret': secret },
			body: JSON.stringify({ type, data, websiteId }),
			signal: AbortSignal.timeout(8000),
		})
		const out = await res.json().catch(() => ({}))
		if (res.ok) return { refId: String(out.refId || ''), error: '' }
		if (res.status === 409) {
			const ref = /reference ([A-Za-z0-9-]+)/.exec(String(out.error || ''))?.[1]
			return { refId: ref || DUPLICATE_REF, error: '' }
		}
		const detail = out.errors ? ` ${JSON.stringify(out.errors)}` : ''
		return { refId: '', error: `Portal ${res.status}: ${String(out.error || 'rejected')}${detail}`.slice(0, 300) }
	} catch (e) {
		return { refId: '', error: `Portal unreachable: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300) }
	}
}

type Model = { updateOne: (filter: object, update: object) => PromiseLike<unknown> }
type SavedApplication = { _id: unknown; type: string; data?: Record<string, unknown> }

/** Sends one saved website record and stores the outcome on it (portalRefId on success, portalError on failure). */
export async function syncRecord(model: Model, doc: SavedApplication): Promise<PortalResult> {
	const sent = await forwardToPortal(doc.type, doc.data || {}, String(doc._id))
	await model.updateOne({ _id: doc._id }, { portalRefId: sent.refId, portalError: sent.error })
	return sent
}
