"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RupiahInput } from "@/components/rupiah-input";
import { createClient } from "@/lib/supabase/client";
import { formatIdr } from "@/lib/pricing";
import { CalendarDays, CreditCard, Receipt, Wallet, ArrowDownLeft } from "lucide-react";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

export type PlatformPaymentRecord = {
  id: string;
  communityId: string;
  communityName: string;
  planCode: string;
  amountIdr: number;
  periodMonths: number;
  paidAt: string;
  notes: string;
};

export function PlatformBillingManager({
  communities,
  plans,
  payments,
  today,
  userId,
}: {
  communities: Array<{ id: string; name: string }>;
  plans: Array<{ code: string; name: string; monthlyPriceIdr: number | null }>;
  payments: PlatformPaymentRecord[];
  today: string;
  userId: string;
}) {
  const router = useRouter();
  const [communityId, setCommunityId] = useState(communities[0]?.id ?? "");
  const [planCode, setPlanCode] = useState(plans[0]?.code ?? "komunitas");
  const [amountIdr, setAmountIdr] = useState(String(plans[0]?.monthlyPriceIdr ?? 99000));
  const [periodMonths, setPeriodMonths] = useState("1");
  const [paidAt, setPaidAt] = useState(today);
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const totalRevenue = payments.reduce((sum, payment) => sum + payment.amountIdr, 0);
  const currentMonth = today.slice(0, 7);
  const monthRevenue = payments
    .filter((payment) => payment.paidAt.startsWith(currentMonth))
    .reduce((sum, payment) => sum + payment.amountIdr, 0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const amount = Number(amountIdr);
    const months = Number(periodMonths);
    if (!communityId || !Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(months) || months < 1) {
      setError("Periksa komunitas, nominal, dan durasi bulan.");
      notifyActionFeedback({ kind: "error", message: "Periksa komunitas, nominal, dan durasi bulan." });
      return;
    }

    setIsSaving(true);
    try {
      const { error: insertError } = await createClient()
        .from("platform_subscription_payments")
        .insert({
          community_id: communityId,
          plan_code: planCode,
          amount_idr: amount,
          period_months: months,
          paid_at: paidAt,
          notes: notes.trim(),
          recorded_by: userId,
        });

      if (insertError) {
        setError("Pembayaran belum berhasil dicatat.");
        notifyActionFeedback({ kind: "error", message: "Pembayaran belum berhasil dicatat." });
        return;
      }

      setNotes("");
      setSuccess("Pembayaran langganan berhasil dicatat.");
      notifyActionFeedback({ kind: "success", message: "Pembayaran langganan berhasil dicatat." });
      router.refresh();
    } catch {
      setError("Koneksi belum siap. Coba lagi.");
      notifyActionFeedback({ kind: "error", message: "Koneksi belum siap. Coba lagi." });
    } finally {
      setIsSaving(false);
    }
  }

  const fieldClass = "h-10 rounded-xl border border-input bg-background px-3 text-sm";

  return (
    <div className="mt-4 space-y-5 lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <section className="rounded-2xl bg-[#20452f] p-4 text-white shadow-sm sm:p-5 lg:col-span-2 lg:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#f5c766] lg:text-xs">Pendapatan platform · bulan ini</p>
            <p className="mt-1 text-2xl font-black tracking-tight sm:text-3xl lg:mt-2 lg:text-4xl">{formatIdr(monthRevenue)}</p>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f5c766] text-[#263a2e]"><Wallet className="size-5" /></span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-[10px] lg:mt-5 lg:pt-4 lg:text-sm">
          <span className="text-white/75">Total tercatat</span>
          <strong>{formatIdr(totalRevenue)}</strong>
        </div>
        <p className="mt-2 text-[10px] text-white/75 lg:text-xs">{payments.length} pembayaran dalam riwayat terbaru.</p>
      </section>

      <form className="rounded-2xl border border-[#eee7db] bg-card p-3.5 shadow-sm sm:p-5 lg:p-6" onSubmit={handleSubmit}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <span className="grid size-8 place-items-center rounded-lg bg-[#fff1dc] text-[#92540b]"><Receipt className="size-4" /></span>
          <div><h2 className="text-sm font-extrabold">Tambah pembayaran</h2><p className="text-[10px] text-muted-foreground">Pembayaran paket komunitas</p></div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-xs font-semibold">Komunitas
            <select className={fieldClass} onChange={(event) => setCommunityId(event.target.value)} required value={communityId}>
              {communities.map((community) => <option key={community.id} value={community.id}>{community.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold">Paket
            <select className={fieldClass} onChange={(event) => {
              const code = event.target.value;
              setPlanCode(code);
              const selectedPlan = plans.find((plan) => plan.code === code);
              if (selectedPlan?.monthlyPriceIdr !== null && selectedPlan?.monthlyPriceIdr !== undefined) {
                setAmountIdr(String(selectedPlan.monthlyPriceIdr * Math.max(1, Number(periodMonths) || 1)));
              }
            }} value={planCode}>
              {plans.map((plan) => <option key={plan.code} value={plan.code}>{plan.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold">Nominal (Rp)
            <RupiahInput className={fieldClass} onValueChange={setAmountIdr} required value={amountIdr} />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold">Durasi (bulan)
            <input className={fieldClass} max={36} min={1} onChange={(event) => setPeriodMonths(event.target.value)} required type="number" value={periodMonths} />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold">Tanggal bayar
            <input className={fieldClass} onChange={(event) => setPaidAt(event.target.value)} required type="date" value={paidAt} />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold">Catatan <span className="font-normal text-muted-foreground">(opsional)</span>
            <input className={fieldClass} maxLength={200} onChange={(event) => setNotes(event.target.value)} placeholder="Misal: Transfer BCA" value={notes} />
          </label>
        </div>

        {error && <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2.5 text-xs text-destructive">{error}</p>}
        {success && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">{success}</p>}
        <button className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#f5c766] px-5 text-sm font-bold text-[#263a2e] disabled:opacity-60 sm:w-auto pba-uiverse-btn pba-uiverse-btn-sm" disabled={isSaving || communities.length === 0} type="submit">
          <CreditCard className="size-4" />{isSaving ? "Menyimpan…" : "Simpan pembayaran"}
        </button>
      </form>

      <section className="space-y-2.5 lg:sticky lg:top-6">
        <div className="flex items-center justify-between">
          <div><h2 className="text-sm font-extrabold">Riwayat pembayaran</h2><p className="text-[10px] text-muted-foreground">Pencatatan terbaru</p></div>
          <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-bold">{payments.length}</span>
        </div>
        {payments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-card p-5 text-center text-xs text-muted-foreground">Belum ada pembayaran tercatat.</p>
        ) : (
          payments.map((payment) => (
            <article className="flex items-center justify-between gap-3 rounded-xl border border-[#eee7db] bg-card p-3 shadow-sm" key={payment.id}>
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#e4f3e9] text-[#35694a]"><ArrowDownLeft className="size-4" /></span>
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-extrabold lg:text-sm">{payment.communityName} · {payment.planCode}</h3>
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground lg:text-xs">
                    <CalendarDays className="size-3 shrink-0" />{new Date(`${payment.paidAt}T00:00:00Z`).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" })} · {payment.periodMonths} bulan
                  </p>
                  {payment.notes && <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{payment.notes}</p>}
                </div>
              </div>
              <p className="shrink-0 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">{formatIdr(payment.amountIdr)}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
