"use client"
import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { KUMBH_FORMS, STATUSES, activeFields, ORG_COLLEGE, ORG_NGO } from '@/app/lib/kumbhForms'

// Institution applications are either a college / university or an NGO (older ones have no orgKind = college)
const typeLabel = (it) =>
    it.type === 'institution' ? (it.data?.orgKind === ORG_NGO ? 'NGO' : 'Institution') : KUMBH_FORMS[it.type].short

const API = process.env.NEXT_PUBLIC_API_URL || ''

const TYPE_TABS = [
    { key: '', label: 'All' },
    { key: 'institution', label: 'Institutions & NGOs' },
    { key: 'volunteer', label: 'Volunteers' },
    { key: 'media', label: 'Media partners' },
]

const STATUS_STYLE = {
    new: 'bg-blue-100 text-blue-700',
    contacted: 'bg-amber-100 text-amber-700',
    shortlisted: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
}

const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token')}`,
})

const fmtValue = (v) => (Array.isArray(v) ? v.join(', ') : v === true ? 'Yes' : String(v ?? ''))

export default function KumbhApplications() {
    const [items, setItems] = useState([])
    const [counts, setCounts] = useState({ institution: 0, volunteer: 0, media: 0 })
    const [type, setType] = useState('')
    const [status, setStatus] = useState('')
    const [search, setSearch] = useState('')
    const [query, setQuery] = useState('')
    const [loading, setLoading] = useState(true)
    const [selected, setSelected] = useState(null)
    const [notes, setNotes] = useState('')
    const [exporting, setExporting] = useState('')
    const [sending, setSending] = useState('')

    const load = useCallback(async () => {
        setLoading(true)
        try {
            const params = new URLSearchParams()
            if (type) params.set('type', type)
            if (status) params.set('status', status)
            if (query) params.set('search', query)
            const res = await fetch(`${API}/api/kumbh?${params}`, { headers: authHeaders() })
            const json = await res.json()
            if (json.success) {
                setItems(json.data)
                setCounts(json.counts)
            } else {
                toast.error(json.message || 'Failed to load applications')
            }
        } catch {
            toast.error('Failed to load applications')
        } finally {
            setLoading(false)
        }
    }, [type, status, query])

    useEffect(() => {
        load()
    }, [load])

    useEffect(() => {
        const t = setTimeout(() => setQuery(search.trim()), 350)
        return () => clearTimeout(t)
    }, [search])

    const patch = async (id, body) => {
        try {
            const res = await fetch(`${API}/api/kumbh/${id}`, {
                method: 'PATCH',
                headers: authHeaders(),
                body: JSON.stringify(body),
            })
            const json = await res.json()
            if (!json.success) throw new Error(json.message)
            setItems((p) => p.map((i) => (i._id === id ? json.data : i)))
            setSelected((s) => (s && s._id === id ? json.data : s))
            toast.success('Updated')
        } catch (e) {
            toast.error(e.message || 'Update failed')
        }
    }

    const remove = async (id) => {
        if (!window.confirm('Delete this application permanently? This cannot be undone.')) return
        try {
            const res = await fetch(`${API}/api/kumbh/${id}`, { method: 'DELETE', headers: authHeaders() })
            const json = await res.json()
            if (!json.success) throw new Error(json.message)
            setItems((p) => p.filter((i) => i._id !== id))
            setSelected(null)
            toast.success('Deleted')
            load()
        } catch (e) {
            toast.error(e.message || 'Delete failed')
        }
    }

    // Send one application to the Kumbh portal again (it never reached it, or forwarding failed)
    const sendToPortal = async (id) => {
        if (sending) return
        setSending(id)
        try {
            const res = await fetch(`${API}/api/kumbh/${id}/portal`, { method: 'POST', headers: authHeaders() })
            const json = await res.json().catch(() => ({}))
            if (json.data) {
                setItems((p) => p.map((i) => (i._id === id ? json.data : i)))
                setSelected((s) => (s && s._id === id ? json.data : s))
            }
            if (!json.success) throw new Error(json.message || 'Sending failed')
            toast.success(`Sent to the portal (${json.data.portalRefId})`)
        } catch (e) {
            toast.error(e.message || 'Sending failed')
        } finally {
            setSending('')
        }
    }

    const portalCell = (it) => {
        if (it.portalRefId) {
            return (
                <span className='rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700' title={`Portal reference ${it.portalRefId}`}>
                    In portal
                </span>
            )
        }
        return (
            <div className='flex flex-wrap items-center gap-2'>
                <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${it.portalError ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}
                    title={it.portalError || 'Saved before forwarding to the portal existed'}>
                    {it.portalError ? 'Failed' : 'Not sent'}
                </span>
                <button
                    onClick={(e) => {
                        e.stopPropagation()
                        sendToPortal(it._id)
                    }}
                    disabled={!!sending}
                    className='rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300'>
                    {sending === it._id ? 'Sending…' : 'Send to portal'}
                </button>
            </div>
        )
    }

    // One Excel file per type (never combined). The server builds it so the admin check applies.
    const exportExcel = async (t) => {
        if (exporting) return
        setExporting(t)
        try {
            const res = await fetch(`${API}/api/kumbh/export?type=${t}`, { headers: authHeaders() })
            if (!res.ok) {
                const j = await res.json().catch(() => ({}))
                throw new Error(j.message || 'Export failed')
            }
            const blob = await res.blob()
            const name =
                /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] ||
                `kumbh-2027-${t}-${new Date().toISOString().slice(0, 10)}.xlsx`
            const a = document.createElement('a')
            a.href = URL.createObjectURL(blob)
            a.download = name
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(a.href)
            toast.success(`${KUMBH_FORMS[t].label} sheet downloaded`)
        } catch (e) {
            toast.error(e.message || 'Export failed')
        } finally {
            setExporting('')
        }
    }

    const total = counts.institution + counts.volunteer + counts.media

    return (
        <div>
            <div className='mb-6 flex flex-wrap items-end justify-between gap-4'>
                <div>
                    <h1 className='text-3xl font-bold text-slate-800'>Kumbh 2027 Applications</h1>
                    <p className='mt-1 text-slate-500'>Institutions, student volunteers and media partners from /kumbh</p>
                </div>
            </div>

            {/* Counters + one Excel export per type */}
            <div className='mb-6 grid grid-cols-2 gap-4 md:grid-cols-4'>
                <div className='rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-slate-400'>Total</p>
                    <p className='mt-1 text-3xl font-bold text-slate-800'>{total}</p>
                </div>
                {[
                    ['institution', 'Institutions & NGOs', counts.institution, 'text-amber-600'],
                    ['volunteer', 'Volunteers', counts.volunteer, 'text-orange-600'],
                    ['media', 'Media partners', counts.media, 'text-teal-600'],
                ].map(([key, l, n, c]) => (
                    <div key={key} className='flex flex-col rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200'>
                        <p className='text-xs font-semibold uppercase tracking-wide text-slate-400'>{l}</p>
                        <p className={`mt-1 text-3xl font-bold ${c}`}>{n}</p>
                        <button
                            onClick={() => exportExcel(key)}
                            disabled={!n || !!exporting}
                            title={n ? `Download ${l} as an Excel sheet` : 'Nothing to export yet'}
                            className='mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400'>
                            <svg className='h-3.5 w-3.5' fill='none' stroke='currentColor' strokeWidth={2} viewBox='0 0 24 24'>
                                <path strokeLinecap='round' strokeLinejoin='round' d='M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3' />
                            </svg>
                            {exporting === key ? 'Preparing…' : 'Export Excel'}
                        </button>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div className='mb-4 flex flex-wrap items-center gap-3'>
                <div className='flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200'>
                    {TYPE_TABS.map((t) => (
                        <button
                            key={t.key}
                            onClick={() => setType(t.key)}
                            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                                type === t.key ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}>
                            {t.label}
                        </button>
                    ))}
                </div>
                <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className='rounded-lg border-0 bg-white px-3 py-2.5 text-sm shadow-sm ring-1 ring-slate-200'>
                    <option value=''>All statuses</option>
                    {STATUSES.map((s) => (
                        <option key={s} value={s}>
                            {s[0].toUpperCase() + s.slice(1)}
                        </option>
                    ))}
                </select>
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder='Search name, email or phone…'
                    className='min-w-[240px] flex-1 rounded-lg border-0 bg-white px-3.5 py-2.5 text-sm shadow-sm ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500'
                />
            </div>

            {/* Table */}
            <div className='overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200'>
                <table className='w-full text-left text-sm'>
                    <thead className='bg-slate-50 text-xs uppercase tracking-wide text-slate-500'>
                        <tr>
                            <th className='px-4 py-3'>Applicant</th>
                            <th className='px-4 py-3'>Type</th>
                            <th className='hidden px-4 py-3 md:table-cell'>Contact</th>
                            <th className='px-4 py-3'>Status</th>
                            <th className='px-4 py-3'>Portal</th>
                            <th className='hidden px-4 py-3 lg:table-cell'>Submitted</th>
                        </tr>
                    </thead>
                    <tbody className='divide-y divide-slate-100'>
                        {loading && (
                            <tr>
                                <td colSpan={6} className='px-4 py-12 text-center text-slate-400'>
                                    Loading…
                                </td>
                            </tr>
                        )}
                        {!loading && items.length === 0 && (
                            <tr>
                                <td colSpan={6} className='px-4 py-12 text-center text-slate-400'>
                                    No applications found.
                                </td>
                            </tr>
                        )}
                        {!loading &&
                            items.map((it) => (
                                <tr
                                    key={it._id}
                                    onClick={() => {
                                        setSelected(it)
                                        setNotes(it.adminNotes || '')
                                    }}
                                    className='cursor-pointer transition hover:bg-slate-50'>
                                    <td className='px-4 py-3 font-medium text-slate-800'>{it.name}</td>
                                    <td className='px-4 py-3 text-slate-600'>{typeLabel(it)}</td>
                                    <td className='hidden px-4 py-3 text-slate-500 md:table-cell'>
                                        <div>{it.email}</div>
                                        <div className='text-xs'>{it.phone}</div>
                                    </td>
                                    <td className='px-4 py-3'>
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[it.status]}`}>
                                            {it.status}
                                        </span>
                                    </td>
                                    <td className='px-4 py-3'>{portalCell(it)}</td>
                                    <td className='hidden px-4 py-3 text-slate-500 lg:table-cell'>
                                        {new Date(it.createdAt).toLocaleDateString(undefined, {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                    </td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            </div>

            {/* Detail drawer */}
            {selected && (
                <div className='fixed inset-0 z-50 flex justify-end bg-black/40' onClick={() => setSelected(null)}>
                    <div
                        className='h-full w-full max-w-xl overflow-y-auto bg-white p-7 shadow-2xl'
                        onClick={(e) => e.stopPropagation()}>
                        <div className='mb-6 flex items-start justify-between gap-4'>
                            <div>
                                <p className='text-xs font-semibold uppercase tracking-wide text-slate-400'>
                                    {selected.type === 'institution' && selected.data?.orgKind === ORG_NGO ? 'NGO' : KUMBH_FORMS[selected.type].label}
                                </p>
                                <h2 className='mt-1 text-2xl font-bold text-slate-800'>{selected.name}</h2>
                                <p className='mt-1 text-xs text-slate-400'>
                                    Submitted {new Date(selected.createdAt).toLocaleString()}
                                </p>
                            </div>
                            <button
                                onClick={() => setSelected(null)}
                                className='rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                aria-label='Close'>
                                ✕
                            </button>
                        </div>

                        <div className='mb-6 flex flex-wrap items-center gap-3'>
                            <select
                                value={selected.status}
                                onChange={(e) => patch(selected._id, { status: e.target.value })}
                                className='rounded-lg border-0 bg-slate-50 px-3 py-2 text-sm font-medium ring-1 ring-slate-200'>
                                {STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                        {s[0].toUpperCase() + s.slice(1)}
                                    </option>
                                ))}
                            </select>
                            <a
                                href={`mailto:${selected.email}`}
                                className='rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100'>
                                Email
                            </a>
                            <a
                                href={`https://wa.me/${selected.phone.replace(/[^0-9]/g, '')}`}
                                target='_blank'
                                rel='noreferrer'
                                className='rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-700 hover:bg-green-100'>
                                WhatsApp
                            </a>
                        </div>

                        <div className='mb-6 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200'>
                            <p className='mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400'>Kumbh portal</p>
                            {portalCell(selected)}
                            {selected.portalRefId && (
                                <p className='mt-2 text-xs text-slate-500'>Reference {selected.portalRefId}</p>
                            )}
                            {!selected.portalRefId && selected.portalError && (
                                <p className='mt-2 break-words text-xs text-red-600'>{selected.portalError}</p>
                            )}
                        </div>

                        <dl className='divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200'>
                            {activeFields(selected.type, { orgKind: ORG_COLLEGE, ...selected.data }).map((f) => {
                                const v = selected.data?.[f.name]
                                if (v === undefined || v === '') return null
                                const isLink = f.type === 'url'
                                return (
                                    <div key={f.name} className='grid grid-cols-[38%_1fr] gap-3 px-4 py-3'>
                                        <dt className='text-xs font-semibold uppercase tracking-wide text-slate-400'>{f.label}</dt>
                                        <dd className='whitespace-pre-wrap break-words text-sm text-slate-800'>
                                            {isLink ? (
                                                <a href={v} target='_blank' rel='noreferrer' className='text-blue-600 underline'>
                                                    {v}
                                                </a>
                                            ) : (
                                                fmtValue(v)
                                            )}
                                        </dd>
                                    </div>
                                )
                            })}
                        </dl>

                        <div className='mt-6'>
                            <label className='mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400'>
                                Internal notes
                            </label>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                rows={3}
                                className='w-full rounded-lg border-0 bg-slate-50 p-3 text-sm ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500'
                                placeholder='Call notes, follow-ups…'
                            />
                            <button
                                onClick={() => patch(selected._id, { adminNotes: notes })}
                                className='mt-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700'>
                                Save notes
                            </button>
                        </div>

                        <button
                            onClick={() => remove(selected._id)}
                            className='mt-8 text-sm font-medium text-red-600 hover:text-red-700'>
                            Delete application
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
