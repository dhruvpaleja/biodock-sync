import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import Lenis from "lenis";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkFile } from "./validate.js";

const ease = [0.22, 1, 0.36, 1];
const REPO = "https://github.com/dhruvpaleja/biodock-sync";
const DOCS = "https://docs.biodock.ai/public-api";
const S = (n, k) => `s/${n}-${k}.webp`;

const SPECIMENS = [
  { id: "villi", label: "H&E, intestinal villi" },
  { id: "cells", label: "Phase contrast, cell colony" },
  { id: "mito", label: "Electron micrograph, mitochondria" },
  { id: "muscle", label: "Fluorescence, muscle fibres" },
  { id: "lung", label: "Chest X-ray, lung fields" },
  { id: "nano", label: "SEM, microneedle array" },
];
const WORDS = ["microscope", "slide scanner", "confocal", "plate imager"];

/* ---------- motion helpers ---------- */
function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.1 });
    let id = 0;
    const raf = (t) => { lenis.raf(t); id = requestAnimationFrame(raf); };
    id = requestAnimationFrame(raf);
    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]');
      const href = a?.getAttribute("href");
      if (!a || !href || href === "#") return;
      const el = document.querySelector(href);
      if (el) { e.preventDefault(); lenis.scrollTo(el, { offset: -72 }); }
    };
    document.addEventListener("click", onClick);
    return () => { cancelAnimationFrame(id); lenis.destroy(); document.removeEventListener("click", onClick); };
  }, []);
}

function Reveal({ children, delay = 0, className = "", y = 18, as = "div" }) {
  const M = motion[as];
  return (
    <M className={className} initial={{ opacity: 0, y, filter: "blur(8px)" }} whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-60px" }} transition={{ duration: 1, delay, ease }}>
      {children}
    </M>
  );
}

function Logo({ className = "" }) {
  return (
    <svg viewBox="0 0 2631 2788" className={className} aria-hidden>
      <path d="M2631 208.806L835.273 0V1753.97L2631 2056.73V208.806Z" fill="#8C7FDC" />
      <path d="M2213.36 584.688L417.633 375.883V2129.85L2213.36 2432.62V584.688Z" fill="#6C58F0" />
      <path d="M1795.73 939.72L0 730.914V2484.88L1795.73 2787.65V939.72Z" fill="#3C3185" />
    </svg>
  );
}

function GitHubIcon({ className = "" }) {
  return <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" /></svg>;
}

/* ---------- nav ---------- */
function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-7 z-50 transition-[background,box-shadow] duration-300 ${scrolled ? "bg-white/80 shadow-[0_1px_0_var(--color-line)] backdrop-blur-xl" : ""}`}>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-3 px-5 sm:px-8">
        <a href="#top" className="flex items-center gap-2 font-display text-[19px] font-semibold tracking-[-0.03em]"><Logo className="h-[22px] w-[21px]" />Biodock</a>
        <span className="hidden h-5 w-px rotate-[18deg] bg-line sm:block" />
        <span className="hidden font-mono text-[13px] text-body sm:block">biodock-sync</span>
        <nav className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <a href="#try" className="hidden rounded-full px-4 py-2 text-[14px] font-medium text-body transition hover:text-ink md:block">Try it</a>
          <a href="#rules" className="hidden rounded-full px-4 py-2 text-[14px] font-medium text-body transition hover:text-ink md:block">How it works</a>
          <a href={DOCS} className="hidden rounded-full border border-line bg-white px-4 py-2 text-[14px] font-medium transition hover:border-ink/25 sm:block">API docs</a>
          <a href={REPO} className="flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-[14px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_8px_20px_-10px_rgba(91,69,230,.9)] transition hover:bg-brand2 active:scale-[.98]"><GitHubIcon className="h-4 w-4" />GitHub</a>
        </nav>
      </div>
    </header>
  );
}

/* ---------- hero ---------- */
function SpecimenPill({ i }) {
  const s = SPECIMENS[i % SPECIMENS.length];
  return (
    <span className="relative mx-[0.08em] inline-block h-[0.76em] w-[1.45em] translate-y-[0.04em] overflow-hidden rounded-[0.16em] bg-ink align-baseline shadow-[0_0.08em_0.2em_-0.06em_rgba(60,49,133,.6)] ring-1 ring-ink/10">
      <AnimatePresence initial={false}>
        <motion.span key={s.id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease }}>
          <img src={S(s.id, "raw")} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <img src={S(s.id, "seg")} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ animation: "scan 2.6s cubic-bezier(.65,0,.35,1) .35s both" }} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function RotatingWord({ word }) {
  return (
    <span className="relative -mb-[0.14em] inline-block h-[1.14em] overflow-hidden align-top leading-[1] text-brand">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={word} className="inline-flex" initial="hidden" animate="show" exit="exit">
          {word.split("").map((ch, k) => (
            <motion.span key={k} className="inline-block whitespace-pre"
              variants={{ hidden: { y: "105%", opacity: 0, filter: "blur(6px)" }, show: { y: 0, opacity: 1, filter: "blur(0px)" }, exit: { y: "-105%", opacity: 0, filter: "blur(6px)", transition: { duration: 0.24, delay: k * 0.006, ease: "easeIn" } } }}
              transition={{ duration: 0.55, delay: k * 0.02, ease }}>{ch}</motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Install({ wide }) {
  const [copied, setCopied] = useState(false);
  const cmd = `pip install git+${REPO}`;
  return (
    <button onClick={() => { navigator.clipboard?.writeText(cmd); setCopied(true); setTimeout(() => setCopied(false), 1600); }}
      className={`group flex items-center gap-3 rounded-[14px] border border-line bg-white/90 py-3 pl-4 pr-3 text-left font-mono text-[12.5px] text-ink shadow-[0_10px_30px_-22px_rgba(12,13,26,.5)] backdrop-blur transition hover:border-brand/40 ${wide ? "w-full" : ""}`}>
      <span className="text-brand">$</span>
      <span className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">pip install git+https://github.com/dhruvpaleja/biodock-sync</span>
      <span className="shrink-0 rounded-[8px] bg-mist px-2 py-1 font-sans text-[12px] font-medium text-body transition group-hover:bg-brand group-hover:text-white">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

const LOG = ["$ biodock-sync pipelines", "pl0000  Nuclei segmentation  v1  Nuclei v1", "pl0001  Nuclei segmentation  v2  Nuclei v2", "pl0002  Nuclei segmentation  v3  Nuclei v3", "", "$ biodock-sync run ./imager --pipeline pl0000 --folder exp_1/day_2 --masks", "01:18:51  skip   B01 copy#2.TIF: the extension must be lower case ('.TIF'). Rename to 'B01 copy_2.tif'.", "01:18:51  upload 1/3  plate1/A01.tif  ->  000000000000000000000001", "01:18:51  upload 2/3  plate1/A02.tif  ->  000000000000000000000002", "01:18:51  upload 3/3  plate1/A03.tif  ->  000000000000000000000003", "01:18:51  job    000000000000000000000004 submitted: biodock-sync 2026-12-06 01:18 (3 files)", "01:18:51  job    000000000000000000000004 pending 0%", "01:18:51  job    000000000000000000000004 batch_processing 40%", "01:18:51  job    000000000000000000000004 finalizing 90%", "01:18:51  job    000000000000000000000004 succeeded 100%", "01:18:51  saved  biodock-results/000000000000000000000004/objects.csv", "01:18:51  saved  biodock-results/000000000000000000000004/aggregate.csv", "01:18:51  saved  biodock-results/000000000000000000000004/masks.zip", "", "$ biodock-sync run ./imager --pipeline pl0000      # an hour later, nothing new", "01:18:51  skip   B01 copy#2.TIF: the extension must be lower case ('.TIF'). Rename to 'B01 copy_2.tif'.", "01:18:51  nothing new (3 sent before, 1 skipped)"];

function Line({ s }) {
  if (s.startsWith("$ ")) return <div className="text-white"><span className="text-lilac">$ </span>{s.slice(2).replace(/\s+#.*/, "")}<span className="text-[#5d6188]">{(s.match(/\s+#.*/) || [""])[0]}</span></div>;
  const m = s.match(/^(\d\d:\d\d:\d\d)(\s+)(\w+)(.*)$/);
  if (!m) return <div className="text-[#9aa0c4]">{s || "\u00a0"}</div>;
  const tone = { skip: "text-[#ffb86b]", upload: "text-[#a99cff]", saved: "text-[#7ee0b2]", job: s.includes("succeeded") ? "text-[#7ee0b2]" : "text-[#c9cbe0]", nothing: "text-[#7ee0b2]" }[m[3]] || "text-[#c9cbe0]";
  return <div className={tone}><span className="text-[#5d6188]">{m[1]}</span>{m[2]}{m[3]}{m[4].replace("->", "\u2192")}</div>;
}

function Terminal({ className = "" }) {
  const [n, setN] = useState(4);
  const [run, setRun] = useState(0);
  const box = useRef(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(LOG.length); return; }
    setN(4);
    let k = 4, t;
    const step = () => { k += 1; setN(k); if (k < LOG.length) t = setTimeout(step, LOG[k]?.startsWith("$") ? 900 : LOG[k] === "" ? 500 : 260); };
    t = setTimeout(step, 700);
    return () => clearTimeout(t);
  }, [run]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [n]);
  return (
    <div className={`overflow-hidden rounded-[20px] bg-term shadow-[0_40px_80px_-36px_rgba(60,49,133,.75),0_0_0_1px_rgba(140,127,220,.22)] ${className}`}>
      <div className="flex items-center gap-[7px] border-b border-white/[.06] px-4 py-3">
        <i className="h-[11px] w-[11px] rounded-full bg-[#2c2f48]" /><i className="h-[11px] w-[11px] rounded-full bg-[#2c2f48]" /><i className="h-[11px] w-[11px] rounded-full bg-[#2c2f48]" />
        <span className="ml-2 font-mono text-[12px] text-[#7c80a3]">~/lab/imager</span>
        <button onClick={() => setRun((r) => r + 1)} className="ml-auto rounded-md px-2 py-0.5 font-mono text-[12px] text-[#7c80a3] transition hover:bg-white/5 hover:text-white">Replay</button>
      </div>
      <div ref={box} className="h-[300px] overflow-hidden px-4 py-4 font-mono text-[10.5px] leading-[1.75] [overflow-wrap:anywhere] sm:h-[352px] sm:px-5 sm:text-[12.5px]">
        {LOG.slice(0, n).map((s, i) => <Line key={i} s={s} />)}
        <span className="inline-block h-[14px] w-[7px] translate-y-[2px] bg-lilac" style={{ animation: "caret 1s steps(1) infinite" }} />
      </div>
    </div>
  );
}

function Hero() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yTerm = useTransform(scrollYProgress, [0, 1], [0, -70]);
  const yText = useTransform(scrollYProgress, [0, 1], [0, 50]);
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((v) => v + 1), 3000); return () => clearInterval(t); }, []);
  const word = WORDS[i % WORDS.length];
  return (
    <section id="top" ref={ref} className="relative overflow-x-clip pt-[104px] sm:pt-[132px]">
      <div aria-hidden className="dots pointer-events-none absolute inset-x-0 top-0 h-[720px]" />
      <div aria-hidden className="pointer-events-none absolute -right-40 top-10 h-[520px] w-[620px] rounded-full bg-[radial-gradient(closest-side,rgba(108,88,240,.16),transparent)] blur-2xl" />
      <div className="relative mx-auto max-w-[1200px] px-5 sm:px-8">
        <motion.div style={{ y: yText }}>
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }} className="flex items-center gap-2 text-[14px] text-body">
            <span className="relative flex h-2 w-2"><span className="absolute inset-0 animate-ping rounded-full bg-brand/50" /><span className="relative h-2 w-2 rounded-full bg-brand" /></span>
            Built on the Biodock public API
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 24, filter: "blur(10px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1.1, delay: 0.05, ease }}
            className="mt-5 max-w-[1100px] text-[clamp(42px,11.6vw,60px)] font-bold leading-[1.0] tracking-[-0.05em] sm:text-[clamp(56px,7.4vw,104px)] sm:leading-[0.98]">
            Your <RotatingWord word={word} /><br className="sm:hidden" /> <SpecimenPill i={i} /><br className="hidden sm:block" /> straight into Biodock.
          </motion.h1>
        </motion.div>
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-10 sm:mt-12 lg:grid-cols-[minmax(0,.82fr)_minmax(0,1.18fr)] lg:gap-14">
          <motion.div initial={{ opacity: 0, y: 18, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1, delay: 0.25, ease }} className="lg:pt-4">
            <p className="max-w-[460px] text-[18px] leading-[1.5] tracking-[-0.01em] text-body sm:text-[19px]">
              Point it at the folder your imager writes to. New images go up, one analysis runs on the batch, and the measurements land back next to your data. Run it once, or leave it watching three times a day.
            </p>
            <div className="mt-7 grid gap-3 sm:flex sm:flex-wrap sm:items-center">
              <a href="#try" className="flex h-[56px] items-center justify-center rounded-full bg-brand px-7 text-[16px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_16px_34px_-14px_rgba(91,69,230,.95)] transition hover:scale-[1.02] hover:bg-brand2 active:scale-[.98] sm:h-[50px] sm:text-[15px]">Try it on a folder</a>
              <a href={REPO} className="flex h-[54px] items-center justify-center gap-2 rounded-full border border-line bg-white px-6 text-[16px] font-medium transition hover:border-ink/25 active:scale-[.98] sm:h-[50px] sm:text-[15px]"><GitHubIcon className="h-4 w-4" />Read the code</a>
            </div>
            <div className="mt-6 max-w-[460px]"><Install wide /></div>
            <p className="mt-4 text-[13px] text-mute">Python 3.9+, one dependency (requests). 11 tests, MIT.</p>
          </motion.div>
          <motion.div style={{ y: yTerm }} initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1.2, delay: 0.35, ease }}>
            <Terminal />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ---------- specimen ticker ---------- */
function Ticker() {
  const items = [...SPECIMENS, ...SPECIMENS];
  return (
    <section className="relative mt-16 sm:mt-24" aria-label="Example Biodock outputs">
      <Reveal className="mx-auto mb-5 flex max-w-[1200px] items-end justify-between gap-4 px-5 sm:px-8">
        <p className="max-w-[520px] text-[15px] leading-[1.5] text-body"><span className="font-semibold text-ink">What comes back.</span> Whatever the imager, the pipeline you trained in Biodock does the analysis. These are the examples from biodock.ai; hover to see the raw image.</p>
      </Reveal>
      <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]">
        <div className="flex w-max gap-4 pl-4 hover:[animation-play-state:paused]" style={{ animation: "ticker 48s linear infinite" }}>
          {items.map((s, k) => (
            <figure key={k} className="group relative aspect-square w-[58vw] shrink-0 overflow-hidden rounded-[20px] bg-ink sm:w-[300px]">
              <img src={S(s.id, "raw")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              <img src={S(s.id, "seg")} alt={`${s.label}, segmented`} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500 group-hover:opacity-0" />
              <figcaption className="absolute inset-x-3 bottom-3 rounded-[12px] bg-white/90 px-3 py-2 text-[13px] font-medium tracking-[-0.01em] text-ink backdrop-blur">{s.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- try it ---------- */
const SAMPLE = [
  { name: "plate1/A01.tif", size: 48 * 1024 ** 2, spec: "cells" },
  { name: "plate1/A02.tif", size: 51 * 1024 ** 2, spec: "mito" },
  { name: "plate1/B01 copy#2.TIF", size: 49 * 1024 ** 2 },
  { name: "plate1/A03.tif", size: 47 * 1024 ** 2, spec: "muscle" },
  { name: "slides/villi_04.svs", size: 1.9 * 1024 ** 3, spec: "villi" },
  { name: "slides/overview.czi", size: 2.4 * 1024 ** 3 },
  { name: "slides/biopsy_full.ndpi", size: 6.2 * 1024 ** 3 },
];
const NEW_ONE = { name: "plate1/A04.tif", size: 50 * 1024 ** 2, spec: "nano" };
const JOB = [["pending", 0], ["batch processing", 40], ["finalizing", 90], ["succeeded", 100]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GB = 1024 ** 3, MB = 1024 ** 2;
const fmt = (b) => (b >= GB ? `${(b / GB).toFixed(1)} GB` : `${Math.round(b / MB)} MB`);

function Compare({ id }) {
  const [x, setX] = useState(52);
  const box = useRef(null);
  const drag = useCallback((e) => {
    const r = box.current.getBoundingClientRect();
    setX(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  }, []);
  return (
    <div ref={box} className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-[18px] bg-ink"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={(e) => e.buttons && drag(e)}>
      <img src={S(id, "raw")} alt="Raw image" className="absolute inset-0 h-full w-full object-cover" draggable="false" />
      <img src={S(id, "seg")} alt="Segmented by the pipeline" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 0 0 ${x}%)` }} draggable="false" />
      <div className="absolute inset-y-0 w-[2px] bg-white shadow-[0_0_0_1px_rgba(0,0,0,.15)]" style={{ left: `${x}%` }}>
        <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-lg">
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M7 5 2 10l5 5M13 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </div>
      <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium text-white backdrop-blur">Raw</span>
      <span className="absolute right-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[12px] font-medium text-ink backdrop-blur">Pipeline output</span>
      <input type="range" min="0" max="100" value={x} onChange={(e) => setX(+e.target.value)} aria-label="Compare raw and segmented" className="absolute inset-x-0 bottom-0 h-8 w-full cursor-ew-resize opacity-0" />
    </div>
  );
}

function TryIt() {
  const [files, setFiles] = useState(SAMPLE.map((f) => ({ ...f, st: "idle", p: 0 })));
  const [sent, setSent] = useState({});
  const [phase, setPhase] = useState("idle");
  const [job, setJob] = useState(null);
  const [note, setNote] = useState("");
  const [pick, setPick] = useState(null);
  const [over, setOver] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const patch = (name, v) => setFiles((fs) => fs.map((f) => (f.name === name ? { ...f, ...v } : f)));

  async function run() {
    if (phase === "running") return;
    setPhase("running"); setJob(null); setNote("");
    const base = name => name.split("/").pop();
    let list;
    setFiles((fs) => { list = fs.map((f) => ({ ...f, st: "idle", p: 0 })); return list; });
    await sleep(50);
    const fresh = [];
    for (const f of list) {
      await sleep(180);
      if (!alive.current) return;
      const prob = checkFile(base(f.name), f.size);
      if (prob) { patch(f.name, { st: "skip", why: `${prob.reason}. ${prob.fix}` }); continue; }
      if (sent[f.name]) { patch(f.name, { st: "before" }); continue; }
      patch(f.name, { st: "queued" }); fresh.push(f);
    }
    if (!fresh.length) { setNote(`Nothing new: ${Object.keys(sent).length} sent before, ${list.filter((f) => checkFile(base(f.name), f.size)).length} skipped. No request was made for them.`); setPhase("done"); return; }
    for (const f of fresh) {
      for (let p = 0; p <= 100; p += 20) { patch(f.name, { st: "up", p }); await sleep(70); }
      patch(f.name, { st: "sent" });
      setSent((s) => ({ ...s, [f.name]: true }));
    }
    for (const [label, pct] of JOB) { setJob({ label, pct, n: fresh.length }); await sleep(label === "succeeded" ? 200 : 750); }
    const withImg = fresh.filter((f) => f.spec);
    if (withImg.length) setPick(withImg[withImg.length - 1].spec);
    setNote(`Saved objects.csv, aggregate.csv and masks.zip for ${fresh.length} file${fresh.length > 1 ? "s" : ""}.`);
    setPhase("done");
  }

  function addFiles(list) {
    const add = [...list].slice(0, 12).map((f) => ({ name: `yours/${f.name}`, size: f.size, st: "idle", p: 0 }));
    setFiles((fs) => [...fs.filter((f) => !add.some((a) => a.name === f.name)), ...add]);
    setPhase("idle");
  }

  const results = files.filter((f) => f.spec && sent[f.name]);
  const stLabel = (f) => ({ idle: "", queued: "new", up: `uploading ${f.p}%`, sent: "uploaded", before: "sent before", skip: "skipped" }[f.st]);
  return (
    <section id="try" className="mx-auto mt-24 max-w-[1200px] px-5 sm:mt-36 sm:px-8">
      <Reveal>
        <h2 className="max-w-[820px] text-[clamp(34px,5vw,60px)] font-bold leading-[1.02] tracking-[-0.045em]">Run it on a folder, right here.</h2>
        <p className="mt-4 max-w-[600px] text-[17px] leading-[1.55] text-body">This runs the tool's checks in your browser against a sample imager folder. Press run, then run again, then add a new image. Drop your own files in to check their names too; nothing leaves your machine.</p>
      </Reveal>
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)]">
        <Reveal delay={0.05}>
          <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
            className={`rounded-[22px] border bg-white p-2 shadow-[0_24px_60px_-40px_rgba(12,13,26,.45)] transition ${over ? "border-brand ring-4 ring-brand/15" : "border-line"}`}>
            <div className="flex items-center gap-2 px-3 pb-2 pt-2 font-mono text-[12.5px] text-body">
              <svg viewBox="0 0 20 20" className="h-4 w-4 text-lilac" fill="currentColor" aria-hidden><path d="M2 5a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5Z" /></svg>
              ./imager
              <label className="ml-auto cursor-pointer rounded-full px-3 py-1 font-sans text-[13px] font-medium text-brand transition hover:bg-mist">
                Add your files<input type="file" multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
              </label>
            </div>
            <ul className="divide-y divide-line rounded-[16px] bg-mist/70">
              {files.map((f) => (
                <li key={f.name} className="relative overflow-hidden px-3 py-3 sm:px-4">
                  {f.st === "up" && <motion.span layout className="absolute inset-y-0 left-0 bg-brand/10" style={{ width: `${f.p}%` }} />}
                  <div className="relative flex items-center gap-3">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${f.st === "skip" ? "bg-[#f59e0b]" : f.st === "sent" || f.st === "before" ? "bg-[#10b981]" : f.st === "up" || f.st === "queued" ? "bg-brand" : "bg-ink/15"}`} />
                    <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">{f.name}</span>
                    <span className="hidden shrink-0 text-[12px] text-mute sm:block">{fmt(f.size)}</span>
                    <span className={`w-[104px] shrink-0 text-right text-[12.5px] font-medium ${f.st === "skip" ? "text-[#b45309]" : f.st === "sent" || f.st === "before" ? "text-[#047857]" : "text-brand"}`}>{stLabel(f)}</span>
                  </div>
                  <AnimatePresence>
                    {f.st === "skip" && (
                      <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease }} className="relative overflow-hidden pl-5 text-[13px] leading-[1.45] text-body">
                        <span className="block pt-1.5">{f.why}</span>
                      </motion.p>
                    )}
                  </AnimatePresence>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 p-2 pt-3 sm:flex-row">
              <button onClick={run} disabled={phase === "running"} className="flex h-[52px] w-full shrink-0 items-center justify-center rounded-full bg-ink sm:flex-1 text-[15px] font-semibold text-white transition hover:bg-deep active:scale-[.99] disabled:opacity-60">
                {phase === "running" ? "Running…" : Object.keys(sent).length ? "Run again" : "Run biodock-sync"}
              </button>
              <button onClick={() => { if (!files.some((f) => f.name === NEW_ONE.name)) { setFiles((fs) => [...fs, { ...NEW_ONE, st: "idle", p: 0 }]); setPhase("idle"); } }}
                disabled={phase === "running" || !Object.keys(sent).length || files.some((f) => f.name === NEW_ONE.name)}
                className="flex h-[52px] w-full shrink-0 items-center justify-center rounded-full border sm:flex-1 border-line bg-white text-[15px] font-medium transition hover:border-ink/25 disabled:opacity-40">
                Imager writes A04.tif
              </button>
            </div>
          </div>
        </Reveal>
        <Reveal delay={0.12}>
          <div className="flex h-full flex-col rounded-[22px] bg-mist p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 text-[14px]">
              <span className="font-semibold">Analysis job</span>
              <span className="text-body">{job ? `${job.n} file${job.n > 1 ? "s" : ""} · ${job.label}` : phase === "done" ? "not needed" : "waiting for a run"}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-deep via-brand to-lilac" animate={{ width: `${job?.pct ?? 0}%` }} transition={{ duration: 0.6, ease }} />
            </div>
            <AnimatePresence mode="wait">
              <motion.p key={note} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 min-h-[44px] text-[14px] leading-[1.5] text-body">
                {note || "One job per batch, so a run of 40 images is one analysis, not 40."}
              </motion.p>
            </AnimatePresence>
            <div className="mt-2 flex-1">
              {pick && results.length ? (
                <>
                  <Compare id={pick} />
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {results.map((f) => (
                      <button key={f.name} onClick={() => setPick(f.spec)} className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] ring-2 transition ${pick === f.spec ? "ring-brand" : "ring-transparent opacity-70 hover:opacity-100"}`} aria-label={f.name}>
                        <img src={S(f.spec, "seg")} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px] text-mute">Images are Biodock's own examples, standing in for your pipeline's output.</p>
                </>
              ) : (
                <div className="grid aspect-square w-full place-items-center rounded-[18px] border border-dashed border-ink/15 bg-white/60 p-8 text-center text-[14px] text-mute">Results show up here after the run.</div>
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- rules ---------- */
const RULES = [
  { t: "Names checked before upload", d: "Lower-case extension, only letters, numbers, spaces, _ - and ., accepted formats, 5 GB per file. A bad name is skipped with the exact rename to use, and costs no request.", src: [["Limitations", "/limitations"], ["Files", "/resources/files"]] },
  { t: "Stays under 100 requests a minute", d: "A client-side budget spaces requests so bulk uploads don't hit the limit, and a 429 from a shared university gateway is waited out and retried with the file rewound.", src: [["Limitations", "/limitations"]] },
  { t: "Never uploads the same image twice", d: "Files are tracked by content hash, so renamed copies and re-runs are skipped. State is saved after every upload, so a crash mid-batch resumes where it stopped." },
  { t: "Resumes a submitted job", d: "If the machine restarts while a job runs, the next run waits on that job instead of submitting and paying for it again.", src: [["Analysis jobs", "/resources/analysis-jobs"]] },
  { t: "Fresh download links", d: "Result links expire after 24 hours, so the CSVs and masks are fetched as soon as the job finishes, into one folder per job." },
  { t: "Workspaces and every page of results", d: "Send --workspace or set BIODOCK_WORKSPACE. Lists walk every page with startingAfter, so the 230th pipeline isn't missed.", src: [["Authentication", "/authentication"], ["Resources", "/resources"]] },
];

function Rules() {
  return (
    <section id="rules" className="mx-auto mt-28 max-w-[1200px] px-5 sm:mt-40 sm:px-8">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:gap-16">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="text-[clamp(34px,4.6vw,56px)] font-bold leading-[1.02] tracking-[-0.045em]">It follows your API's rules, so runs don't fail halfway.</h2>
          <p className="mt-5 max-w-[420px] text-[17px] leading-[1.55] text-body">Your docs already say what a script has to get right. Each of these is handled in the code and covered by a test against a local stand-in for the API.</p>
          <img src="s/step-ask.webp" alt="The Biodock app" className="mt-8 hidden w-full rounded-[18px] border border-line shadow-[0_30px_60px_-40px_rgba(12,13,26,.5)] lg:block" loading="lazy" />
        </Reveal>
        <ol className="border-t border-line">
          {RULES.map((r, k) => (
            <Reveal as="li" key={r.t} delay={k * 0.04} className="grid gap-2 border-b border-line py-6 sm:grid-cols-[48px_minmax(0,1fr)] sm:py-7">
              <span className="font-mono text-[13px] text-lilac">{String(k + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-[20px] font-semibold tracking-[-0.025em]">{r.t}</h3>
                <p className="mt-2 max-w-[560px] text-[16px] leading-[1.55] text-body">{r.d}</p>
                {r.src && <p className="mt-2 text-[13px] text-mute">From {r.src.map(([n, h], j) => <span key={h}>{j ? " and " : ""}<a className="text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand" href={DOCS + h}>{n}</a></span>)}</p>}
              </div>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- python ---------- */
const TESTS = ["Names checked against the documented rules", "Bad key returns a clear 401", "Pagination walks all 230 pipelines", "A 429 is waited out and retried", "101 calls in a minute: one pause, no 429", "Bad name rejected before any request", "Upload, submit, wait and masks end to end", "API error messages are passed through", "Only new files upload; results saved per job", "A pending job is resumed, not resubmitted", "Folder paths validated (empty, slashes)"];

function Python() {
  const k = "text-[#a99cff]", s = "text-[#7ee0b2]", c = "text-[#5d6188]";
  return (
    <section className="mx-auto mt-28 max-w-[1200px] px-5 sm:mt-40 sm:px-8">
      <div className="overflow-hidden rounded-[28px] bg-term text-white">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] lg:p-14">
          <Reveal>
            <h2 className="text-[clamp(32px,4.2vw,52px)] font-bold leading-[1.02] tracking-[-0.045em]">Or call it from Python.</h2>
            <p className="mt-4 max-w-[420px] text-[17px] leading-[1.55] text-[#b9bcd6]">The same client the CLI uses, for a dashboard button, a QC alarm or a notebook. Errors come back with the API's own message.</p>
            <ul className="mt-7 grid gap-2">
              {TESTS.map((t, i) => (
                <motion.li key={t} initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: i * 0.04, ease }} className="flex items-start gap-2.5 text-[14px] text-[#d6d8ea]">
                  <svg viewBox="0 0 16 16" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[#7ee0b2]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m3 8.5 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" /></svg>{t}
                </motion.li>
              ))}
            </ul>
            <p className="mt-5 font-mono text-[12px] text-[#7c80a3]">python -m unittest tests.test_sync  ·  Ran 11 tests, OK</p>
          </Reveal>
          <Reveal delay={0.1}>
            <pre className="overflow-x-auto rounded-[18px] bg-white/[.04] p-5 font-mono text-[11.5px] leading-[1.85] text-[#d6d8ea] ring-1 ring-white/10 sm:p-7 sm:text-[13px]">
<span className={k}>from</span> biodock_sync <span className={k}>import</span> Client{"\n\n"}
bd = Client(os.environ[<span className={s}>"BIODOCK_API_KEY"</span>], workspace=<span className={s}>"my-lab"</span>){"\n\n"}
pipeline = bd.pipelines()[<span className={s}>0</span>][<span className={s}>"id"</span>]   <span className={c}># newest active model</span>{"\n"}
ids = [bd.upload(p, <span className={s}>"exp_1/day_2"</span>)[<span className={s}>"id"</span>] <span className={k}>for</span> p <span className={k}>in</span> new_images]{"\n"}
job = bd.submit_job(pipeline, ids, name=<span className={s}>"plate 1, 06:00"</span>){"\n\n"}
done = bd.wait_job(job[<span className={s}>"id"</span>])          <span className={c}># polls every minute</span>{"\n"}
bd.download(done[<span className={s}>"objectsDataCSVUrl"</span>], <span className={s}>"plate1/objects.csv"</span>){"\n"}
bd.download(bd.masks(job[<span className={s}>"id"</span>]), <span className={s}>"plate1/masks.zip"</span>)
            </pre>
            <div className="mt-4 grid gap-3 sm:flex">
              <a href={REPO} className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition hover:scale-[1.02] active:scale-[.98]"><GitHubIcon className="h-4 w-4" />dhruvpaleja/biodock-sync</a>
              <a href={`${REPO}/blob/main/tests/mock_biodock.py`} className="flex h-[52px] items-center justify-center rounded-full px-6 text-[15px] font-medium text-white ring-1 ring-white/20 transition hover:ring-white/40">See the API stand-in</a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ---------- me ---------- */
function Me() {
  return (
    <section className="mx-auto mt-24 max-w-[1200px] px-5 sm:mt-32 sm:px-8">
      <Reveal className="grid items-center gap-6 rounded-[24px] border border-line bg-white p-6 sm:p-10 md:grid-cols-[minmax(0,1fr)_auto]">
        <p className="max-w-[760px] text-[19px] leading-[1.5] tracking-[-0.01em] text-body sm:text-[22px]">
          <span className="font-semibold text-ink">I'm Dhruv, a fullstack engineer.</span> Five years across TypeScript, React, Node and Python; I built Soul Yatri's backend (NestJS, 157 Prisma models, WhatsApp automation and an MCP server) with coding agents. I'd like to build the next piece with your team, remote, starting now.
        </p>
        <a href="https://dhruvpaleja.vercel.app" className="flex h-[54px] items-center justify-center rounded-full bg-brand px-7 text-[15px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)] transition hover:bg-brand2 active:scale-[.98]">See my work</a>
      </Reveal>
    </section>
  );
}

function ConceptStrip() {
  return (
    <div className="fixed inset-x-0 top-0 z-[60] flex h-7 items-center justify-center gap-1.5 border-b border-white/10 bg-[#0b0b0c] px-3 text-center text-[12px] leading-none text-white/80" style={{ fontFamily: "system-ui, sans-serif" }}>
      <span>Concept by <a href="https://dhruvpaleja.vercel.app" className="text-white underline underline-offset-2">Dhruv Paleja</a> &middot; not Biodock&rsquo;s official site</span>
    </div>
  );
}

export default function App() {
  useSmoothScroll();
  return (
    <>
      <ConceptStrip />
      <Nav />
      <main>
        <Hero />
        <Ticker />
        <TryIt />
        <Rules />
        <Python />
        <Me />
      </main>
      <footer className="mx-auto mt-20 max-w-[1200px] px-5 pb-10 text-[13px] leading-[1.6] text-mute sm:px-8">
        Unsolicited concept by <a className="underline underline-offset-2" href="https://dhruvpaleja.vercel.app">Dhruv Paleja</a>, not affiliated with Biodock. Built from the public docs; the terminal shows a real run against the repo's local stand-in for the API (tests/mock_biodock.py), not your servers. Specimen images are from biodock.ai. MIT licensed.
      </footer>
    </>
  );
}
