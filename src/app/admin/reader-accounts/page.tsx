"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { supabase } from "@/lib/supabase"

type Account = { id: string; email: string | null; display_name: string | null; created_at: string | null; email_confirmed_at: string | null; last_sign_in_at: string | null; account_type: string | null; has_profile: boolean; phone: string; community: string; banned_until: string | null; protected: boolean }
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
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState({ display_name: "", phone: "", community: "" })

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
  async function action(account: Account, kind: "edit" | "pause" | "restore" | "password_reset" | "delete") {
    if (resending) return
    let confirmEmail = ""
    if (kind === "delete") {
      if (!account.email || !window.confirm("Permanently delete this login? Associated profiles and business or account data may also be permanently deleted. Other items may remain or be unlinked. This cannot be undone; consider pausing instead.")) return
      confirmEmail = window.prompt(`Type ${account.email} exactly to confirm permanent deletion:`) || ""
      if (confirmEmail !== account.email) return
    } else if (kind === "pause" && !window.confirm("Pause this account? New sign-ins will be blocked, but existing sessions may remain active until their access tokens expire. You can restore access later.")) return
    else if (kind === "restore" && !window.confirm("Restore this account's ability to sign in?")) return
    else if (kind === "password_reset" && !window.confirm(`Request a password reset email for ${account.email}?`)) return
    setResending(account.id); setResendResult(null)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session?.access_token) throw new Error("Please sign in to your publisher account again.")
      const response = await fetch("/api/admin/reader-accounts", { method: kind === "delete" ? "DELETE" : "PATCH", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ user_id: account.id, action: kind, ...(kind === "edit" ? draft : {}), ...(kind === "delete" ? { confirm_email: confirmEmail, confirmed_irreversible: true } : {}) }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Could not complete that action.")
      setEditing(null)
      if (kind === "delete") { setMessage("Account deleted. Some related records may remain or have been unlinked."); await load(); setMessage("") }
      else {
        setResendResult({ id: account.id, text: kind === "password_reset" ? "Password reset requested. Delivery is not guaranteed; ask the reader to check their inbox and spam folder." : kind === "edit" ? "Profile saved." : kind === "pause" ? "Account paused. Existing sessions may remain active until their access tokens expire." : "Account restored." })
        await load()
      }
    } catch (error: any) { setResendResult({ id: account.id, text: error.message || "Could not complete that action." }) }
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
    <section className="grid gap-3">{visible.slice(page * pageSize, (page + 1) * pageSize).map((account) => {
      const paused = Boolean(account.banned_until && Date.parse(account.banned_until) > Date.now())
      const button = "border border-hgnBlue px-3 py-2 text-sm font-bold text-hgnBlue disabled:opacity-50"
      return <article key={account.id} className="border bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-black">{account.display_name || "Name not provided"}</h2><p className="mt-1 break-all text-sm text-slate-700">{account.email || "No email"}</p></div><div className="flex flex-wrap gap-2 text-xs font-bold"><span className={`rounded-full px-3 py-1 ${account.email_confirmed_at ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{account.email_confirmed_at ? "Email verified" : "Awaiting email verification"}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{account.has_profile ? (account.account_type || "HGN profile") : "No HGN profile"}</span>{paused ? <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">Paused</span> : null}{account.protected ? <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-800">Protected staff</span> : null}</div></div>
        <p className="mt-3 text-sm text-slate-600">Signed up: {date(account.created_at)} · Last sign-in: {date(account.last_sign_in_at)}</p>
        {editing === account.id ? <form className="mt-4 grid max-w-xl gap-3" onSubmit={(event) => { event.preventDefault(); void action(account, "edit") }}><p className="text-sm text-slate-600">Edit the HGN profile. The login email and membership type are not changed here.</p><label>Name<input maxLength={150} value={draft.display_name} onChange={(event) => setDraft({ ...draft, display_name: event.target.value })} /></label><label>Phone<input maxLength={150} value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></label><label>Community<input maxLength={150} value={draft.community} onChange={(event) => setDraft({ ...draft, community: event.target.value })} /></label><div className="flex gap-2"><button className={button} disabled={Boolean(resending)}>Save profile</button><button type="button" className={button} onClick={() => setEditing(null)}>Cancel</button></div></form> : null}
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={button} disabled={Boolean(resending)} onClick={() => { setDraft({ display_name: account.display_name || "", phone: account.phone, community: account.community }); setEditing(account.id) }}>Edit profile</button>{!account.email_confirmed_at && account.email ? <button type="button" disabled={Boolean(resending)} onClick={() => void resend(account)} className={button}>Resend verification</button> : null}{account.email_confirmed_at && account.email ? <button type="button" disabled={Boolean(resending)} onClick={() => void action(account, "password_reset")} className={button}>Send password reset</button> : null}{!account.protected ? <><button type="button" disabled={Boolean(resending)} onClick={() => void action(account, paused ? "restore" : "pause")} className={button}>{paused ? "Restore access" : "Pause account"}</button><button type="button" disabled={Boolean(resending) || !account.email} onClick={() => void action(account, "delete")} className="border border-red-700 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50">Delete account</button></> : null}</div>
        {resendResult?.id === account.id ? <p role="status" aria-live="polite" className="mt-3 text-sm font-semibold text-slate-700">{resendResult.text}</p> : null}
      </article>
    })}</section>
    {visible.length > pageSize ? <nav aria-label="Account pages" className="flex items-center gap-3"><button className="border px-3 py-2 disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {Math.ceil(visible.length / pageSize)}</span><button className="border px-3 py-2 disabled:opacity-40" disabled={(page + 1) * pageSize >= visible.length} onClick={() => setPage(page + 1)}>Next</button></nav> : null}
  </main>
}
