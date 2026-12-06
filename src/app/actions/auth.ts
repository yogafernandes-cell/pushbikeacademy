"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { WORKSPACE_CONTEXT_COOKIE } from "@/lib/workspace-context";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(WORKSPACE_CONTEXT_COOKIE);
  redirect("/login");
}
