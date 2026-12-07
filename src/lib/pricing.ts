export type PublicPlanInfo = {
  code: "trial" | "komunitas" | "akademi" | "custom";
  name: string;
  badge?: string;
  description: string;
  monthlyPriceIdr: number | null;
  regularMonthlyPriceIdr: number | null;
  maxRidersLabel: string;
  maxCoachesLabel: string;
  features: readonly string[];
  ctaLabel: string;
  ctaHref: string;
  highlighted?: boolean;
};

export type PublicPlanRow = {
  code: string;
  name: string;
  description: string;
  max_riders: number | null;
  max_coaches: number | null;
  monthly_price_idr: number | null;
  regular_monthly_price_idr: number | null;
};

export const FALLBACK_PLAN_PRICES: Record<
  string,
  { monthlyPriceIdr: number; regularMonthlyPriceIdr: number | null }
> = {
  trial: { monthlyPriceIdr: 0, regularMonthlyPriceIdr: null },
  komunitas: { monthlyPriceIdr: 99_000, regularMonthlyPriceIdr: 149_000 },
  akademi: { monthlyPriceIdr: 249_000, regularMonthlyPriceIdr: 349_000 },
};

const PLAN_MARKETING_COPY: Record<
  Exclude<PublicPlanInfo["code"], "custom">,
  Pick<PublicPlanInfo, "badge" | "features" | "ctaLabel" | "ctaHref" | "highlighted">
> = {
  trial: {
    badge: "Mulai di sini",
    features: [
      "Satu komunitas trial per akun",
      "Pendaftaran kelas melalui akun orang tua & Free Trial",
      "Jadwal kelas, absensi HP, & rekap coach",
      "Kurikulum fleksibel & rapor progres PDF",
    ],
    ctaLabel: "Mulai Gratis 30 Hari",
    ctaHref: "/register",
    highlighted: true,
  },
  komunitas: {
    badge: "Harga Perintis",
    features: [
      "Harga flat per komunitas (bukan per anak)",
      "Tagihan iuran & pengingat WhatsApp",
      "Grafik progres yang diperbarui otomatis",
    ],
    ctaLabel: "Ajukan Paket Komunitas",
    ctaHref: "/plans/continue?plan=komunitas",
  },
  akademi: {
    badge: "Skala Besar",
    features: [
      "Harga flat per komunitas (bukan per anak)",
      "Semua fitur pendaftaran, lomba, & pengumuman",
      "Prioritas pendampingan tim RacePushbike",
    ],
    ctaLabel: "Ajukan Paket Akademi",
    ctaHref: "/plans/continue?plan=akademi",
  },
};

export function buildPublicPricingPlans(rows: readonly PublicPlanRow[]): PublicPlanInfo[] {
  return rows.flatMap((row) => {
    if (!(row.code in PLAN_MARKETING_COPY)) return [];
    const code = row.code as Exclude<PublicPlanInfo["code"], "custom">;
    const marketing = PLAN_MARKETING_COPY[code];

    return [{
      code,
      name: row.name,
      description: row.description,
      monthlyPriceIdr: row.monthly_price_idr === null ? null : Number(row.monthly_price_idr),
      regularMonthlyPriceIdr: row.regular_monthly_price_idr === null ? null : Number(row.regular_monthly_price_idr),
      maxRidersLabel: row.max_riders === null ? "Tanpa batas Rider" : `Maks. ${row.max_riders} Rider aktif`,
      maxCoachesLabel: row.max_coaches === null ? "Tanpa batas coach" : `Maks. ${row.max_coaches} coach`,
      ...marketing,
    }];
  });
}

export function formatIdr(amount: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(amount)}`;
}
