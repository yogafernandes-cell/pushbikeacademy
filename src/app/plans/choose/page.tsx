import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageLoader } from "@/components/page-loader";
import { createClient } from "@/lib/supabase/server";
import { isCommunityOwner } from "@/lib/communities/owner";

export const metadata: Metadata = { title: "Pilih komunitas | Pushbike Academy Indonesia" };

export default function ChooseCommunityPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; reason?: string }>;
}) {
  return (
    <Suspense fallback={<PageLoader label="Memuat pilihan komunitas…" />}>
      <ChooseCommunityContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ChooseCommunityContent({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; reason?: string }>;
}) {
  const { plan = "", reason } = await searchParams;
  if (plan !== "komunitas" && plan !== "akademi") redirect("/#harga");

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims.sub;
  if (!userId) redirect(`/register?next=${encodeURIComponent(`/plans/continue?plan=${plan}`)}`);

  const { data: memberships } = await supabase
    .from("memberships")
    .select("community_id")
    .eq("user_id", userId)
    .eq("role", "admin");
  const communityIds = [...new Set(memberships?.map((row) => row.community_id) ?? [])];
  const ownership = await Promise.all(communityIds.map(async (id) => ({
    id,
    isOwner: await isCommunityOwner(supabase, id, userId),
  })));
  const ownedIds = ownership.filter((entry) => entry.isOwner).map((entry) => entry.id);

  const { data: communities } = ownedIds.length
    ? await supabase.from("communities").select("id, name, slug").in("id", ownedIds).order("name")
    : { data: [] };

  return (
    <main className="community-theme min-h-screen bg-background px-4 py-8 text-foreground sm:px-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link className="text-sm font-semibold text-primary hover:underline" href="/#harga">Kembali ke paket</Link>
        <p className="mt-8 text-xs font-extrabold uppercase tracking-[.16em] text-primary">Pengajuan paket</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Pilih komunitas</h1>
        <p className="mt-2 text-sm text-muted-foreground">Paket {plan === "komunitas" ? "Komunitas" : "Akademi"} akan diajukan untuk komunitas yang dipilih.</p>

        {reason === "owner" && ownedIds.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            Akun Anda adalah admin, tetapi bukan admin utama yang berhak mengajukan paket. Minta admin utama komunitas mengajukannya dari menu Langganan.
          </div>
        ) : communities?.length ? (
          <div className="mt-6 space-y-3">
            {communities.map((community) => (
              <Link
                className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 font-bold transition hover:border-primary/50"
                href={`/plans/continue?plan=${plan}&communityId=${community.id}`}
                key={community.id}
              >
                <span>
                  <span className="block">{community.name}</span>
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">/komunitas/{community.slug}</span>
                </span>
                <span aria-hidden="true" className="text-primary">→</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-5 text-sm leading-6 text-muted-foreground">
            Tidak ada komunitas yang bisa dipilih untuk pengajuan paket ini.
          </div>
        )}
      </div>
    </main>
  );
}
