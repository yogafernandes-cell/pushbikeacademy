import { ProgressAutoRefresh } from "@/components/progress-auto-refresh";
import { ProgressReportButton, type ProgressCsvExportData } from "@/components/progress-report-button";
import { Heart } from "lucide-react";

export type ProgressResult = {
  id: string;
  indicatorId: string;
  valueNum: number | null;
  valueText: string | null;
  conditionNote: string | null;
  assessedAt: string;
};

export type ProgressIndicator = {
  id: string;
  name: string;
  type: "score" | "checklist" | "rubric" | "measured";
  unit: string | null;
  direction: "higher_better" | "lower_better";
  target: number | null;
  config: unknown;
  isArchived: boolean;
};

export type ProgressSkill = {
  id: string;
  name: string;
  sortOrder: number;
  indicators: ProgressIndicator[];
};

export type ProgressLevel = {
  id: string;
  name: string;
  sortOrder: number;
  passRule: unknown;
  skills: ProgressSkill[];
};

export type ProgressStudent = {
  id: string;
  name: string;
  nickname: string | null;
  isActive: boolean;
  currentLevelId: string | null;
};

export type ProgressNote = {
  id: string;
  body: string;
  createdAt: string;
};

export type ProgressRecommendation = {
  id: string;
  customText: string | null;
  note: string | null;
  createdAt: string;
  exercise: {
    name: string;
    description: string | null;
    dosage: string | null;
  } | null;
};

export type ProgressRace = {
  id: string;
  eventName: string;
  eventDate: string;
  category: string | null;
  position: string | null;
  notes: string | null;
};

export type ProgressRaceEvent = {
  id: string;
  title: string;
  eventDate: string;
  location: string;
  categoryInfo: string;
  registrationUrl: string;
  notes: string;
};

type ProgressViewProps = {
  communityId: string;
  communityName: string;
  students: ProgressStudent[];
  selectedStudent: ProgressStudent | null;
  levels: ProgressLevel[];
  results: ProgressResult[];
  notes: ProgressNote[];
  recommendations: ProgressRecommendation[];
  races?: ProgressRace[];
  raceEvents?: ProgressRaceEvent[];
  startDate: string;
  endDate: string;
  dateRangeError: boolean;
  showCsvExport?: boolean;
  profileMode?: boolean;
  lockStudentSelection?: boolean;
};

type IndicatorStatus = "achieved" | "almost" | "not_yet" | "no_target";

function readObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}
function rubricLabels(indicator: ProgressIndicator) {
  const levels = readObject(indicator.config).levels;
  return Array.isArray(levels)
    ? levels.filter((level): level is string => typeof level === "string" && Boolean(level.trim())).map((level) => level.trim())
    : [];
}

function indicatorResults(indicator: ProgressIndicator, results: ProgressResult[]) {
  return results.filter((result) => result.indicatorId === indicator.id);
}

function latestResult(results: ProgressResult[]) {
  return results[results.length - 1] ?? null;
}

function statusFor(indicator: ProgressIndicator, result: ProgressResult | null): IndicatorStatus {
  if (!result || result.valueNum === null) return "not_yet";
  if (indicator.type === "checklist") return result.valueNum === 1 ? "achieved" : "not_yet";
  if (indicator.target === null) return "no_target";
  if (indicator.type === "rubric") return result.valueNum >= indicator.target ? "achieved" : "not_yet";
  if (indicator.direction === "higher_better") {
    if (result.valueNum >= indicator.target) return "achieved";
    return indicator.target > 0 && result.valueNum >= indicator.target * 0.8 ? "almost" : "not_yet";
  }
  if (result.valueNum <= indicator.target) return "achieved";
  return indicator.target > 0 && result.valueNum <= indicator.target * 1.25 ? "almost" : "not_yet";
}

function bestResult(indicator: ProgressIndicator, results: ProgressResult[]) {
  const numericResults = results.filter((result) => result.valueNum !== null);
  if (numericResults.length === 0) return null;
  return numericResults.reduce((best, current) => {
    if (indicator.direction === "lower_better") {
      return current.valueNum! < best.valueNum! ? current : best;
    }
    return current.valueNum! > best.valueNum! ? current : best;
  });
}

function isNewRecord(indicator: ProgressIndicator, results: ProgressResult[]) {
  const latest = latestResult(results);
  if (!latest || latest.valueNum === null) return false;
  const previousBest = bestResult(indicator, results.slice(0, -1));
  if (!previousBest || previousBest.valueNum === null) return false;
  return indicator.direction === "lower_better"
    ? latest.valueNum < previousBest.valueNum
    : latest.valueNum > previousBest.valueNum;
}

function resultLabel(result: ProgressResult | null, indicator: ProgressIndicator) {
  if (!result || result.valueNum === null) return result?.valueText ?? "Belum dinilai";
  if (indicator.type === "checklist") return result.valueNum === 1 ? "Bisa" : "Belum bisa";
  if (indicator.type === "rubric") return result.valueText ?? rubricLabels(indicator)[result.valueNum - 1] ?? `Tahap ${result.valueNum}`;
  return `${result.valueNum}${indicator.unit ? ` ${indicator.unit}` : ""}`;
}

function statusLabel(status: IndicatorStatus) {
  return {
    achieved: "Tercapai",
    almost: "Hampir",
    not_yet: "Belum",
    no_target: "Target belum diatur",
  }[status];
}

function statusClassName(status: IndicatorStatus) {
  return {
    achieved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
    almost: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100",
    not_yet: "bg-muted text-muted-foreground",
    no_target: "bg-muted text-muted-foreground",
  }[status];
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function buildProgressCsvExport(
  reportStudent: ProgressStudent,
  levels: ProgressLevel[],
  results: ProgressResult[],
  notes: ProgressNote[],
  recommendations: ProgressRecommendation[],
  races: ProgressRace[],
  raceEvents: ProgressRaceEvent[],
  startDate: string,
  endDate: string,
): ProgressCsvExportData {
  const indicatorDetails = new Map<string, {
    levelName: string;
    skillName: string;
    indicator: ProgressIndicator;
  }>();
  for (const level of levels) {
    for (const skill of level.skills) {
      for (const indicator of skill.indicators) {
        indicatorDetails.set(indicator.id, {
          levelName: level.name,
          skillName: skill.name,
          indicator,
        });
      }
    }
  }

  const otherRow = (
    type: string,
    date: string,
    activity: string,
    category: string,
    notes: string | null | undefined,
    link = "",
  ) => [
    type,
    reportStudent.name,
    date,
    "",
    "",
    activity,
    "",
    "",
    "",
    "",
    "",
    category,
    notes ?? "",
    link,
  ];

  const rows: Array<Array<string | number | null>> = results.map((result) => {
    const detail = indicatorDetails.get(result.indicatorId);
    const indicatorStatus = detail
      ? statusLabel(statusFor(detail.indicator, latestResult(indicatorResults(detail.indicator, results))))
      : "";
    return [
      "Penilaian",
      reportStudent.name,
      formatDate(result.assessedAt),
      detail?.levelName ?? "",
      detail?.skillName ?? "",
      detail?.indicator.name ?? "",
      detail ? resultLabel(result, detail.indicator) : result.valueText ?? result.valueNum ?? "",
      detail?.indicator.unit ?? "",
      detail?.indicator.target ?? "",
      detail ? (detail.indicator.direction === "higher_better" ? "Makin besar lebih baik" : "Makin kecil lebih baik") : "",
      indicatorStatus,
      "",
      result.conditionNote,
      "",
    ];
  });

  rows.push(...notes.map((note) =>
    otherRow("Catatan coach", formatDate(note.createdAt), "", "", note.body),
  ));
  rows.push(...recommendations.map((recommendation) =>
    otherRow(
      "Latihan di rumah",
      formatDate(recommendation.createdAt),
      recommendation.exercise?.name ?? recommendation.customText ?? "Latihan",
      "",
      [
        recommendation.exercise?.description,
        recommendation.exercise?.dosage ? `Dosis: ${recommendation.exercise.dosage}` : "",
        recommendation.note,
      ].filter(Boolean).join("; "),
    ),
  ));
  rows.push(...races.map((race) =>
    otherRow(
      "Lomba",
      race.eventDate,
      race.eventName,
      [race.category, race.position].filter(Boolean).join(" / "),
      race.notes,
    ),
  ));
  rows.push(...raceEvents.map((event) =>
    otherRow(
      "Agenda lomba",
      event.eventDate,
      event.title,
      [event.location, event.categoryInfo].filter(Boolean).join(" / "),
      event.notes,
      event.registrationUrl,
    ),
  ));

  const studentSlug = reportStudent.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rider";
  const period = startDate || endDate ? `${startDate || "awal"}-${endDate || "akhir"}` : "semua-periode";
  return {
    filename: `rapor-progres-${studentSlug}-${period}.csv`,
    headers: ["Jenis Data", "Nama Rider", "Tanggal", "Level", "Skill", "Indikator / Kegiatan", "Nilai", "Satuan", "Target", "Arah target", "Status", "Kategori / Posisi", "Catatan / Keterangan", "Tautan"],
    rows,
  };
}

export function ProgressView({ communityId, communityName, students, selectedStudent, levels, results, notes, recommendations, races = [], raceEvents = [], startDate, endDate, dateRangeError, showCsvExport = true, profileMode = false, lockStudentSelection = false }: ProgressViewProps) {
  const isDateFiltered = !dateRangeError && Boolean(startDate || endDate);
  const currentLevel = levels.find((level) => level.id === selectedStudent?.currentLevelId) ?? null;
  const currentLevelIndicators = currentLevel?.skills.flatMap((skill) => skill.indicators).filter((indicator) => !indicator.isArchived) ?? [];
  const currentLevelArchivedCount = currentLevel?.skills.flatMap((skill) => skill.indicators).filter((indicator) => indicator.isArchived).length ?? 0;
  const skillProgress = currentLevel?.skills.map((skill) => {
    const activeIndicators = skill.indicators.filter((indicator) => !indicator.isArchived);
    const archivedCount = skill.indicators.filter((indicator) => indicator.isArchived).length;
    const assessedCount = activeIndicators.filter((indicator) => indicatorResults(indicator, results).length > 0).length;
    const achievedCount = activeIndicators.filter((indicator) =>
      statusFor(indicator, latestResult(indicatorResults(indicator, results))) === "achieved",
    ).length;
    return {
      id: skill.id,
      name: skill.name,
      totalCount: activeIndicators.length,
      archivedCount,
      assessedCount,
      achievedCount,
      percent: activeIndicators.length > 0 ? Math.round((achievedCount / activeIndicators.length) * 100) : null,
    };
  }) ?? [];
  const achievedCount = currentLevelIndicators.filter((indicator) =>
    statusFor(indicator, latestResult(indicatorResults(indicator, results))) === "achieved",
  ).length;
  const currentLevelProgress = currentLevelIndicators.length > 0
    ? Math.round((achievedCount / currentLevelIndicators.length) * 100)
    : 0;
  const passRule = readObject(currentLevel?.passRule);
  const meetsPassRule = passRule.type === "all_indicators"
    && currentLevelIndicators.length > 0
    && achievedCount === currentLevelIndicators.length;
  const currentLevelIndex = currentLevel ? levels.findIndex((level) => level.id === currentLevel.id) : -1;
  const nextLevel = currentLevelIndex >= 0 ? levels[currentLevelIndex + 1] ?? null : null;
  const latestStudentResult = results[results.length - 1] ?? null;

  if (!selectedStudent) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
        <h2 className="font-semibold">Belum ada Rider tertaut</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Hubungi admin komunitas untuk menautkan akun Anda ke data Rider.</p>
      </div>
    );
  }

  const reportStudent = selectedStudent;
  const exportData = showCsvExport
    ? buildProgressCsvExport(
      reportStudent,
      levels,
      results,
      notes,
      recommendations,
      races,
      raceEvents,
      startDate,
      endDate,
    )
    : null;

  return (
    <div className="space-y-4">
      {!isDateFiltered && <ProgressAutoRefresh
        communityId={communityId}
        latestResult={latestStudentResult}
        studentId={selectedStudent.id}
      />}
      <section aria-labelledby="level-progress-heading" className="space-y-4">
        <div className="rounded-3xl bg-[#203c30] p-5 text-white shadow-[0_20px_50px_-30px_rgba(35,57,45,.5)] dark:border dark:border-[#2f5242] dark:shadow-none sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#b6d6a6]">
                Ringkasan progres · {communityName}
              </p>
              <h2 className="mt-1.5 truncate text-2xl font-black tracking-tight sm:text-3xl" id="level-progress-heading">
                {selectedStudent.nickname || selectedStudent.name}
              </h2>
              {!selectedStudent.isActive && (
                <p className="mt-1 text-xs text-white/75">Rider nonaktif · riwayat tetap tersedia.</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {currentLevel && (
                <span className="rounded-full bg-[#f4c66f] px-3 py-1 text-xs font-extrabold text-[#26382c]">
                  {currentLevel.name}
                </span>
              )}
              <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${selectedStudent.isActive ? "bg-white/15 text-[#b6d6a6]" : "bg-white/10 text-white/70"}`}>
                {selectedStudent.isActive ? "Rider aktif" : "Riwayat Rider"}
              </span>
            </div>
          </div>
          {currentLevel && (
            <div className="mt-4">
              <div className="flex items-center justify-between gap-3 text-xs text-white/85">
                <span className="font-semibold">Progres level</span>
                <span className="font-bold tabular-nums">{achievedCount}/{currentLevelIndicators.length} indikator · {currentLevelProgress}%</span>
              </div>
              <div aria-label={`Progres level ${currentLevelProgress}%`} className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemax={100} aria-valuemin={0} aria-valuenow={currentLevelProgress}>
                <div className="h-full rounded-full bg-[#f4c66f] transition-all" style={{ width: `${currentLevelProgress}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">

        {currentLevel ? (
          <>
            {currentLevelIndicators.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{currentLevelArchivedCount > 0 ? "Semua indikator level ini sudah diarsipkan." : "Level ini belum memiliki indikator."}</p>
            ) : (
              <div className="mt-5 rounded-2xl border border-border p-3 sm:p-5">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold">Capaian indikator</p>
                    <p className="mt-1 text-xs text-muted-foreground">Persentase indikator tercapai per skill</p>
                  </div>
                  <span className="shrink-0 rounded-xl bg-muted px-2.5 py-2 text-[11px] font-bold text-muted-foreground sm:px-3 sm:text-xs">
                    {achievedCount}/{currentLevelIndicators.length} tercapai
                  </span>
                </div>
                {skillProgress.length > 0 ? (
                  <div aria-label="Capaian indikator per skill" className="mt-3 space-y-2" role="list">
                    {skillProgress.map((skill) => (
                      <div className="rounded-xl bg-[#f7f5f0] p-2.5 dark:bg-muted" key={`summary-${skill.id}`} role="listitem" title={`${skill.name}: ${skill.percent === null ? "belum ada indikator aktif" : `${skill.percent}% indikator tercapai`}`}>
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="min-w-0 truncate font-bold">{skill.name}</span>
                          <span className="shrink-0 font-extrabold tabular-nums">{skill.percent === null ? "Belum dinilai" : `${skill.percent}%`}</span>
                        </div>
                        <div aria-label={`${skill.percent ?? 0}% tercapai`} className="mt-2 h-2 overflow-hidden rounded-full bg-white dark:bg-background" role="progressbar" aria-valuemax={100} aria-valuemin={0} aria-valuenow={skill.percent ?? 0}>
                          {skill.percent !== null && <div className="h-full rounded-full bg-[#6d9864] transition-[width]" style={{ width: `${skill.percent}%` }} />}
                        </div>
                        <p className="mt-1 text-[10px] text-muted-foreground">{skill.achievedCount}/{skill.totalCount} indikator tercapai · {skill.assessedCount}/{skill.totalCount} dinilai</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Level ini belum memiliki skill.</p>
                )}
                <p className="mt-2 text-[10px] text-muted-foreground">Persentase menunjukkan indikator yang tercapai dari tiap skill, bukan nilai latihan gabungan.</p>
              </div>
            )}

            {meetsPassRule && nextLevel && (
              <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
                Rider memenuhi syarat naik ke {nextLevel.name}. Kenaikan level tetap dikonfirmasi admin atau coach.
              </p>
            )}
            {meetsPassRule && !nextLevel && (
              <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
                Semua indikator level ini tercapai. Rider berada di level tertinggi yang tersedia.
              </p>
            )}

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {skillProgress.map((skill) => {
                const skillLabel = skill.totalCount === 0
                  ? skill.archivedCount > 0 ? "Riwayat diarsipkan" : "Belum ada indikator"
                  : skill.achievedCount === skill.totalCount
                    ? "Tuntas"
                    : skill.assessedCount > 0
                      ? "Berproses"
                      : "Belum dinilai";
                return (
                  <div className="rounded-xl border border-border px-4 py-3" key={skill.id}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium">{skill.name}</p>
                      <span className="shrink-0 text-xs text-muted-foreground">{skillLabel}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{skill.achievedCount} dari {skill.totalCount} indikator aktif tercapai</p>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="mt-5 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">Level Rider belum ditentukan. Hubungi admin komunitas.</p>
        )}
        <div className="mt-4 flex min-w-0 items-center gap-3 rounded-2xl bg-[#f8f7f1] p-3 dark:bg-[#1b2420] sm:p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f1dfb9] text-[#806632] dark:bg-[#3a301c] dark:text-[#f4c66f]"><Heart aria-hidden="true" size={18} /></div>
          <div className="min-w-0"><p className="text-xs font-extrabold">Orang tua bisa ikut memantau</p><p className="mt-1 text-[11px] text-muted-foreground">Nilai dan progres mengikuti penilaian coach di komunitas.</p></div>
        </div>
        </div>
      </section>

      <section aria-labelledby="history-heading">
        <div>
          <h2 className="text-xl font-semibold" id="history-heading">Kurikulum dan riwayat</h2>
          <p className="mt-1 text-sm text-muted-foreground">Lihat nilai terbaru, rekor pribadi, tren, dan riwayat setiap indikator.</p>
        </div>
        {levels.length > 0 ? (
          <div className="mt-4 space-y-3">
            {levels.map((level) => {
              const activeIndicators = level.skills.flatMap((skill) => skill.indicators).filter((indicator) => !indicator.isArchived);
              const archivedCount = level.skills.flatMap((skill) => skill.indicators).filter((indicator) => indicator.isArchived).length;
              const levelAchieved = activeIndicators.filter((indicator) =>
                statusFor(indicator, latestResult(indicatorResults(indicator, results))) === "achieved",
              ).length;
              const totalIndicators = activeIndicators.length;
              const isCurrent = level.id === selectedStudent.currentLevelId;
              return (
                <details className="rounded-2xl border border-border bg-card" key={level.id} open={isCurrent}>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
                    <span>
                      <span className="block font-semibold">{level.name}{isCurrent ? " · Level saat ini" : ""}</span>
                      <span className="mt-1 block text-sm font-normal text-muted-foreground">{levelAchieved} dari {totalIndicators} indikator aktif tercapai{archivedCount > 0 ? ` · ${archivedCount} diarsipkan` : ""}</span>
                    </span>
                    <span aria-hidden="true" className="text-sm text-muted-foreground">Lihat indikator</span>
                  </summary>
                  <div className="space-y-5 border-t border-border p-4 sm:p-6">
                    {level.skills.length > 0 ? level.skills.map((skill) => (
                      <section aria-label={skill.name} className="space-y-3" key={skill.id}>
                        <h3 className="font-semibold">{skill.name}</h3>
                        {skill.indicators.length > 0 ? skill.indicators.map((indicator) => (
                          <IndicatorProgressCard dateFiltered={isDateFiltered} indicator={indicator} key={indicator.id} results={indicatorResults(indicator, results)} />
                        )) : <p className="text-sm text-muted-foreground">Skill ini belum memiliki indikator.</p>}
                      </section>
                    )) : <p className="text-sm text-muted-foreground">Level ini belum memiliki skill.</p>}
                  </div>
                </details>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">Kurikulum komunitas belum tersedia.</p>
        )}
      </section>

      <section aria-labelledby="coach-notes-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-semibold" id="coach-notes-heading">Catatan coach</h2>
        {notes.length > 0 ? (
          <div className="mt-4 space-y-3">
            {notes.map((note) => <article className="rounded-xl border border-border p-4" key={note.id}>
              <p className="whitespace-pre-wrap text-sm leading-6">{note.body}</p>
              <time className="mt-2 block text-xs text-muted-foreground" dateTime={note.createdAt}>{formatDate(note.createdAt)}</time>
            </article>)}
          </div>
        ) : <p className="mt-3 text-sm text-muted-foreground">Belum ada catatan yang dibagikan coach.</p>}
      </section>

      <section aria-labelledby="home-exercises-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-semibold" id="home-exercises-heading">Latihan di rumah</h2>
        {recommendations.length > 0 ? (
          <div className="mt-4 space-y-3">
            {recommendations.map((recommendation) => <article className="rounded-xl border border-border p-4" key={recommendation.id}>
              <h3 className="font-semibold">{recommendation.exercise?.name ?? recommendation.customText ?? "Latihan"}</h3>
              {recommendation.exercise?.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{recommendation.exercise.description}</p>}
              {recommendation.exercise?.dosage && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">Dosis: {recommendation.exercise.dosage}</p>}
              {recommendation.note && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{recommendation.note}</p>}
              <time className="mt-3 block text-xs text-muted-foreground" dateTime={recommendation.createdAt}>{formatDate(recommendation.createdAt)}</time>
            </article>)}
          </div>
        ) : <p className="mt-3 text-sm text-muted-foreground">Belum ada rekomendasi latihan.</p>}
        <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          Latihan sebaiknya didampingi orang tua dan disesuaikan dengan kondisi anak.
        </p>
      </section>

      <section aria-labelledby="races-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-semibold" id="races-heading">Riwayat Lomba &amp; Podium</h2>
        {races.length > 0 ? (
          <div className="mt-4 space-y-3">
            {races.map((race) => (
              <article className="rounded-xl border border-border p-4" key={race.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{race.eventName}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {new Date(`${race.eventDate}T12:00:00Z`).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      })}
                      {race.category && ` · ${race.category}`}
                    </p>
                  </div>
                  {race.position && (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                      {race.position}
                    </span>
                  )}
                </div>
                {race.notes && <p className="mt-2 text-sm text-muted-foreground">{race.notes}</p>}
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Belum ada catatan lomba.</p>
        )}
      </section>

      {raceEvents.length > 0 && (
        <section aria-labelledby="upcoming-races-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-semibold" id="upcoming-races-heading">Agenda Lomba Mendatang</h2>
          <div className="mt-4 space-y-3">
            {raceEvents.map((ev) => (
              <article className="rounded-xl border border-border p-4" key={ev.id}>
                <h3 className="font-semibold">{ev.title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(`${ev.eventDate}T12:00:00Z`).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                  {ev.location && ` · ${ev.location}`}
                  {ev.categoryInfo && ` · ${ev.categoryInfo}`}
                </p>
                {ev.notes && <p className="mt-2 text-sm text-muted-foreground">{ev.notes}</p>}
                {ev.registrationUrl && (
                  <a
                    className="mt-2 inline-block text-xs font-semibold text-primary underline"
                    href={ev.registrationUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    Buka link pendaftaran EO
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Filter periode dan cetak rapor" className="print-hidden space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <form action={`/communities/${communityId}/progress`} className="flex flex-wrap items-end gap-3" method="get">
          {profileMode && <input name="profile" type="hidden" value="1" />}
          {profileMode || lockStudentSelection ? (
            <>
              <input name="student" type="hidden" value={selectedStudent.id} />
              <p className="min-h-11 flex-1 content-center text-sm font-semibold">Rider: {selectedStudent.nickname || selectedStudent.name}</p>
            </>
          ) : (
            <label className="grid min-w-56 flex-1 gap-2 text-sm font-medium">
              Pilih Rider
              <select className="h-11 rounded-xl border border-input bg-background px-4" defaultValue={selectedStudent.id} name="student">
                {students.map((student) => (
                  <option key={student.id} value={student.id}>{student.nickname || student.name}{student.isActive ? "" : " · Nonaktif"}</option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-2 text-sm font-medium">
            Dari tanggal
            <input className="h-11 rounded-xl border border-input bg-background px-3" defaultValue={startDate} name="startDate" type="date" />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Sampai tanggal
            <input className="h-11 rounded-xl border border-input bg-background px-3" defaultValue={endDate} name="endDate" type="date" />
          </label>
          <button className="pba-uiverse-btn pba-uiverse-btn-sm" type="submit">
            Tampilkan rapor
          </button>
        </form>
        {dateRangeError && <p aria-live="polite" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Rentang tanggal tidak valid. Periksa tanggal mulai dan akhir.</p>}
        <p className="text-xs text-muted-foreground">Periode rapor: {dateRangeError ? "rentang tidak diterapkan" : formatDateRange(startDate, endDate)}.{!isDateFiltered ? " Progres diperbarui otomatis secara berkala setelah penilaian baru masuk." : " Status dan riwayat dihitung dari periode ini."}</p>
        <ProgressReportButton exportData={exportData} />
      </section>
    </div>
  );
}

function IndicatorProgressCard({ indicator, results, dateFiltered }: { indicator: ProgressIndicator; results: ProgressResult[]; dateFiltered: boolean }) {
  const latest = latestResult(results);
  const best = bestResult(indicator, results);
  const status = statusFor(indicator, latest);
  const isNew = !dateFiltered && isNewRecord(indicator, results);
  const recentResults = [...results].reverse().slice(0, 10);

  return (
    <details className="rounded-xl border border-border p-4">
      <summary className="cursor-pointer list-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">{indicator.name}{indicator.isArchived && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">Diarsipkan</span>}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Terbaru: {resultLabel(latest, indicator)} · {dateFiltered ? "Terbaik periode" : "PR"}: {resultLabel(best, indicator)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClassName(status)}`}>{statusLabel(status)}</span>
            {isNew && <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Rekor baru!</span>}
          </div>
        </div>
      </summary>

      <div className="mt-4 border-t border-border pt-4">
        {indicator.type === "score" || indicator.type === "measured"
          ? <NumericTrend indicator={indicator} results={results} />
          : indicator.type === "rubric"
            ? <RubricProgress indicator={indicator} latest={latest} />
            : <ChecklistProgress results={results} />}

        <h4 className="mt-5 text-sm font-semibold">Riwayat penilaian</h4>
        {recentResults.length > 0 ? (
          <ol className="mt-2 space-y-2">
            {recentResults.map((result) => (
              <li className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm" key={result.id}>
                <span className="font-medium">{resultLabel(result, indicator)}</span>
                <time className="text-muted-foreground" dateTime={result.assessedAt}>{formatDate(result.assessedAt)}</time>
                {result.conditionNote && <span className="w-full text-muted-foreground">Kondisi: {result.conditionNote}</span>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Belum ada hasil penilaian.</p>
        )}
      </div>
    </details>
  );
}

function NumericTrend({ indicator, results }: { indicator: ProgressIndicator; results: ProgressResult[] }) {
  const points = results.filter((result) => result.valueNum !== null).slice(-12);
  if (points.length === 0) return <p className="text-sm text-muted-foreground">Grafik muncul setelah penilaian pertama.</p>;

  const values = points.map((point) => point.valueNum!);
  if (indicator.target !== null) values.push(indicator.target);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const padding = (max - min) * 0.12;
  min -= padding;
  max += padding;
  const x = (index: number) => 24 + (points.length === 1 ? 136 : (index / (points.length - 1)) * 272);
  const y = (value: number) => 112 - ((value - min) / (max - min)) * 88;
  const linePoints = points.map((point, index) => `${x(index)},${y(point.valueNum!)}`).join(" ");
  const targetY = indicator.target === null ? null : y(indicator.target);

  return (
    <div>
      <svg aria-label={`Grafik tren ${indicator.name}`} className="h-36 w-full overflow-visible text-primary" role="img" viewBox="0 0 320 140">
        <line className="stroke-border" strokeWidth="1" x1="18" x2="302" y1="112" y2="112" />
        {targetY !== null && <line className="stroke-amber-600" strokeDasharray="5 4" strokeWidth="2" x1="18" x2="302" y1={targetY} y2={targetY} />}
        {points.length > 1 && <polyline fill="none" points={linePoints} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />}
        {points.map((point, index) => <circle className="fill-background stroke-primary" key={point.id} r="4" cx={x(index)} cy={y(point.valueNum!)} strokeWidth="2" />)}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>12 penilaian terbaru</span>
        {indicator.target !== null && <span><span aria-hidden="true" className="mr-1 inline-block w-4 border-t-2 border-dashed border-amber-600 align-middle" />Target {indicator.target}{indicator.unit ? ` ${indicator.unit}` : ""}</span>}
      </div>
    </div>
  );
}

function RubricProgress({ indicator, latest }: { indicator: ProgressIndicator; latest: ProgressResult | null }) {
  const labels = rubricLabels(indicator);
  const currentStage = latest?.valueNum ?? 0;
  if (labels.length === 0) return <p className="text-sm text-muted-foreground">Tahap rubrik belum tersedia.</p>;
  return (
    <div>
      <p className="text-sm text-muted-foreground">Tahap terbaru</p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {labels.map((label, index) => {
          const stage = index + 1;
          const isCurrent = stage === currentStage;
          const isPassed = stage < currentStage;
          return (
            <li className={`rounded-xl border px-3 py-2 text-sm ${isCurrent ? "border-primary bg-primary/10 font-semibold" : isPassed ? "border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30" : "border-border text-muted-foreground"}`} key={`${stage}:${label}`}>
              {stage}. {label}{isCurrent ? " · Terbaru" : ""}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ChecklistProgress({ results }: { results: ProgressResult[] }) {
  const recent = results.slice(-8);
  if (recent.length === 0) return <p className="text-sm text-muted-foreground">Ceklis muncul setelah penilaian pertama.</p>;
  return (
    <div>
      <p className="text-sm text-muted-foreground">8 penilaian ceklis terbaru</p>
      <ol className="mt-2 flex flex-wrap gap-2">
        {recent.map((result) => {
          const passed = result.valueNum === 1;
          return <li className={`rounded-lg px-3 py-2 text-sm font-medium ${passed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200" : "bg-muted text-muted-foreground"}`} key={result.id}>
            <time dateTime={result.assessedAt}>{new Date(result.assessedAt).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" })}</time> · {passed ? "✓ Bisa" : "Belum bisa"}
          </li>;
        })}
      </ol>
    </div>
  );
}

function formatDateRange(startDate: string, endDate: string) {
  if (!startDate && !endDate) return "Semua riwayat";
  const format = (value: string) => new Date(`${value}T12:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${startDate ? format(startDate) : "Awal riwayat"} – ${endDate ? format(endDate) : "sekarang"}`;
}
