import { NextRequest, NextResponse } from "next/server"
import { requirePublisher } from "@/lib/newsletters/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function canManageAccounts(user: { email?: string; email_confirmed_at?: string }) {
  const allowedEmail = (process.env.HGN_READER_ACCOUNTS_ADMIN_EMAIL || "brzostowski@gmail.com").trim().toLowerCase()
  return Boolean(user.email_confirmed_at && String(user.email || "").trim().toLowerCase() === allowedEmail)
}

export async function GET(request: NextRequest) {
  try {
    const access = await requirePublisher(request)
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers: { "Cache-Control": "no-store" } })
    // Historical profile policies may let users edit role fields. Never rely on
    // those fields alone to expose the Auth directory. This allowlist is set by
    // the server, and the address must be verified in Supabase Auth.
    if (!canManageAccounts(access.user)) {
      return NextResponse.json({ error: "Sign in with the verified publisher account to view reader signups." }, { status: 403, headers: { "Cache-Control": "no-store" } })
    }

    // Auth is the source of truth; profiles are supplementary and may be absent.
    // Fetch in bounded batches; do not rely on the SDK's parsed nextPage value.
    const allUsers: any[] = []
    const batchSize = 500
    const maxPages = 20
    let truncated = false
    for (let page = 1; page <= maxPages; page += 1) {
      const { data, error } = await access.db.auth.admin.listUsers({ page, perPage: batchSize })
      if (error) throw error
      allUsers.push(...data.users)
      if (data.users.length < batchSize) break
      if (page === maxPages) truncated = true
    }

    const profiles = new Map<string, any>()
    const staffIds = new Set<string>()
    for (let index = 0; index < allUsers.length; index += 200) {
      const ids = allUsers.slice(index, index + 200).map((user) => user.id)
      const { data, error } = await access.db.from("hgn_profiles").select("user_id,display_name,account_type,phone,community").in("user_id", ids)
      if (error) throw error
      for (const row of data || []) if (row.user_id && !profiles.has(row.user_id)) profiles.set(row.user_id, row)
      const staff = await access.db.from("hgn_trusted_staff").select("user_id").in("user_id", ids)
      if (staff.error) throw staff.error
      for (const row of staff.data || []) staffIds.add(row.user_id)
    }
    const accounts = allUsers.map((user) => {
      const profile = profiles.get(user.id)
      return {
        id: user.id,
        email: user.email || null,
        display_name: profile?.display_name || user.user_metadata?.display_name || user.user_metadata?.full_name || null,
        created_at: user.created_at || null,
        email_confirmed_at: user.email_confirmed_at || null,
        last_sign_in_at: user.last_sign_in_at || null,
        account_type: profile?.account_type || null,
        has_profile: Boolean(profile),
        phone: profile?.phone || "",
        community: profile?.community || "",
        banned_until: user.banned_until || null,
        protected: staffIds.has(user.id) || user.id === access.user.id,
      }
    }).sort((a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0))
    return NextResponse.json({ accounts, truncated }, { headers: { "Cache-Control": "no-store, private" } })
  } catch (error) {
    console.error("Unable to load reader accounts", error)
    return NextResponse.json({ error: "Could not load reader accounts. Please try again or check the server logs." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const access = await requirePublisher(request)
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
    if (!canManageAccounts(access.user)) return NextResponse.json({ error: "Sign in with the verified publisher account to manage reader accounts." }, { status: 403 })
    const body = await request.json().catch(() => ({}))
    const id = String(body.user_id || "")
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Invalid account." }, { status: 400 })
    const { data, error } = await access.db.auth.admin.getUserById(id)
    if (error || !data.user) return NextResponse.json({ error: "The account could not be found." }, { status: 404 })
    const user = data.user
    if (body.action === "edit") {
      if (!user.email) return NextResponse.json({ error: "This account has no email address." }, { status: 400 })
      const fields = ["display_name", "phone", "community"] as const
      if (fields.some((key) => typeof body[key] !== "string" || body[key].trim().length > 150)) return NextResponse.json({ error: "Please check the profile fields; each must be 150 characters or fewer." }, { status: 400 })
      const values = { display_name: body.display_name.trim(), phone: body.phone.trim(), community: body.community.trim() }
      const existing = await access.db.from("hgn_profiles").select("user_id").eq("user_id", id).maybeSingle()
      if (existing.error) throw existing.error
      const saved = existing.data
        ? await access.db.from("hgn_profiles").update(values).eq("user_id", id)
        : await access.db.from("hgn_profiles").insert({ user_id: id, email: user.email, ...values })
      if (saved.error) throw saved.error
    } else if (body.action === "pause" || body.action === "restore") {
      const staff = await access.db.from("hgn_trusted_staff").select("user_id").eq("user_id", id).maybeSingle()
      if (staff.error) throw staff.error
      if (staff.data || id === access.user.id) return NextResponse.json({ error: "Publisher and trusted staff accounts cannot be paused or restored here." }, { status: 403 })
      const result = await access.db.auth.admin.updateUserById(id, { ban_duration: body.action === "pause" ? "876000h" : "none" })
      if (result.error) throw result.error
    } else if (body.action === "password_reset") {
      if (!user.email || !user.email_confirmed_at) return NextResponse.json({ error: "Verify the reader's email first, then request a password reset." }, { status: 400 })
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (!url || !anon) return NextResponse.json({ error: "Email service is not configured." }, { status: 503 })
      const publicAuth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
      const reset = await publicAuth.auth.resetPasswordForEmail(user.email, { redirectTo: "https://haidagwaiinews.com/reset-password" })
      if (reset.error) return NextResponse.json({ error: "The email service could not accept the request. Please wait and try again or check the authentication email settings." }, { status: reset.error.status === 429 ? 429 : 502 })
    } else return NextResponse.json({ error: "Unknown action." }, { status: 400 })
    console.info("Reader account action", { action: body.action, target: id, actor: access.user.id })
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store, private" } })
  } catch (error) {
    console.error("Reader account action failed", error)
    return NextResponse.json({ error: "Could not complete that action. Please try again or check the server logs." }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const access = await requirePublisher(request)
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
    if (!canManageAccounts(access.user)) return NextResponse.json({ error: "Sign in with the verified publisher account to manage reader accounts." }, { status: 403 })
    const body = await request.json().catch(() => ({}))
    const id = String(body.user_id || "")
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Invalid account." }, { status: 400 })
    const { data, error } = await access.db.auth.admin.getUserById(id)
    if (error || !data.user) return NextResponse.json({ error: "The account could not be found." }, { status: 404 })
    if (!data.user.email || body.confirm_email !== data.user.email || body.confirmed_irreversible !== true) return NextResponse.json({ error: "Type the account email exactly to confirm permanent deletion." }, { status: 400 })
    const staff = await access.db.from("hgn_trusted_staff").select("user_id").eq("user_id", id).maybeSingle()
    if (staff.error) throw staff.error
    if (staff.data || id === access.user.id) return NextResponse.json({ error: "Publisher and trusted staff accounts cannot be deleted here." }, { status: 403 })
    const deleted = await access.db.auth.admin.deleteUser(id)
    if (deleted.error) throw deleted.error
    console.info("Reader account deleted", { target: id, actor: access.user.id })
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store, private" } })
  } catch (error) {
    console.error("Reader account deletion failed", error)
    return NextResponse.json({ error: "Could not delete the account. Related records may prevent deletion; check the server logs." }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const access = await requirePublisher(request)
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers: { "Cache-Control": "no-store" } })
    if (!canManageAccounts(access.user)) return NextResponse.json({ error: "Sign in with the verified publisher account to resend verification emails." }, { status: 403, headers: { "Cache-Control": "no-store" } })

    const body = await request.json().catch(() => ({}))
    const userId = String(body.user_id || "")
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) return NextResponse.json({ error: "Invalid account." }, { status: 400, headers: { "Cache-Control": "no-store" } })
    // Always resolve the recipient on the server; never accept a destination supplied by the browser.
    const { data, error } = await access.db.auth.admin.getUserById(userId)
    if (error || !data.user) return NextResponse.json({ error: "The account could not be found." }, { status: 404, headers: { "Cache-Control": "no-store" } })
    if (data.user.email_confirmed_at) return NextResponse.json({ error: "This email is already verified. Refresh the account list." }, { status: 409, headers: { "Cache-Control": "no-store" } })
    if (!data.user.email) return NextResponse.json({ error: "This account has no email address." }, { status: 400, headers: { "Cache-Control": "no-store" } })

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !anon) return NextResponse.json({ error: "Email service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } })
    const publicAuth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
    const result = await publicAuth.auth.resend({ type: "signup", email: data.user.email })
    if (result.error) {
      const limited = result.error.status === 429 || /rate limit|too many|seconds|wait/i.test(result.error.message)
      return NextResponse.json({ error: limited ? "A verification email was recently requested. Please wait before trying again." : "The email service could not accept the request. Check the authentication email settings and try again." }, { status: limited ? 429 : 502, headers: { "Cache-Control": "no-store" } })
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store, private" } })
  } catch {
    return NextResponse.json({ error: "Could not request the verification email. Please try again." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
