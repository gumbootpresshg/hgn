"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { supabase } from "@/lib/supabase"

type Account = { id: string; email: string | null; display_name: string | null; created_at: string | null; email_confirmed_at: string | null; last_sign_in_at: string | null; account_type: string | null; has_profile: boolean }
function date(value: string | null) {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Vancouver" }).format(new Date(time)) : "Not available"
}

export default function ReaderAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)
  const [truncated, setTruncated] = useState(false)
  const [page, setPage] = useState(0)
  const [resending, setResending] = useState<string | null>(null)
  const [resendResult, setResendResult] = useState<{ id: string; text: string } | null>(null)

  async function load() {
    setLoading(true); setMessage("")
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) throw new Error("Please sign in to your publisher account.")
      const response = await fetch("/api/admin/reader-accounts", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Could not load reader accounts.")
      setAccounts(result.accounts || []); setTruncated(Boolean(result.truncated))
    } catch (error: any) { setAccounts([]); setMessage(error.message || "Could not load reader accounts.") }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  async function resend(account: Account) {
    if (!account.email || resending || !window.confirm(`Send another verification email to ${account.email}?`)) return
    setResending(account.id); setResendResult(null)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session?.access_token) throw new Error("Please sign in to your publisher account again.")
      const response = await fetch("/api/admin/reader-accounts", { method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ user_id: account.id }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Could not request the verification email.")
      setResendResult({ id: account.id, text: "Verification email requested. Delivery is not guaranteed; ask the reader to check their inbox and spam folder." })
    } catch (error: any) { setResendResult({ id: account.id, text: error.message || "Could not request the verification email." }) }
    finally { setResending(null) }
  }
  const visible = useMemo(() => accounts.filter((account) => {
    const text = `${account.display_name || ""} ${account.email || ""}`.toLowerCase()
    return text.includes(query.trim().toLowerCase()) && (filter === "all" || (filter === "confirmed" && Boolean(account.email_confirmed_at)) || (filter === "unconfirmed" && !account.email_confirmed_at) || (filter === "missing" && !account.has_profile))
  }), [accounts, query, filter])
  const pageSize = 50

  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
    <Link href="/admin" className="text-sm font-semibold text-hgnBlue hover:underline">Back to HGN Admin</Link>
    <header className="border bg-white p-6"><p className="text-xs font-black uppercase tracking-widest text-hgnBlue">Publisher workspace</p><h1 className="mt-2 font-serif text-4xl font-bold">Reader accounts</h1><p className="mt-3 max-w-3xl leading-7 text-slate-600">Actual HGN signups from Supabase Auth, including older accounts, whether or not an HGN profile or inbox notice was created. Email verification is separate from paid membership and newsletter subscriptions.</p><div className="mt-4 flex flex-wrap gap-3"><button onClick={() => void load()} className="hgn-btn-primary">Refresh</button><Link href="/admin/members" className="hgn-btn-dark">Manage member profiles</Link><Link href="/admin/subscribers" className="border px-4 py-2 font-bold">Newsletter subscribers</Link></div></header>
    {message ? <p role="alert" className="border border-red-200 bg-red-50 p-4 text-red-800">{message}</p> : null}
    {truncated ? <p className="border border-amber-200 bg-amber-50 p-4 text-amber-900">The account list reached its 10,000-account safety limit. Older accounts may not appear here; use Supabase Auth to see the complete list.</p> : null}
    <section className="grid gap-3 border bg-white p-5 sm:grid-cols-[1fr_220px]"><label>Search name or email<input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="Search reader accounts" /></label><label>Show<select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0) }}><option value="all">All accounts</option><option value="confirmed">Email verified</option><option value="unconfirmed">Awaiting verification</option><option value="missing">No HGN profile</option></select></label></section>
    {loading ? <p>Loading reader accounts…</p> : !message ? <p className="text-sm text-slate-600">Showing {visible.length} of {accounts.length} loaded accounts. Dates are Pacific time.</p> : null}
    {!loading && !message && !visible.length ? <p className="border bg-white p-5">No accounts match this view.</p> : null}
    <section className="grid gap-3">{visible.slice(page * pageSize, (page + 1) * pageSize).map((account) => <article key={account.id} className="border bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-black">{account.display_name || "Name not provided"}</h2><p className="mt-1 break-all text-sm text-slate-700">{account.email || "No email"}</p></div><div className="flex flex-wrap gap-2 text-xs font-bold"><span className={`rounded-full px-3 py-1 ${account.email_confirmed_at ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{account.email_confirmed_at ? "Email verified" : "Awaiting email verification"}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{account.has_profile ? (account.account_type || "HGN profile") : "No HGN profile"}</span></div></div><p className="mt-3 text-sm text-slate-600">Signed up: {date(account.created_at)} · Last sign-in: {date(account.last_sign_in_at)}</p>{!account.email_confirmed_at && account.email ? <button type="button" disabled={Boolean(resending)} onClick={() => void resend(account)} className="mt-3 border border-hgnBlue px-4 py-2 text-sm font-bold text-hgnBlue disabled:opacity-50">{resending === account.id ? "Requesting email…" : "Resend verification email"}</button> : null}{resendResult?.id === account.id ? <p role="status" aria-live="polite" className="mt-3 text-sm font-semibold text-slate-700">{resendResult.text}</p> : null}</article>)}</section>
    {visible.length > pageSize ? <nav aria-label="Account pages" className="flex items-center gap-3"><button className="border px-3 py-2 disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {Math.ceil(visible.length / pageSize)}</span><button className="border px-3 py-2 disabled:opacity-40" disabled={(page + 1) * pageSize >= visible.length} onClick={() => setPage(page + 1)}>Next</button></nav> : null}
  </main>
}
