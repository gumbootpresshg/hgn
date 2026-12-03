"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"

export default function AccountProfilePage() {
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [passwordMessage, setPasswordMessage] = useState("")
  const [changingPassword, setChangingPassword] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const { data, error } = await supabase.auth.getUser()
        if (error && error.name !== "AuthSessionMissingError") throw error
        setUser(data.user)
        if (data.user) {
          const { data: profileData, error: profileError } = await supabase.from("hgn_profiles").select("*").eq("user_id", data.user.id).maybeSingle()
          if (profileError) throw profileError
          setProfile(profileData)
        }
      } catch { setLoadError("We couldn't load your profile. Refresh this page or try again later.") }
      finally { setLoading(false) }
    }
    load()
  }, [])

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return

    const form = new FormData(event.currentTarget)
    const payload = {
      display_name: String(form.get("display_name") || ""),
      phone: String(form.get("phone") || ""),
      community: String(form.get("community") || ""),
      newsletter_opt_in: form.get("newsletter_opt_in") === "on",
      updated_at: new Date().toISOString(),
    }

    const operation = profile
      ? supabase.from("hgn_profiles").update(payload).eq("user_id", user.id)
      : supabase.from("hgn_profiles").insert({ ...payload, user_id: user.id, email: user.email, account_type: "free_individual" })
    const { data, error } = await operation.select().single()
    if (error) setMessage(error.message)
    else {
      setProfile(data)
      setMessage("Profile saved.")
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget
    const values = new FormData(element)
    const currentPassword = String(values.get("current_password") || "")
    const password = String(values.get("new_password") || "")
    const confirm = String(values.get("confirm_password") || "")
    setPasswordMessage("")
    if (!user?.email) { setPasswordMessage("This account has no email address. Contact HGN for help changing your password."); return }
    if (password.length < 8) { setPasswordMessage("Your new password must be at least 8 characters."); return }
    if (password !== confirm) { setPasswordMessage("The new passwords don't match."); return }
    setChangingPassword(true)
    try {
      // Verify the current password in a separate, non-persistent client so
      // the publisher's existing browser session is not replaced or signed out.
      const verifier = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
      const { data, error } = await verifier.auth.signInWithPassword({ email: user.email, password: currentPassword })
      if (error || data.user?.id !== user.id) { setPasswordMessage("The current password could not be verified. Check it and try again."); return }
      const current = await supabase.auth.getUser()
      if (current.error || current.data.user?.id !== user.id) { setPasswordMessage("Your session changed. Sign in again before changing your password."); return }
      const result = await supabase.auth.updateUser({ password })
      if (result.error) { setPasswordMessage(result.error.message); return }
      element.reset()
      setPasswordMessage("Your password has been changed.")
    } catch {
      setPasswordMessage("We couldn't reach the account service. Please try again.")
    } finally { setChangingPassword(false) }
  }

  if (loading) return <main className="mx-auto max-w-xl px-6 py-10">Loading your profile…</main>
  if (loadError) return <main className="mx-auto max-w-xl px-6 py-10" role="alert">{loadError}</main>
  if (!user) return <main className="mx-auto max-w-xl px-6 py-10">Please sign in.</main>

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-10">
      <section className="rounded-3xl border bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold tracking-[0.18em] text-hgnBlue">My HGN</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">My Profile</h1>
      </section>

      <form onSubmit={save} className="space-y-4 rounded-3xl border bg-white p-6 shadow-sm">
        <input name="display_name" defaultValue={profile?.display_name || ""} placeholder="Display name" className="w-full rounded-2xl border px-4 py-3" />
        <p className="text-sm text-slate-600">Account type: {String(profile?.account_type || "free_individual").replaceAll("_", " ")}. Contact HGN for account or membership changes.</p>
        <input name="phone" defaultValue={profile?.phone || ""} placeholder="Phone" className="w-full rounded-2xl border px-4 py-3" />
        <input name="community" defaultValue={profile?.community || ""} placeholder="Community" className="w-full rounded-2xl border px-4 py-3" />
        <div className="border border-slate-200 bg-slate-50 p-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm font-bold">
            <input type="checkbox" name="newsletter_opt_in" defaultChecked={Boolean(profile?.newsletter_opt_in)} className="mt-0.5 h-4 w-4 shrink-0 p-0" />
            <span>Opt into newsletters</span>
          </label>
          <p className="mt-2 pl-7 text-sm leading-6 text-slate-600">This saves your profile preference. To manage your newsletter subscriptions, visit <Link href="/account/newsletters" className="font-bold text-hgnBlue underline">My Newsletters</Link>.</p>
        </div>
        <button className="rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white">Save Profile</button>
        {message ? <p className="rounded-2xl bg-slate-50 p-4 text-sm">{message}</p> : null}
      </form>
      <section className="rounded-3xl border bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-black text-hgnNavy">Change password</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Enter your current password to choose a new one. Use at least 8 characters.</p>
        <form onSubmit={changePassword} className="mt-5 grid gap-4">
          <label>Current password<input name="current_password" type="password" autoComplete="current-password" required /></label>
          <label>New password<input name="new_password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label>Confirm new password<input name="confirm_password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <button disabled={changingPassword} className="w-fit rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{changingPassword ? "Changing password…" : "Change password"}</button>
          {passwordMessage ? <p role="status" aria-live="polite" className="text-sm font-semibold text-slate-700">{passwordMessage}</p> : null}
          <Link href="/forgot-password" className="w-fit text-sm font-bold text-hgnBlue underline">Forgot your current password?</Link>
        </form>
      </section>
    </main>
  )
}
