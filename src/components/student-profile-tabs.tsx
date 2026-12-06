import Link from "next/link";

type StudentProfileTabsProps = {
  communityId: string;
  studentId: string;
  activeTab: "profile" | "progress" | "races";
};

export function StudentProfileTabs({ communityId, studentId, activeTab }: StudentProfileTabsProps) {
  const base = `/communities/${communityId}`;
  const tabs = [
    { id: "profile", label: "Profil", href: `${base}/students/${studentId}` },
    { id: "progress", label: "Progres", href: `${base}/progress?student=${studentId}&profile=1` },
    { id: "races", label: "Riwayat Lomba", href: `${base}/races?student=${studentId}&profile=1` },
  ] as const;

  return (
    <nav aria-label="Tab profil Rider" className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-2">
      {tabs.map((tab) => (
        <Link
          aria-current={activeTab === tab.id ? "page" : undefined}
          className={`inline-flex min-h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold transition ${activeTab === tab.id ? "bg-primary text-primary-foreground" : "text-foreground/75 hover:bg-muted hover:text-foreground"}`}
          href={tab.href}
          key={tab.id}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
