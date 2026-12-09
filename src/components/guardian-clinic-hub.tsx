"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyActionFeedback } from "@/components/action-feedback-provider";

type Child = { id: string; full_name: string };
type HistoryRow = {
  clinic_id: string; child_id: string; child_name: string; title: string;
  host_community_name: string; location: string; starts_at: string;
  attendance_status: string | null; summary: string | null; strengths: string | null;
  focus_areas: string | null; home_practice: string | null;
  indicator_results: Array<{ material_title: string; indicator_title: string; level_label: string; note: string }>;
};
type Candidate = {
  community_id: string; community_name: string; student_id: string;
  student_name: string; my_linked_child_id: string | null;
};
type Share = { clinic_id: string; child_id: string; community_id: string; student_id: string; revoked_at: string | null };

export function GuardianClinicHub({ childProfiles }: { childProfiles: Child[] }) {
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [childByStudent, setChildByStudent] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchHub = useCallback(async () => {
    const client = createClient();
    const [historyResult, candidateResult, shareResult] = await Promise.all([
      client.rpc("get_my_coaching_clinic_history"),
      client.rpc("get_my_coaching_clinic_link_candidates"),
      client.rpc("get_my_coaching_clinic_report_shares"),
    ]);
    return { historyResult, candidateResult, shareResult };
  }, []);

  const applyHub = useCallback(({ historyResult, candidateResult, shareResult }: Awaited<ReturnType<typeof fetchHub>>) => {
    const anyError = historyResult.error || candidateResult.error || shareResult.error;
    setError(anyError ? "Riwayat klinik atau tautan Rider belum dapat dimuat." : "");
    setHistory((historyResult.data ?? []) as HistoryRow[]);
    setCandidates((candidateResult.data ?? []) as Candidate[]);
    setShares((shareResult.data ?? []) as Share[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchHub().then((data) => { if (active) applyHub(data); });
    return () => { active = false; };
  }, [applyHub, fetchHub]);

  async function load() {
    setLoading(true);
    applyHub(await fetchHub());
  }

  async function link(candidate: Candidate) {
    const childId = childByStudent[candidate.student_id];
    if (!childId) { const message = "Pilih profil anak yang sesuai terlebih dahulu."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    setBusyKey(`link:${candidate.student_id}`); setError(""); setMessage("");
    const { error: linkError } = await createClient().rpc("link_my_coaching_clinic_rider", {
      p_community_id: candidate.community_id,
      p_student_id: candidate.student_id,
      p_child_id: childId,
    });
    setBusyKey("");
    if (linkError) { const message = "Rider belum dapat ditautkan. Pastikan admin komunitas sudah mengundang akun Anda ke Rider tersebut."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    const message = `${candidate.student_name} berhasil ditautkan ke profil anak yang dipilih.`;
    setMessage(message);
    notifyActionFeedback({ kind: "success", message });
    await load();
  }

  async function shareReport(row: HistoryRow, candidate: Candidate, shouldShare: boolean) {
    const key = `${row.clinic_id}:${candidate.community_id}`;
    setBusyKey(key); setError(""); setMessage("");
    const { error: shareError } = await createClient().rpc("set_coaching_clinic_report_share", {
      p_clinic_id: row.clinic_id,
      p_child_id: row.child_id,
      p_community_id: candidate.community_id,
      p_student_id: candidate.student_id,
      p_share: shouldShare,
    });
    setBusyKey("");
    if (shareError) { const message = "Izin berbagi belum berhasil diperbarui."; setError(message); notifyActionFeedback({ kind: "error", message }); return; }
    const message = shouldShare ? `Laporan ${row.child_name} dibagikan ke ${candidate.community_name}.` : `Akses laporan untuk ${candidate.community_name} dicabut.`;
    setMessage(message);
    notifyActionFeedback({ kind: "success", message });
    await load();
  }

  const clinicRows = history.filter((row) => Boolean(row.summary) || row.indicator_results?.length > 0);

  return <section className="space-y-4 rounded-2xl border border-[#e5e2db] bg-white p-5 dark:border-[#28352e] dark:bg-[#161f1b] sm:p-6">
    <div><h2 className="text-lg font-black">Coaching Clinic lintas komunitas</h2><p className="mt-1 text-sm text-muted-foreground">Tautkan Rider yang sudah diundang, lihat laporan dan nilai indikator, lalu pilih sendiri komunitas mana yang boleh membacanya.</p></div>
    {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>{error || message}</p>}
    {loading ? <p className="text-sm text-muted-foreground">Memuat riwayat klinik…</p> : clinicRows.length === 0 ? <p className="rounded-xl bg-[#f7f5f0] p-4 text-sm text-muted-foreground dark:bg-muted/30">Belum ada laporan Coaching Clinic untuk profil anak di akun ini.</p> : <div className="space-y-4">{clinicRows.map((row) => {
      const eligibleCandidates = candidates.filter((candidate) => candidate.my_linked_child_id === row.child_id || candidate.my_linked_child_id === null);
      return <article className="rounded-xl border border-[#e8e2d8] p-4 dark:border-border" key={`${row.clinic_id}:${row.child_id}`}>
        <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wide text-[#a06a13]">{row.host_community_name} · {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(row.starts_at))}</p><h3 className="mt-1 font-black">{row.title} · {row.child_name}</h3><p className="text-xs text-muted-foreground">{row.location}{row.attendance_status ? ` · ${row.attendance_status === "present" ? "Hadir" : "Tidak hadir"}` : ""}</p></div></div>
        {row.summary && <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{row.summary}</p>}
        {row.strengths && <p className="mt-3 text-sm"><strong>Kekuatan:</strong> {row.strengths}</p>}
        {row.focus_areas && <p className="mt-2 text-sm"><strong>Fokus berikutnya:</strong> {row.focus_areas}</p>}
        {row.home_practice && <p className="mt-2 text-sm"><strong>Latihan di rumah:</strong> {row.home_practice}</p>}
        {row.indicator_results?.length > 0 && <div className="mt-4 space-y-2 rounded-lg bg-[#f7f5f0] p-3 dark:bg-muted/30"><h4 className="text-sm font-black">Hasil materi dan indikator</h4>{row.indicator_results.map((result, index) => <div className="text-sm" key={`${result.material_title}:${result.indicator_title}:${index}`}><p><strong>{result.material_title} · {result.indicator_title}:</strong> {result.level_label}</p>{result.note && <p className="text-xs text-muted-foreground">Catatan coach: {result.note}</p>}</div>)}</div>}
        <div className="mt-4 border-t border-[#eee9e0] pt-3"><p className="text-xs font-bold uppercase tracking-wide">Izin berbagi ke komunitas asal</p>
          {eligibleCandidates.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Belum ada Rider tertaut ke akun wali ini. Minta admin komunitas asal mengundang akun email yang sama ke Rider.</p> : <div className="mt-2 space-y-2">{eligibleCandidates.map((candidate) => {
            const linked = candidate.my_linked_child_id === row.child_id;
            const activeShare = shares.some((share) => share.clinic_id === row.clinic_id && share.child_id === row.child_id && share.community_id === candidate.community_id && share.revoked_at === null);
            if (!linked) return <div className="flex flex-col gap-2 rounded-lg bg-[#f7f5f0] p-3 sm:flex-row sm:items-center dark:bg-muted/30" key={candidate.student_id}><div className="min-w-0 flex-1"><p className="text-sm font-bold">{candidate.student_name} · {candidate.community_name}</p><p className="text-xs text-muted-foreground">Pilih profil anak yang sama untuk menautkan Rider ini.</p></div><select aria-label={`Pilih profil anak untuk ${candidate.student_name}`} className="min-h-10 rounded-lg border border-[#ddd8cd] bg-white px-2 text-sm dark:border-border dark:bg-background" onChange={(event) => setChildByStudent((current) => ({ ...current, [candidate.student_id]: event.target.value }))} value={childByStudent[candidate.student_id] ?? ""}><option value="">Pilih profil anak</option>{childProfiles.map((child) => <option key={child.id} value={child.id}>{child.full_name}</option>)}</select><button className="min-h-10 rounded-lg bg-[#204b35] px-3 text-xs font-bold text-white disabled:opacity-50 pba-uiverse-btn pba-uiverse-btn-sm" disabled={busyKey === `link:${candidate.student_id}`} onClick={() => void link(candidate)} type="button">Tautkan Rider</button></div>;
            return <div className="flex flex-col gap-2 rounded-lg bg-[#f7f5f0] p-3 sm:flex-row sm:items-center sm:justify-between dark:bg-muted/30" key={candidate.student_id}><div><p className="text-sm font-bold">{candidate.student_name} · {candidate.community_name}</p><p className="text-xs text-muted-foreground">{activeShare ? "Komunitas ini dapat membaca laporan klinik Rider." : "Laporan hanya dapat dibaca akun wali sampai Anda memberi izin."}</p></div><button className={`min-h-10 rounded-lg px-3 text-xs font-bold ${activeShare ? "border border-red-200 text-red-700" : "bg-[#204b35] text-white"} pba-uiverse-btn pba-uiverse-btn-sm pba-uiverse-btn-danger`} disabled={busyKey === `${row.clinic_id}:${candidate.community_id}`} onClick={() => void shareReport(row, candidate, !activeShare)} type="button">{busyKey === `${row.clinic_id}:${candidate.community_id}` ? "Menyimpan…" : activeShare ? "Cabut izin" : "Bagikan laporan"}</button></div>;
          })}</div>}
        </div>
      </article>;
    })}</div>}
    <p className="text-xs text-muted-foreground">Laporan klinik dibaca sebagai catatan terpisah. Laporan tidak menambah atau mengubah penilaian dan level Rider di komunitas.</p>
  </section>;
}
