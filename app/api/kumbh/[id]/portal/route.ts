import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import connectDB from '@/app/config/database'
import KumbhApplication from '@/app/models/KumbhApplication'
import { isAuthenticated, isAdmin } from '@/app/utils/auth'
import { syncRecord } from '@/app/lib/kumbhPortal'

type Ctx = { params: Promise<{ id: string }> }

// Per-admin throttle (per server instance): the portal takes only 30 intake requests / 10 min from one IP,
// so a stuck or scripted button must not use that up. 10 sends / minute is plenty for manual retries.
const sends = new Map<string, number[]>()
function throttled(key: string) {
	const now = Date.now()
	const recent = (sends.get(key) || []).filter((t) => now - t < 60_000)
	recent.push(now)
	sends.set(key, recent)
	return recent.length > 10
}

// Admin: send one application to the Kumbh portal again (it never reached it, or forwarding failed)
export async function POST(req: NextRequest, { params }: Ctx) {
	const { id } = await params
	const user = await isAuthenticated(req)
	if (!user || !isAdmin(user)) {
		return NextResponse.json({ success: false, message: 'Access denied! Admin privileges required.' }, { status: 403 })
	}
	if (throttled(String(user._id))) {
		return NextResponse.json({ success: false, message: 'Too many sends. Wait a minute and try again.' }, { status: 429 })
	}
	if (!mongoose.Types.ObjectId.isValid(id)) {
		return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
	}
	try {
		await connectDB()
		const doc = await KumbhApplication.findById(id).lean<{ _id: unknown; type: string; data?: Record<string, unknown>; portalRefId?: string }>()
		if (!doc) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
		if (doc.portalRefId) {
			return NextResponse.json({ success: false, message: `Already in the portal (${doc.portalRefId})` }, { status: 409 })
		}
		const sent = await syncRecord(KumbhApplication, doc)
		const fresh = await KumbhApplication.findById(id).lean()
		if (sent.error) {
			return NextResponse.json({ success: false, message: sent.error, data: fresh }, { status: 502 })
		}
		return NextResponse.json({ success: true, data: fresh })
	} catch (error) {
		console.error('Kumbh portal resend error:', error)
		return NextResponse.json({ success: false, message: 'Could not send to the portal' }, { status: 500 })
	}
}
