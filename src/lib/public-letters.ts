import { supabase } from "@/lib/supabase"

// The fallback keeps public pages working during the staged database rollout.
export async function fetchPublicLetters(limit = 100) {
  const fields = "id,name,community,location,subject,message,body,letter,edited_subject,edited_body,status,published_at,created_at,source"
  const query = (table: string) => supabase.from(table).select(fields)
    .in("status", ["approved", "published", "public", "active", "live"])
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false }).limit(limit)
  const result = await query("hgn_public_letters")
  if (result.error && ["PGRST205", "42P01"].includes(result.error.code)) return query("letters_to_editor")
  return result
}
