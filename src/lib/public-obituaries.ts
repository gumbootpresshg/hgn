import { supabase } from "@/lib/supabase"

// Compatibility during deployment: before the privacy migration exists,
// select only public fields from already-published records.
export async function publicObituaries(limit = 100) {
  const fields = "id,name,full_name,title,dates,birth_date,death_date,tribute,details,notice,message,service_details,photo_url,image_url,community,slug,published_at,created_at,status"
  const query = (table: string) => supabase.from(table).select(fields).in("status", ["published", "approved", "public", "live", "active"]).order("published_at", { ascending: false }).order("created_at", { ascending: false }).limit(limit)
  const result = await query("hgn_public_obituaries")
  if (result.error && ["PGRST205", "42P01"].includes(result.error.code)) return query("obituaries")
  return result
}
