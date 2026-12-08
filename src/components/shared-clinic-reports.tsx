"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type SharedReport = {
  clinic_id: string; title: string; host_community_name: string; location: string;
  starts_at: string; attendance_status: string | null; summary: string | null;
  strengths: string | null; focus_areas: string | null; home_practice: string | null;
  indicator_results: Array<{ material_title: string; indicator_title: string; level_label: string; note: string }>;
};

export function SharedClinicReports({ communityId, studentId }: { communityId: string; studentId: string }) {
  const [reports, setReports] = useState<SharedReport[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    void createClient().rpc("get_shared_coaching_clinic_reports", {
      p_community_id: communityId, p_student_id: studentId,
    }).then(({ data, error }) => {
      if (!active) return;
      setReports(error ? [] : (data ?? []) as SharedReport[]);
      setLoaded(true);
    });
    return () => { active = false; };
  }, [communityId, studentId]);

  if (!loaded || reports.length === 0) return null;
  return <section className="mt-5 rounded-2xl border border-[#e7dfcc] bg-[#fffdf7] p-4 dark:border-border dark:bg-card sm:p-5">
    <p className="text-[10px] font-black uppercase tracking-[.14em] text-[#a06a13]">Dibagikan wali</p>
    <h2 className="mt-1 text-lg font-black">Riwayat Coaching Clinic</h2>
    <p className="mt-1 text-xs text-muted-foreground">Catatan coach tamu ditampilkan terpisah dan tidak mengubah penilaian kurikulum komunitas.</p>
    <div className="mt-4 space-y-3">{reports.map((report) => <article className="rounded-xl border border-[#eee8dc] bg-white p-4 dark:border-border dark:bg-background" key={report.clinic_id}>
      <p className="text-xs font-bold text-muted-foreground">{report.host_community_name} · {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(report.starts_at))} · {report.location}</p>
      <h3 className="mt-1 font-extrabold">{report.title}</h3>
      {report.attendance_status && <p className="mt-1 text-xs text-muted-foreground">{report.attendance_status === "present" ? "Hadir" : "Tidak hadir"}</p>}
      {report.summary && <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{report.summary}</p>}
      {report.strengths && <p className="mt-2 text-sm"><strong>Kekuatan:</strong> {report.strengths}</p>}
      {report.focus_areas && <p className="mt-2 text-sm"><strong>Fokus latihan berikutnya:</strong> {report.focus_areas}</p>}
      {report.home_practice && <p className="mt-2 text-sm"><strong>Latihan di rumah:</strong> {report.home_practice}</p>}
      {report.indicator_results?.length > 0 && <div className="mt-4 space-y-2 rounded-lg bg-[#f7f5f0] p-3 dark:bg-muted/30"><h4 className="text-sm font-black">Hasil materi dan indikator</h4>{report.indicator_results.map((result, index) => <div className="text-sm" key={`${result.material_title}:${result.indicator_title}:${index}`}><p><strong>{result.material_title} · {result.indicator_title}:</strong> {result.level_label}</p>{result.note && <p className="text-xs text-muted-foreground">Catatan coach: {result.note}</p>}</div>)}</div>}
    </article>)}</div>
  </section>;
}
