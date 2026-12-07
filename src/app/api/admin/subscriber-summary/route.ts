import { NextRequest, NextResponse } from "next/server"
import { requirePublisher } from "@/lib/newsletters/server"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const access = await requirePublisher(request)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers: { "Cache-Control": "no-store" } })

  const { data, error, count } = await access.db.from("subscribers")
    .select("id,name,email,created_at", { count: "exact" })
    .order("created_at", { ascending: false, nullsFirst: false })
    .limit(5)
  if (error || count === null) {
    console.error("Subscriber summary could not be loaded", error?.code)
    return NextResponse.json({ error: "Newsletter signups could not be loaded." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
  return NextResponse.json({ total: count, subscribers: data || [] }, { headers: { "Cache-Control": "no-store" } })
}
