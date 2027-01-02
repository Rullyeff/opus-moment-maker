import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { exportClip } from "@/lib/clip-export";
import { blobKey, createClipZipParts, clipFileName, deliverFile, freshBlob, putBlob, zipFileName, type RenderedMap } from "@/lib/clip-batch";
import { Button } from "@/components/ui/button";
import { ClipAudioPreview } from "@/components/clip-audio-preview";
import { decodeUploadedAudio, type ClipAudioMode } from "@/lib/clip-audio";
import { clipPreviewEvent, pauseOtherVideos, releaseClipPreviews } from "@/lib/video-playback";
import { scanClipPauses } from "@/lib/clip-pauses";
import { analyzeClipTopics, transcribeClipUnit } from "@/lib/clip-topics.functions";
import { analysisMaxRange, planSpeechUnits, selectCompleteTopics, topicMaximumFor, type TranscriptUnit } from "@/lib/clip-topics";
import { audioBase64, readTranscriptAudio } from "@/lib/clip-transcript-audio";
import { Checkbox } from "@/components/ui/checkbox";
import { Music2, Pause, Play, Upload, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clipCountLabel, maxCountChoice, clipCountChoices, clipDurationChoices, defaultClipCount, durationLabel, shortestFor, type Clip, type ClipDurationMode } from "@/lib/clip-plan";

export const Route = createFileRoute("/dashboard")({
  validateSearch: (search: Record<string, unknown>): { url?: string } =>
    typeof search["url"] === "string" && search["url"] ? { url: search["url"] } : {},
  head: () => ({
    meta: [
      { title: "Dashboard klip — ClipNova" },
      { name: "description", content: "Pilih pembahasan utuh dari suara video dengan AI, maksimal tiga menit per klip." },
      { property: "og:title", content: "Dashboard klip — ClipNova" },
      { property: "og:description", content: "Pilih pembahasan utuh dari suara video dengan AI, maksimal tiga menit per klip." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Durasi klip = selisih waktu potong yang benar-benar dipakai saat mengekspor.
const clipDur = (c: Clip) => Math.max(0, c.end - c.start);

// One encoder at a time: long source videos crash the tab with parallel exports.
const BATCH_PARALLEL = 1;

type Batch = { done: number; total: number; pct: number };

function Dashboard() {
  const { url } = Route.useSearch();
  const [src, setSrc] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [duration, setDuration] = useState(0);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [count, setCount] = useState(defaultClipCount);
  const [durMode, setDurMode] = useState<ClipDurationMode>("system");
  const [clips, setClips] = useState<Clip[]>([]);
  const [analysisConsent, setAnalysisConsent] = useState(false);
  const [analysisStage, setAnalysisStage] = useState("Membaca suara asli");
  const transcribe = useServerFn(transcribeClipUnit);
  const analyze = useServerFn(analyzeClipTopics);
  const [processing, setProcessing] = useState(false);
  const [pauseProgress, setPauseProgress] = useState(0);
  const [pauseNote, setPauseNote] = useState<string | null>(null);
  const [rendered, setRendered] = useState<RenderedMap>({});
  const [batch, setBatch] = useState<Batch | null>(null);
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);
  const [batchNote, setBatchNote] = useState<string | null>(null);
  const [audio, setAudio] = useState<{ src: string; name: string } | null>(null);
  const [audioMode, setAudioMode] = useState<ClipAudioMode>("loop");
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeExports, setActiveExports] = useState(0);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceFileRef = useRef<File | null>(null);
  const busy = batch !== null || activeExports > 0 || audioLoading || processing;
  const audioSrc = audio?.src ?? null;

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (audioSrc) URL.revokeObjectURL(audioSrc); }, [audioSrc]);

  const base = name.replace(/\.[^.]+$/, "") || "klip";
  const keyFor = (i: number) => { const c = clips[i]; return c ? blobKey(c, src, audioSrc, audioMode) : null; };
  const storeBlob = (i: number, b: Blob | null) => setRendered((m) => putBlob(m, i, b, keyFor));
  const dropZip = () => { setZipBlob(null); setBatchNote(null); };
  const changeAudio = async (file: File | undefined) => {
    if (!file || busy) return;
    setAudioLoading(true);
    setAudioError(null);
    try {
      await decodeUploadedAudio(await file.arrayBuffer());
      pauseOtherVideos();
      setAudio({ src: URL.createObjectURL(file), name: file.name });
      setRendered({});
      dropZip();
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Audio gagal diunggah.");
    } finally {
      setAudioLoading(false);
      if (audioInputRef.current) audioInputRef.current.value = "";
    }
  };
  const removeAudio = () => {
    pauseOtherVideos();
    setAudio(null);
    setAudioError(null);
    setRendered({});
    dropZip();
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    sourceFileRef.current = f;
    videoRef.current?.pause();
    setAudio(null);
    setAudioError(null);
    setSrc(URL.createObjectURL(f));
    setName(f.name);
    setDuration(0);
    setRange([0, 0]);
    setAnalysisConsent(false);
    setClips([]);
    setPauseNote(null);
    setRendered({});
    setBatch(null);
    dropZip();
  };

  const generate = async () => {
    if (!src || busy || !analysisConsent || range[1] - range[0] > analysisMaxRange) return;
    videoRef.current?.pause();
    pauseOtherVideos();
    releaseClipPreviews();
    setClips([]);
    setProcessing(true);
    setPauseProgress(0);
    setAnalysisStage("Membaca suara asli");
    setPauseNote(null);
    setRendered({});
    setBatch(null);
    dropZip();
    try {
      // Scan the entire selected range, not cuts from a count-based plan.
      const windows: Clip[] = Array.from({ length: Math.ceil((range[1] - range[0]) / 180) }, (_, i) => ({ title: "", topic: "", score: 0, start: range[0] + i * 180, end: Math.min(range[1], range[0] + (i + 1) * 180) }));
      const pauses = await scanClipPauses(src, windows, range, (p) => setPauseProgress(p * 0.2), "system", sourceFileRef.current);
      const units = planSpeechUnits(pauses, range, duration);
      const transcript: TranscriptUnit[] = [];
      for await (const { unit, wav } of readTranscriptAudio(src, sourceFileRef.current, units)) {
        setAnalysisStage(`Mentranskripsikan suara ${transcript.length + 1}/${units.length}`);
        const text = await transcribe({ data: { audio: await audioBase64(wav), consent: true } });
        transcript.push({ ...unit, text });
        setPauseProgress(0.2 + 0.7 * transcript.length / units.length);
      }
      setAnalysisStage("Memilih pembahasan yang selesai");
      const sections = await analyze({ data: { units: transcript, minimum: shortestFor(durMode), maximum: topicMaximumFor(durMode), consent: true } });
      const selected = selectCompleteTopics(sections, transcript, range, count, durMode);
      setClips(selected);
      setPauseProgress(1);
      setPauseNote(selected.length
        ? `${selected.length} pembahasan dipilih berdasarkan isi ucapan, masing-masing maksimal 3 menit.${count !== maxCountChoice && selected.length < count ? ` Jumlah dikurangi dari batas ${count} klip agar tidak memotong pembahasan.` : ""} Nilai menunjukkan keyakinan AI terhadap keutuhan, bukan potensi viral. Dengarkan awal dan akhirnya: AI masih bisa keliru.`
        : "Tidak ditemukan pembahasan utuh yang cukup meyakinkan dalam batas durasi. Tidak ada potongan waktu pengganti. Coba pilih bagian lain atau durasi Ditentukan sistem.");
    } catch (error) {
      setClips([]);
      setPauseNote(error instanceof Error ? error.message : "Analisis pembahasan gagal. Tidak ada potongan waktu pengganti; coba lagi nanti.");
    } finally { setProcessing(false); }
  };

  const downloadAll = async () => {
    if (!src || batch) return;
    setZipBlob(null);
    setBatchNote(null);
    const total = clips.length;
    releaseClipPreviews();
    const split = clips.length > 8 || clips.reduce((sum, c) => sum + clipDur(c), 0) * 400_000 > 64 * 1024 * 1024;
    const archive = createClipZipParts(async (zip, part) => {
      await deliverFile(zip, split ? `${base}-klip-bagian-${part}.zip` : zipFileName(base));
      // Retain at most one small archive, never both a large ZIP and all its clips.
      if (!split) setZipBlob(zip);
    });
    const failed: number[] = [];
    const failureMessages = new Set<string>();
    const pcts = new Map<number, number>();
    let done = 0;
    const report = () => {
      let sum = 0; pcts.forEach((v) => { sum += v; });
      setBatch({ done, total, pct: Math.min(0.999, sum) });
    };
    report();
    const queue: number[] = [];
    for (let i = 0; i < total; i++) {
      const c = clips[i];
      if (!c) continue;
      const cached = freshBlob(rendered, i, c, src, audioSrc, audioMode);
      if (cached) { await archive.add({ name: clipFileName(c, i, cached.type), blob: cached }); done += 1; }
      else queue.push(i);
    }
    report();
    // Bound simultaneous encoders to avoid exhausting device memory.
    const worker = async () => {
      for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
        const c = clips[i];
        if (!c) continue;
        pcts.set(i, 0);
        try {
          const result = await exportClip(src, c.start, c.end, (p) => { pcts.set(i, p); report(); }, audioSrc, audioMode);
          const b = result.blob;
          await archive.add({ name: clipFileName(c, i, b.type), blob: b });
        } catch (error) {
          failed.push(i + 1);
          failureMessages.add(error instanceof Error ? error.message : "Gagal membuat klip. Coba browser Chrome atau Edge.");
        }
        pcts.delete(i);
        done += 1;
        report();
      }
    };
    await Promise.all(Array.from({ length: Math.min(BATCH_PARALLEL, queue.length) }, worker));
    failed.sort((x, y) => x - y);
    if (failed.length === total) {
      setBatch(null);
      setBatchNote([...failureMessages].join(" ") || "Gagal membuat klip. Coba browser Chrome atau Edge.");
      return;
    }
    try {
      const parts = await archive.finish();
      const notes: string[] = split ? [`Klip disimpan dalam ${parts} file ZIP kecil agar tab tidak kehabisan memori. Izinkan beberapa unduhan jika browser meminta.`] : [];
      if (failed.length) notes.push(`${failed.length} klip gagal dibuat: nomor ${failed.join(", ")}. Sisanya ada di file zip.`);
      notes.push(...failureMessages);
      setBatchNote(notes.length ? notes.join(" ") : null);
    } catch {
      setBatchNote("File ZIP gagal dibuat. Klip yang selesai tetap bisa disimpan satu per satu.");
    } finally {
      setBatch(null);
    }
  };

  const batchLabel = batch ? `Membuat klip… ${batch.done} dari ${batch.total} selesai` : "";
  const batchPct = batch && batch.total ? Math.round(((batch.done + batch.pct) / batch.total) * 100) : 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link to="/" className="text-xl font-extrabold tracking-tight">Clip<span className="text-primary">Nova</span></Link>
          <span className="text-sm text-muted-foreground">Dashboard</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="text-3xl font-extrabold md:text-4xl">Buat klip dari video Anda</h1>
        {url && <p className="mt-2 truncate text-sm text-muted-foreground">Link: {url}</p>}

        <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="rounded-2xl border border-border bg-card p-5">
            {src ? (
              <video ref={videoRef} src={src} preload="metadata" controls muted={Boolean(audioSrc)} className="aspect-video w-full rounded-xl bg-black"
                onPlay={(e) => { releaseClipPreviews(); pauseOtherVideos(e.currentTarget); }}
                onLoadedMetadata={(e) => { const d = e.currentTarget.duration; setDuration(d); setRange([0, d]); }} />
            ) : (
              <label className="grid aspect-video cursor-pointer place-items-center rounded-xl border-2 border-dashed border-border bg-muted text-center hover:border-primary">
                <input type="file" accept="video/*" className="sr-only" aria-label="Unggah video"
                  onChange={(e) => onFile(e.target.files?.[0])} />
                <span><span className="block text-lg font-semibold">Unggah video dari perangkat</span>
                  <span className="text-sm text-muted-foreground">MP4, MOV, WEBM — diputar langsung di browser</span></span>
              </label>
            )}
            {src && (
              <label className="mt-3 inline-block cursor-pointer text-sm text-primary underline">
                <input type="file" accept="video/*" disabled={busy} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
                Ganti video ({name})
              </label>
            )}
          </div>

          <aside className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-lg font-bold">Potong durasi</h2>
            <p className="mt-1 text-sm text-muted-foreground">Pilih bagian video yang ingin diproses AI.</p>
            <div className="mt-5 space-y-4 text-sm">
              <label className="block">Mulai: <b>{fmt(range[0])}</b>
                <input type="range" min={0} max={duration || 1} step={0.1} value={range[0]} disabled={!src || busy}
                  className="mt-2 w-full accent-primary"
                  onChange={(e) => { const v = Math.min(+e.target.value, range[1] - 1); setRange([v, range[1]]); if (videoRef.current) videoRef.current.currentTime = v; }} />
              </label>
              <label className="block">Selesai: <b>{fmt(range[1])}</b>
                <input type="range" min={0} max={duration || 1} step={0.1} value={range[1]} disabled={!src || busy}
                  className="mt-2 w-full accent-primary"
                  onChange={(e) => { const v = Math.max(+e.target.value, range[0] + 1); setRange([range[0], v]); if (videoRef.current) videoRef.current.currentTime = v; }} />
              </label>
              <p className="text-muted-foreground">Durasi terpilih: {fmt(range[1] - range[0])}</p>
              <div className="border-t border-border pt-4">
                <label id="clip-count-label" className="text-sm font-medium">Jumlah klip</label>
                <p className="mt-1 text-xs text-muted-foreground">Batas atas jumlah hasil, bukan target wajib. Jumlah bisa dikurangi agar pembahasan tidak nanggung.</p>
                <Select value={String(count)} disabled={busy} onValueChange={(v) => { const n = Number(v); if (Number.isFinite(n)) setCount(n); }}>
                  <SelectTrigger aria-labelledby="clip-count-label" className="mt-2"><SelectValue /></SelectTrigger>
                  <SelectContent>{[maxCountChoice, ...clipCountChoices].map((n) => <SelectItem key={n} value={String(n)}>{clipCountLabel(n)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="border-t border-border pt-4">
                <label id="clip-duration-label" className="text-sm font-medium">Durasi klip</label>
                <p className="mt-1 text-xs text-muted-foreground">{durMode === "system" ? "AI memilih satu pembahasan yang selesai dari isi ucapan. Boleh lebih dari 1 menit, tidak lebih dari 3 menit." : `Batas pilihan tetap berlaku: ${shortestFor(durMode)}–${topicMaximumFor(durMode)} detik. Pembahasan yang tidak muat dilewati, bukan dipotong paksa. Pilih Ditentukan sistem untuk memberi ruang hingga 3 menit.`}</p>
                <Select value={String(durMode)} disabled={busy} onValueChange={(v) => { const m = clipDurationChoices.find((d) => String(d) === v); if (m) { setDurMode(m); dropZip(); } }}>
                  <SelectTrigger aria-labelledby="clip-duration-label" className="mt-2"><SelectValue /></SelectTrigger>
                  <SelectContent>{clipDurationChoices.map((d) => <SelectItem key={String(d)} value={String(d)}>{durationLabel(d)}</SelectItem>)}</SelectContent>
                </Select>
                {src && range[1] - range[0] < shortestFor(durMode) && (
                  <p className="mt-2 text-xs text-destructive">Bagian terpilih kurang dari {shortestFor(durMode)} detik — pilih bagian lebih panjang untuk membuat klip.</p>
                )}
                {src && range[1] - range[0] > analysisMaxRange && (
                  <p className="mt-2 text-xs text-destructive">Pilih rentang maksimal 2 jam agar analisis tetap ringan. Video sumber boleh lebih panjang.</p>
                )}
              </div>
            </div>
          </aside>
        </section>

        <section aria-labelledby="clip-audio-heading" className="mt-6 border-y border-border py-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Music2 className="size-5 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 id="clip-audio-heading" className="font-semibold">Audio klip</h2>
                <p className="break-all text-sm text-muted-foreground">{audio ? audio.name : "Suara asli video"}</p>
                {audio && <p className="text-xs text-muted-foreground">{audioMode === "loop" ? "Musik berulang · Mulai dari awal setiap klip" : "Audio lengkap · Mengikuti waktu video"}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <input ref={audioInputRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac" aria-label="Unggah audio" className="sr-only" disabled={busy} onChange={(e) => { void changeAudio(e.target.files?.[0]); }} />
              <Button variant="outline" disabled={busy} onClick={() => audioInputRef.current?.click()}><Upload />{audioLoading ? "Memeriksa audio…" : audio ? "Ganti audio" : "Unggah audio"}</Button>
              {audio && <Button variant="ghost" size="icon" disabled={busy} onClick={removeAudio} aria-label="Hapus audio" title="Hapus audio"><X /></Button>}
            </div>
          </div>
          {audioSrc && <div className="mt-3 max-w-lg space-y-3">
            <Select value={audioMode} disabled={busy} onValueChange={(value) => {
              if (value !== "loop" && value !== "timeline") return;
              document.querySelectorAll("video").forEach((video) => video.pause());
              setAudioMode(value); setRendered({}); dropZip();
            }}>
              <SelectTrigger aria-label="Pola audio"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="loop">Musik berulang</SelectItem>
                <SelectItem value="timeline">Audio lengkap mengikuti video</SelectItem>
              </SelectContent>
            </Select>
            <ClipAudioPreview key={`${src}:${audioSrc}:${audioMode}`} src={audioSrc} videoRef={videoRef} mode={audioMode} />
          </div>}
          {audioError && <p role="alert" className="mt-3 text-sm text-destructive">{audioError}</p>}
        </section>

        <label className="mt-5 flex items-start gap-3 text-sm">
          <Checkbox checked={analysisConsent} disabled={busy} onCheckedChange={(checked) => setAnalysisConsent(checked === true)} aria-label="Izinkan analisis suara dengan AI" className="mt-0.5" />
          <span>Saya mengizinkan suara asli dikirim ke Lovable AI (OpenAI) untuk transkripsi dan analisis pembahasan. Analisis memakai kredit AI; video tidak dikirim. Tanpa izin, analisis tidak dijalankan.</span>
        </label>
        <div className="mt-5 flex justify-end">
          <Button onClick={generate} disabled={!src || busy || !analysisConsent || duration <= 0 || range[1] - range[0] < shortestFor(durMode) || range[1] - range[0] > analysisMaxRange} size="lg" className="h-auto min-h-11 w-full whitespace-normal sm:w-auto">
            {processing ? `${analysisStage}… ${Math.round(pauseProgress * 100)}%` : count === maxCountChoice ? "Pilih pembahasan utuh sebanyak yang sesuai" : `Pilih hingga ${count} pembahasan utuh`}
          </Button>
        </div>

        <p className="mt-3 text-sm text-muted-foreground" role="status">{pauseNote ?? "Keutuhan pembahasan diutamakan, bukan jumlah klip. Semua hasil maksimal 3 menit; bagian yang belum selesai dilewati."}</p>

        {clips.length > 0 && (
          <section className="mt-12">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">{clips.length} klip hasil pemilihan pembahasan</h2>
                <p className="mt-1 text-sm text-muted-foreground">Diurutkan berdasarkan keyakinan AI terhadap keutuhan pembahasan. Periksa dengan mendengarkan sebelum mengunduh.</p>
                <p className="mt-1 text-sm text-muted-foreground">Total durasi semua klip: <b className="font-semibold text-foreground">{fmt(clips.reduce((sum, c) => sum + clipDur(c), 0))}</b></p>
              </div>
              <div className="shrink-0">
                {zipBlob ? (
                  <Button onClick={() => deliverFile(zipBlob, zipFileName(base))} size="lg">
                    Simpan semua klip ({clips.length})
                  </Button>
                ) : (
                  <Button onClick={downloadAll} disabled={!src || batch !== null || audioLoading || processing} size="lg" variant="secondary">
                    {batch ? batchLabel : `Unduh semua klip (${clips.length})`}
                  </Button>
                )}
              </div>
            </div>

            {batch && (
              <div className="mt-4">
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${batchPct}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {batchLabel} — {batchPct}% selesai.
                </p>
              </div>
            )}
            {!src && <p className="mt-3 text-sm text-muted-foreground">Unggah video di atas dulu agar semua klip bisa dibuat dan diunduh.</p>}
            {src && <p className="mt-3 text-xs text-muted-foreground">Unduhan besar dibagi menjadi ZIP kecil agar tab tetap ringan. Jika diminta, izinkan beberapa unduhan.</p>}
            {batchNote && <p className="mt-3 text-sm text-destructive">{batchNote}</p>}

            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {clips.map((c, i) => (
                <ClipCard key={`${i}:${src}:${audioSrc}:${audioMode}`} audioMode={audioMode} clip={c} index={i} src={src} audioSrc={audioSrc} downloadBlocked={audioLoading || processing} previewBlocked={busy}
                  onBusy={(value) => setActiveExports((n) => Math.max(0, n + (value ? 1 : -1)))}
                  blob={freshBlob(rendered, i, c, src, audioSrc, audioMode)}
                  onBlob={(b) => storeBlob(i, b)} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export function ClipCard({ clip: c, index: i, src, blob, onBlob, audioSrc, audioMode, downloadBlocked, onBusy, previewBlocked = false }: { previewBlocked?: boolean; audioMode: ClipAudioMode; clip: Clip; index: number; src: string | null; blob: Blob | null; onBlob: (b: Blob | null) => void; audioSrc: string | null; downloadBlocked: boolean; onBusy: (value: boolean) => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [queued, setQueued] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  // Each mounted preview seeks and decodes the source; 30+ at once starves the clip encoder.
  const cardRef = useRef<HTMLElement>(null);
  const [nearView, setNearView] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  useEffect(() => {
    const release = (event: Event) => {
      if ((event as CustomEvent<HTMLElement | null>).detail !== cardRef.current) {
        setPreviewOpen(false);
        setPlaying(false);
      }
    };
    document.addEventListener(clipPreviewEvent, release);
    return () => document.removeEventListener(clipPreviewEvent, release);
  }, []);
  useEffect(() => {
    if (!nearView || previewBlocked) { setPreviewOpen(false); setPlaying(false); }
  }, [nearView, previewBlocked]);
  useEffect(() => {
    if (!previewOpen) return;
    const video = previewRef.current;
    return () => {
      if (!video) return;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [previewOpen]);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setNearView(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setNearView(Boolean(e?.isIntersecting)), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const togglePlay = () => {
    if (previewBlocked) return;
    releaseClipPreviews(cardRef.current);
    if (!previewOpen) { setPreviewOpen(true); return; }
    const v = previewRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined); else v.pause();
  };
  const seekClip = (t: number) => { const v = previewRef.current; if (v) v.currentTime = c.start + t; setElapsed(t); };
  useEffect(() => {
    setError(null);
    const video = previewRef.current;
    if (!video) return;
    let frame = 0;
    const tick = () => {
      if (!video.paused && video.currentTime >= c.end) {
        video.pause();
        video.currentTime = c.end;
      }
      setElapsed(Math.min(Math.max(video.currentTime - c.start, 0), c.end - c.start));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [c.start, c.end, src, previewOpen]);

  const render = async () => {
    if (!src || pendingRef.current || downloadBlocked) return;
    pendingRef.current = true;
    setQueued(true);
    onBusy(true);
    setError(null);
    onBlob(null);
    try {
      const result = await exportClip(src, c.start, c.end, setProgress, audioSrc, audioMode, () => {
        setQueued(false);
        setProgress(0);
      });
      onBlob(result.blob);
      await deliverFile(result.blob, clipFileName(c, i, result.blob.type));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Gagal membuat klip. Coba browser Chrome atau Edge terbaru.");
    } finally {
      setProgress(null);
      setQueued(false);
      pendingRef.current = false;
      onBusy(false);
    }
  };

  return (
    <article ref={cardRef} className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="relative mx-auto aspect-[9/16] w-full max-w-54 overflow-hidden bg-gradient-brand">
        {src && previewOpen && <video ref={previewRef} src={src} playsInline muted={Boolean(audioSrc)} preload="metadata" onClick={togglePlay}
          onPause={() => setPlaying(false)} onPlaying={() => setPlaying(true)}
          onLoadedMetadata={(e) => { e.currentTarget.currentTime = c.start; void e.currentTarget.play().catch(() => undefined); }}
          onPlay={(e) => { pauseOtherVideos(e.currentTarget); if (e.currentTarget.currentTime < c.start || e.currentTarget.currentTime >= c.end) e.currentTarget.currentTime = c.start; }}
          onSeeked={(e) => {
            const video = e.currentTarget;
            if (video.currentTime < c.start) video.currentTime = c.start;
            else if (video.currentTime > c.end) video.currentTime = c.end;
          }}
          className="absolute inset-0 size-full cursor-pointer object-cover" />}
        {src && !previewOpen && <div className="absolute inset-0 grid place-items-center text-center text-sm text-primary-foreground">Tekan Putar untuk pratinjau</div>}
        {src && (
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/60 px-2 py-1.5 text-white">
            <button type="button" disabled={previewBlocked} onClick={togglePlay} aria-label={playing ? "Jeda" : "Putar"} className="shrink-0 rounded-full p-1 hover:bg-white/20">
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
            <input type="range" min={0} max={clipDur(c)} step={0.1} value={elapsed} aria-label="Posisi klip"
              onChange={(e) => seekClip(+e.target.value)} className="min-w-0 flex-1 accent-primary" />
            <span className="shrink-0 text-[11px] tabular-nums">{fmt(elapsed)} / {fmt(clipDur(c))}</span>
          </div>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-primary px-3 py-1 text-sm font-black text-primary-foreground">#{i + 1}</span>
        <span title="Keyakinan AI terhadap keutuhan pembahasan, bukan skor viral" className="absolute left-3 top-3 rounded-full bg-background/80 px-3 py-1 text-sm font-bold text-primary">{c.score}/100</span>
        <span className="absolute left-3 top-11 rounded-full bg-background/80 px-2.5 py-0.5 text-xs font-bold text-foreground">Durasi {fmt(clipDur(c))}</span>
      </div>
      <div className="p-4">
        {audioSrc && previewOpen && <div className="mb-3"><ClipAudioPreview src={audioSrc} videoRef={previewRef} start={c.start} mode={audioMode} /></div>}
        <p className="text-xs uppercase tracking-widest text-primary">{c.topic}</p>
        <h3 className="mt-1 font-bold">{c.title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{fmt(c.start)} – {fmt(c.end)}<span className="ml-1 font-semibold text-foreground">· Durasi {fmt(clipDur(c))}</span></p>
        {progress !== null && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${progress * 100}%` }} /></div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <div className="mt-3 flex gap-2">
          {blob ? (
            <Button onClick={() => deliverFile(blob, clipFileName(c, i, blob.type))}
              className="min-w-0 flex-1">Simpan file</Button>
          ) : (
            <Button onClick={render} disabled={!src || downloadBlocked || queued || progress !== null}
              className="min-w-0 flex-1">
              {queued ? "Dalam antrean…" : progress !== null ? (progress < 0.01 ? "Menyiapkan…" : `Membuat ${Math.round(progress * 100)}%`) : src ? "Unduh klip" : "Unggah video dulu"}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
