import { supabase } from "@/lib/supabase";

// Keep reads to publication fields only, including during the staged rollout.
const fields = "id,title,details,town,notice_type,status,created_at,published_at,notice,category,type,message,body,organization,starts_at,expires_at,link_url,attachment_url,featured";

export async function fetchPublicNotices(limit = 80) {
  const query = (table: string) => supabase.from(table).select(fields)
    .eq("status", "published")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("featured", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false }).limit(limit);
  const result = await query("hgn_public_notices");
  if (result.error && ["PGRST205", "42P01"].includes(result.error.code)) return query("notices");
  return result;
}
