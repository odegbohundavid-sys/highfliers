import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { RegistrationStatus } from "@/types/database";
import { isRegistrationOpenNow } from "./validation";

export async function fetchPublicRegistrationStatus(): Promise<RegistrationStatus> {
  const fallback: RegistrationStatus = {
    cohort: 2,
    is_open: false,
    opens_at: null,
    closes_at: null,
    currently_open: false,
  };

  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return fallback;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .rpc("get_registration_status")
      .maybeSingle<RegistrationStatus>();

    if (error || !data) {
      return fallback;
    }

    return {
      ...data,
      currently_open: isRegistrationOpenNow(data),
    };
  } catch {
    return fallback;
  }
}
