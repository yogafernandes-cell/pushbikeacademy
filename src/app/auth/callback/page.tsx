"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { type EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { getSafeNextPath } from "@/lib/auth/redirect";

export default function AuthCallbackPage() {
  const router = useRouter();
  const started = useRef(false);
  const [message, setMessage] = useState("Memeriksa tautan undangan…");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function completeSignIn() {
      const url = new URL(window.location.href);
      const nextPath = getSafeNextPath(url.searchParams.get("next"));
      const supabase = createClient();
      let authenticated = false;
      const flow = url.searchParams.get("flow");

      if (url.searchParams.has("error")) {
        const error = flow === "google"
          ? "oauth_error"
          : flow === "invitation" ? "invitation_error" : "auth_callback";
        router.replace(`/login?error=${error}&next=${encodeURIComponent(nextPath)}`);
        return;
      }

      const code = url.searchParams.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        authenticated = !error;
      }

      const tokenHash = url.searchParams.get("token_hash");
      const otpType = url.searchParams.get("type");
      if (!authenticated && tokenHash && isEmailOtpType(otpType)) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
        authenticated = !error;
      }

      if (!authenticated) {
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");
        if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          authenticated = !error;
        }
      }

      if (authenticated) {
        const { data: userData } = await supabase.auth.getUser();
        const metadata = userData.user?.user_metadata;
        const fullName = typeof metadata?.full_name === "string" ? metadata.full_name.trim() : "";
        const name = typeof metadata?.name === "string" ? metadata.name.trim() : "";
        const providerName = fullName || name;
        if (userData.user && providerName) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name")
            .eq("id", userData.user.id)
            .maybeSingle();
          if (!profile?.full_name?.trim()) {
            await supabase.from("profiles").update({ full_name: providerName }).eq("id", userData.user.id);
          }
        }
        if (flow === "invitation") {
          const { error } = await supabase.auth.signOut();
          if (error) {
            router.replace(`/login?error=invitation_error&next=${encodeURIComponent(nextPath)}`);
            return;
          }
          router.replace(`/login?invited=1&next=${encodeURIComponent(nextPath)}`);
          return;
        }
        router.replace(nextPath);
        router.refresh();
      } else {
        setMessage("Tautan tidak berlaku atau sudah kedaluwarsa. Mengarahkan ke halaman masuk…");
        const error = flow === "google"
          ? "oauth_error"
          : flow === "invitation" ? "invitation_error" : "auth_callback";
        router.replace(`/login?error=${error}&next=${encodeURIComponent(nextPath)}`);
      }
    }

    void completeSignIn();
  }, [router]);

  return (
    <main className="community-theme flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <p aria-live="polite" className="text-sm text-muted-foreground">{message}</p>
    </main>
  );
}

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return value === "signup"
    || value === "invite"
    || value === "magiclink"
    || value === "recovery"
    || value === "email_change"
    || value === "email"
    || value === "email_change_current"
    || value === "email_change_new"
    || value === "phone_change";
}
