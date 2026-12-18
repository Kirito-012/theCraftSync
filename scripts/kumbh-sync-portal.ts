/**
 * Sends Kumbh applications that never reached the Kumbh portal: the ones saved before forwarding existed and
 * the ones whose forwarding failed (every KumbhApplication with an empty portalRefId).
 *
 *   node scripts/kumbh-sync-portal.ts               dry run: lists what would be sent, changes nothing
 *   node scripts/kumbh-sync-portal.ts --send        sends them, oldest first, and records the result on each
 *   node scripts/kumbh-sync-portal.ts --send --limit 5
 *
 * Reads MONGODB_URI, KUMBH_PORTAL_URL and PORTAL_INTAKE_SECRET from the environment, then from .env
 * (variables already set win). The portal answers 409 when it already has that email: that counts as synced.
 * The portal accepts 30 intake requests per 10 minutes from one IP; on 429 the script stops, so run it again later.
 * Needs Node 22.18+ (runs TypeScript directly).
 */
import fs from 'node:fs'
import mongoose from 'mongoose'
import KumbhApplication from '../app/models/KumbhApplication.js'
import { syncRecord } from '../app/lib/kumbhPortal.ts'

const args = process.argv.slice(2)
const send = args.includes('--send')
const limitAt = args.indexOf('--limit')
const limit = limitAt >= 0 ? Number(args[limitAt + 1]) : 0
if (limitAt >= 0 && !(limit > 0)) {
	console.error('--limit needs a positive number')
	process.exit(1)
}

if (fs.existsSync('.env')) process.loadEnvFile('.env')
const uri = process.env.MONGODB_URI
if (!uri) {
	console.error('MONGODB_URI is not set')
	process.exit(1)
}

type Row = { _id: unknown; type: string; email: string; name: string; data?: Record<string, unknown>; portalError?: string; createdAt: Date }

async function main() {
	await mongoose.connect(uri as string, { bufferCommands: false })
	try {
		const query = KumbhApplication.find({ $or: [{ portalRefId: { $exists: false } }, { portalRefId: '' }] })
			.sort({ createdAt: 1 })
			.lean<Row[]>()
		const rows = limit ? await query.limit(limit) : await query
		console.log(`Database: ${mongoose.connection.name}`)
		console.log(`Portal:   ${process.env.KUMBH_PORTAL_URL || '(KUMBH_PORTAL_URL not set)'}`)
		console.log(`${rows.length} application(s) not in the portal${limit ? ` (limit ${limit})` : ''}:\n`)
		for (const r of rows) {
			const why = r.portalError ? `failed: ${r.portalError}` : 'never sent'
			console.log(`  ${String(r._id)}  ${r.type.padEnd(11)} ${new Date(r.createdAt).toISOString().slice(0, 10)}  ${r.email}  (${why})`)
		}
		if (!send) {
			console.log(`\nDry run: nothing was sent. Run again with --send to send ${rows.length ? 'these' : 'pending ones'}.`)
			return
		}
		if (!rows.length) return

		let ok = 0
		let failed = 0
		console.log('\nSending…')
		for (const r of rows) {
			const sent = await syncRecord(KumbhApplication, r)
			if (sent.error) {
				failed++
				console.log(`  FAIL ${String(r._id)} ${r.email}: ${sent.error}`)
				if (sent.error.startsWith('Portal 429') || sent.error.startsWith('Portal 401') || sent.error.includes('is not set')) {
					console.log('  Stopping: the portal refuses further requests for now (429/401) or config is missing.')
					break
				}
			} else {
				ok++
				console.log(`  OK   ${String(r._id)} ${r.email} -> ${sent.refId}`)
			}
		}
		console.log(`\nDone: ${ok} sent, ${failed} failed, ${rows.length - ok - failed} not tried.`)
		if (failed) process.exitCode = 2
	} finally {
		await mongoose.disconnect()
	}
}

main().catch((e) => {
	console.error(e)
	process.exit(1)
})
