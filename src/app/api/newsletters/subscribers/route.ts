import { NextRequest, NextResponse } from "next/server";
import { requirePublisher } from "@/lib/newsletters/server";
import { sendWelcomeEmail } from "@/lib/newsletters/welcome";
export const runtime="nodejs";
export async function GET(req:NextRequest){const a=await requirePublisher(req);if(!a.ok)return NextResponse.json({error:a.error},{status:a.status});const q=new URL(req.url).searchParams.get("q")?.trim()||"";const status=new URL(req.url).searchParams.get("status")?.trim()||"";let query=a.db.from("subscribers").select("id,email,name,town,source,status,frequency,newsletter_product_slugs,created_at,last_sent_at,send_count",{count:"exact"}).order("created_at",{ascending:false}).limit(500);if(q)query=query.or(`email.ilike.%${q.replace(/[,%]/g,"")}%,name.ilike.%${q.replace(/[,%]/g,"")}%`);if(status)query=query.eq("status",status);const[{data,error,count},{data:welcome}]=await Promise.all([query,a.db.from("hgn_newsletter_welcome_sends").select("subscriber_id,status,created_at,error_message").order("created_at",{ascending:false}).limit(1000)]);if(error)return NextResponse.json({error:error.message},{status:500});const welcomes:any={};(welcome||[]).forEach((row:any)=>{if(row.subscriber_id&&!welcomes[row.subscriber_id])welcomes[row.subscriber_id]=row});return NextResponse.json({subscribers:(data||[]).map((row:any)=>({...row,welcome:welcomes[row.id]||null})),total:count||0});}
export async function POST(req:NextRequest){const a=await requirePublisher(req);if(!a.ok)return NextResponse.json({error:a.error},{status:a.status});const b=await req.json().catch(()=>({}));if(b.action!=="send_welcome"||!b.subscriber_id)return NextResponse.json({error:"A subscriber is required."},{status:400});const{data,error}=await a.db.from("subscribers").select("id,email,name,preference_token").eq("id",String(b.subscriber_id)).maybeSingle();if(error||!data)return NextResponse.json({error:error?.message||"Subscriber not found."},{status:404});const result=await sendWelcomeEmail(a.db,data);return NextResponse.json({ok:true,welcome:result});}

export async function DELETE(req: NextRequest) {
  const access = await requirePublisher(req)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  const body = await req.json().catch(() => ({}))
  const id = String(body.subscriber_id || "")
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Invalid subscriber." }, { status: 400 })
  const subscriber = await access.db.from("subscribers").select("id,email").eq("id", id).maybeSingle()
  if (subscriber.error) { console.error("Subscriber lookup failed", subscriber.error); return NextResponse.json({ error: "Could not find the subscriber. Please try again." }, { status: 500 }) }
  if (!subscriber.data) return NextResponse.json({ error: "Subscriber not found. Refresh the list." }, { status: 404 })
  if (String(body.confirm_email || "") !== subscriber.data.email || body.confirmed !== true) return NextResponse.json({ error: "Subscriber confirmation did not match. Refresh the list and try again." }, { status: 400 })
  const deleted = await access.db.from("subscribers").delete().eq("id", id).select("id").maybeSingle()
  if (deleted.error || !deleted.data) { console.error("Subscriber deletion failed", deleted.error); return NextResponse.json({ error: "Could not delete this subscriber. Related records may prevent removal; check the server logs." }, { status: 500 }) }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}
