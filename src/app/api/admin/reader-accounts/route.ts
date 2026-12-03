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
    for (let index = 0; index < allUsers.length; index += 200) {
      const ids = allUsers.slice(index, index + 200).map((user) => user.id)
      const { data, error } = await access.db.from("hgn_profiles").select("user_id,display_name,account_type").in("user_id", ids)
      if (error) throw error
      for (const row of data || []) if (row.user_id && !profiles.has(row.user_id)) profiles.set(row.user_id, row)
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
      }
    }).sort((a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0))
    return NextResponse.json({ accounts, truncated }, { headers: { "Cache-Control": "no-store, private" } })
  } catch (error) {
    console.error("Unable to load reader accounts", error)
    return NextResponse.json({ error: "Could not load reader accounts. Please try again or check the server logs." }, { status: 500, headers: { "Cache-Control": "no-store" } })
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
