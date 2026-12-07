"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { CommunityControl, type PlatformCommunity } from "./community-control";

type FilterKey = "all" | "pending_approval" | "trial" | "active" | "restricted" | "archived";

export function PlatformCommunitiesView({
  communities,
  plans,
}: {
  communities: PlatformCommunity[];
  plans: Array<{ code: string; name: string }>;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return communities.filter((community) => {
      if (filter === "pending_approval" && (Boolean(community.archived_at) || Boolean(community.approved_at))) return false;
      if (filter === "trial" && (Boolean(community.archived_at) || community.status !== "trial")) return false;
      if (filter === "active" && (Boolean(community.archived_at) || community.status !== "active")) return false;
      if (filter === "restricted" && (Boolean(community.archived_at) || (community.status !== "expired" && community.status !== "suspended"))) return false;
      if (filter === "archived" && !community.archived_at) return false;

      if (!query) return true;
      return community.name.toLowerCase().includes(query)
        || community.slug.toLowerCase().includes(query)
        || community.adminNames.some((name) => name.toLowerCase().includes(query));
    });
  }, [communities, filter, search]);

  const primaryFilters: Array<{ key: FilterKey; label: string }> = [
    { key: "all", label: "Semua" },
    { key: "active", label: "Aktif" },
    { key: "pending_approval", label: "Menunggu" },
  ];
  const otherFilters: Array<{ key: FilterKey; label: string }> = [
    { key: "trial", label: "Trial" },
    { key: "restricted", label: "Baca saja / Ditangguhkan" },
    { key: "archived", label: "Arsip" },
  ];
  const renderFilter = (item: { key: FilterKey; label: string }) => (
    <button
      aria-pressed={filter === item.key}
      className={`min-h-7 rounded-full px-2.5 text-[9px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        filter === item.key
          ? "bg-[#173b2b] text-white"
          : "border border-[#eee7db] bg-card text-foreground hover:bg-muted"
      }`}
      key={item.key}
      onClick={() => setFilter(item.key)}
      type="button"
    >
      {item.label}
    </button>
  );

  return (
    <section aria-labelledby="community-list-heading" className="scroll-mt-4 pt-4 lg:col-span-2 lg:pt-0" id="community-list">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[9px] font-extrabold uppercase tracking-[0.12em] lg:text-sm" id="community-list-heading">Komunitas terdaftar</h2>
        <span className="text-[9px] font-semibold text-muted-foreground lg:text-xs">{filtered.length} klub</span>
      </div>
      <div aria-label="Filter komunitas" className="mt-2 flex items-center gap-1.5 lg:gap-2">
        {primaryFilters.map(renderFilter)}
        <details className="group relative ml-auto">
          <summary className="flex min-h-7 cursor-pointer list-none items-center gap-1 rounded-full border border-[#eee7db] bg-card px-2.5 text-[9px] font-bold text-muted-foreground [&::-webkit-details-marker]:hidden">
            Lainnya <span className="group-open:rotate-180">⌄</span>
          </summary>
          <div className="absolute right-0 top-full z-20 mt-1 flex w-44 flex-col gap-1 rounded-xl border border-border bg-card p-2 shadow-lg">
            {otherFilters.map(renderFilter)}
          </div>
        </details>
        <details className="group relative">
          <summary aria-label="Cari komunitas" className="grid size-7 cursor-pointer list-none place-items-center rounded-full border border-[#eee7db] bg-card text-muted-foreground [&::-webkit-details-marker]:hidden">
            <Search className="size-3.5" />
          </summary>
          <label className="absolute right-0 top-full z-20 mt-1 block w-56 rounded-xl border border-border bg-card p-2 shadow-lg">
            <span className="sr-only">Cari nama komunitas, slug, atau admin</span>
            <input
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari klub atau admin..."
              type="search"
              value={search}
            />
          </label>
        </details>
      </div>

      {filtered.length > 0 ? (
        <div className="mt-2 space-y-2 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
          {filtered.map((community) => (
            <CommunityControl community={community} key={community.id} plans={plans} />
          ))}
        </div>
      ) : (
        <p className="mt-2 rounded-xl border border-dashed border-[#e7dfd1] bg-card px-3 py-6 text-center text-[10px] text-muted-foreground">
          {communities.length === 0
            ? "Belum ada komunitas yang terdaftar."
            : "Tidak ada komunitas yang cocok dengan pilihan ini."}
        </p>
      )}
    </section>
  );
}
