import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ClipNova — Ubah video panjang jadi klip viral" },
      { name: "description", content: "AI yang memotong video panjang menjadi klip pendek siap viral dalam 1 klik." },
      { property: "og:title", content: "ClipNova — Ubah video panjang jadi klip viral" },
      { property: "og:description", content: "Buat klip vertikal dari video Anda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const creators = [
  ["Grant Cardone", "4.7M"], ["Scott Galloway", "192K"], ["What If", "7.9M"], ["Logan Paul", "23.6M"],
  ["Jenny Hoyos", "4M"], ["Linguamarina", "8.52M"], ["TwoSetViolin", "4.3M"], ["Mark Rober", "65.9M"],
  ["Tom Bilyeu", "4.5M"], ["Jubilee Media", "9.79M"],
];

const quotes = [
  ["Dulu butuh berhari-hari untuk membuat klip. Sekarang hanya beberapa menit.", "Lewis Howes"],
  ["Satu-satunya alat AI yang benar-benar membantu saya. Saya penggemar beratnya.", "Jason Lemkin"],
  ["Membantu saya mengunggah lebih banyak video pendek tanpa buang waktu mengedit.", "Jacksfilms"],
  ["Kami suka jangkauan Shorts, ClipNova membuat biayanya jauh lebih murah.", "WildBrain"],
];

const growth = [
  ["+266%", "tampil di feed YouTube", "Karen V. Kitt"],
  ["+57%", "waktu tonton naik", "jraahpodcast"],
  ["2x", "rata-rata penayangan", "Wake Up Warrior"],
  ["+40%", "waktu tonton & subscriber", "Closeted Kicks Convos"],
];

function Index() {
  const [url, setUrl] = useState("");
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="bg-primary py-2 text-center text-sm font-medium text-primary-foreground">
        ClipNova 4.0 telah hadir. Jadilah mesin konten. <a href="#fitur" className="underline">Lihat yang baru →</a>
      </div>
      <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <a href="#" className="text-xl font-extrabold tracking-tight">Clip<span className="text-primary">Nova</span></a>
          <nav className="hidden gap-8 text-sm text-muted-foreground md:flex">
            <a href="#fitur" className="hover:text-foreground">Fitur</a>
            <a href="#tim" className="hover:text-foreground">Untuk Tim</a>
            <a href="#testimoni" className="hover:text-foreground">Testimoni</a>
          </nav>
          <Link to="/dashboard" className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Coba gratis</Link>
        </div>
      </header>

      <section id="mulai" className="glow relative overflow-hidden px-5 pb-20 pt-24 text-center">
        <h1 className="mx-auto max-w-4xl text-5xl font-extrabold leading-tight tracking-tight md:text-7xl">
          1 video panjang, <span className="text-gradient">10 klip viral.</span> Buat 10x lebih cepat.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          ClipNova mengubah video panjang menjadi klip pendek, lalu mempublikasikannya ke semua platform sosial dalam 1 klik.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); navigate({ to: "/dashboard", search: url ? { url } : {} }); }}
          className="mx-auto mt-10 flex max-w-xl flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:flex-row">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Tempel link YouTube, Zoom, dll."
            className="min-w-0 flex-1 rounded-xl bg-muted px-4 py-3 outline-hidden placeholder:text-muted-foreground" />
          <button className="rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground">Dapatkan klip gratis</button>
        </form>
        <p className="mt-4 text-sm text-muted-foreground">atau <Link to="/dashboard" className="text-primary underline">unggah video dari perangkat</Link></p>
      </section>

      <section className="py-14">
        <h2 className="mb-8 text-center text-2xl font-bold">Dipakai oleh 20 juta+ kreator dan bisnis</h2>
        <div className="overflow-hidden">
          <div className="marquee flex w-max gap-4">
            {[...creators, ...creators].map(([n, s], i) => (
              <div key={i} className="flex w-44 shrink-0 items-center gap-3 rounded-xl border border-border bg-card p-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-brand font-bold text-primary-foreground">{n?.[0]}</div>
                <div className="min-w-0"><p className="truncate text-sm font-semibold">{n}</p><p className="text-xs text-muted-foreground">{s}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Section id="fitur" tag="Model editing AI" title="AI yang memahami setiap piksel video Anda"
        desc="Model editing AI paling kuat yang bekerja di video apa pun. Dibuat untuk kecepatan, akurasi, dan fleksibilitas kreatif.">
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="ClipAnything" text="Ubah genre apa pun — vlog, gaming, olahraga, wawancara, video penjelasan — menjadi klip viral dalam 1 klik." />
          <Card title="ReframeAnything" text="Ubah ukuran video untuk platform apa pun dan jaga subjek bergerak tetap di tengah dengan pelacakan objek AI." />
        </div>
      </Section>

      <Section tag="Otomasi alur kerja" title="Proses pembuatan video Anda — kini serba otomatis"
        desc="Buat dan publikasikan video 5x lebih cepat lewat aplikasi web dan API, sehingga konten tetap jalan saat Anda liburan.">
        <div className="grid gap-6 md:grid-cols-3">
          {["Unggah", "AI memotong & memberi teks", "Jadwalkan & publikasi"].map((s, i) => (
            <Card key={s} title={`${i + 1}. ${s}`} text="Tanpa langkah manual — cukup atur sekali dan biarkan berjalan." />
          ))}
        </div>
      </Section>

      <Section tag="Editor AI" title="AI yang mengedit bersama Anda, bukan hanya untuk Anda"
        desc="Ambil kendali penuh, atau biarkan AI yang bekerja. Keduanya sama mudahnya.">
        <div className="grid gap-6 md:grid-cols-4">
          {["Teks animasi", "B-roll otomatis", "Skor viralitas", "Hapus jeda & filler"].map((t) => <Card key={t} title={t} text="Satu klik, hasil profesional." />)}
        </div>
      </Section>

      <Section id="tim" tag="ClipNova untuk tim" title="Tingkatkan output kreatif tanpa menambah beban"
        desc="Setiap bisnis kini mengutamakan video. ClipNova membantu merek Anda tetap diingat.">
        <div className="grid gap-6 md:grid-cols-3">
          <Card title="Template merek" text="Font, warna, logo, intro & outro sesuai identitas merek." />
          <Card title="Ruang kerja tim" text="Kolaborasi dan kelola proyek kreatif bersama anggota tim." />
          <Card title="Integrasi alur kerja" text="Hubungkan dengan CMS dan alat lain lewat API." />
        </div>
      </Section>

      <Section id="testimoni" tag="Testimoni" title="Partner untuk pertumbuhan Anda"
        desc="Satu-satunya editor AI yang benar-benar mendorong pertumbuhan. Tanyakan saja pada jutaan kreator.">
        <div className="grid gap-6 md:grid-cols-2">
          {quotes.map(([q, a]) => (
            <figure key={a} className="rounded-2xl border border-border bg-card p-6">
              <blockquote className="text-lg">“{q}”</blockquote>
              <figcaption className="mt-4 font-semibold text-primary">{a}</figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-4">
          {growth.map(([n, l, a]) => (
            <div key={a} className="rounded-2xl border border-border bg-card p-6">
              <p className="text-gradient text-4xl font-extrabold">{n}</p>
              <p className="mt-2 text-sm">{l}</p>
              <p className="mt-1 text-xs text-muted-foreground">{a}</p>
            </div>
          ))}
        </div>
      </Section>

      <section className="glow px-5 py-24 text-center">
        <h2 className="text-4xl font-extrabold md:text-5xl">Siap membuat klip viral?</h2>
        <a href="#mulai" className="mt-8 inline-block rounded-full bg-primary px-8 py-4 font-semibold text-primary-foreground">Mulai gratis</a>
      </section>
      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">© 2026 ClipNova. Semua hak dilindungi.</footer>
    </div>
  );
}

function Section({ id, tag, title, desc, children }: { id?: string; tag: string; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-5 py-20">
      <p className="text-sm font-semibold uppercase tracking-widest text-primary">{tag}</p>
      <h2 className="mt-3 max-w-3xl text-4xl font-extrabold tracking-tight md:text-5xl">{title}</h2>
      <p className="mt-4 max-w-2xl text-muted-foreground">{desc}</p>
      <div className="mt-10">{children}</div>
    </section>
  );
}

function Card({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary">
      <div className="mb-10 aspect-video rounded-xl bg-gradient-brand opacity-80" />
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
