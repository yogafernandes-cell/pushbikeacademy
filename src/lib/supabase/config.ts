export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const configuredKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !configuredKey?.trim()) {
    throw new Error("Missing Supabase URL or public API key environment variable.");
  }

  const key = configuredKey.trim();
  if (isSecretKey(key)) {
    throw new Error("A Supabase service-role or secret key cannot be used as a public API key.");
  }

  try {
    const parsedUrl = new URL(url);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsedUrl.hostname.toLowerCase());
    if (parsedUrl.protocol !== "https:" && !(parsedUrl.protocol === "http:" && isLoopback)) {
      throw new Error();
    }
  } catch {
    throw new Error("Supabase URL must use HTTPS, except for local loopback development URLs.");
  }

  return { url, key };
}

function isSecretKey(key: string) {
  if (key.startsWith("sb_secret_")) return true;

  const payloadSegment = key.split(".")[1];
  if (!payloadSegment) return false;

  try {
    const base64 = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { role?: unknown };
    return payload.role === "service_role";
  } catch {
    return false;
  }
}
