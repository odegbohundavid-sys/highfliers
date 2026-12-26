function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getSupabaseEnv() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

  if (!url || !anonKey) {
    return {
      url,
      anonKey,
      isConfigured: false,
      configError:
        "Missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    };
  }

  if (!isValidHttpUrl(url)) {
    return {
      url,
      anonKey,
      isConfigured: false,
      configError:
        "Invalid NEXT_PUBLIC_SUPABASE_URL in .env.local. It must be a valid http:// or https:// URL (e.g. https://<project>.supabase.co).",
    };
  }

  return {
    url,
    anonKey,
    isConfigured: true,
    configError: null,
  };
}

export function requireSupabaseEnv() {
  const { url, anonKey, isConfigured, configError } = getSupabaseEnv();

  if (!isConfigured) {
    throw new Error(
      configError ??
        "Missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
    );
  }

  return { url, anonKey };
}
