import type { SupabaseClient, User } from "@supabase/supabase-js"

// Staff privileges come only from the server-managed trusted-staff registry.
export async function hasPublisherAccess(supabase: SupabaseClient, user: User) {
  if (!user?.id) return false
  const { data, error } = await supabase.rpc("hgn_is_trusted_staff")
  return !error && data === true
}
