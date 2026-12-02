import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 })
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return NextResponse.json({ error: "Server settings incomplete" }, { status: 500 })

  const db = createClient(url, key, { auth: { persistSession: false } })
  const now = new Date().toISOString()
  // One conditional update avoids publishing drafts and remains safe when cron runs overlap.
  const { data, error } = await db.from("articles")
    .update({ status: "published", scheduled_for: null, updated_at: now, editorial_updated_at: now })
    .eq("status", "scheduled")
    .not("scheduled_for", "is", null)
    .lte("scheduled_for", now)
    .select("id")
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ published: data?.length || 0, checked_at: now })
}
