import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Overlay } from "./Overlay";
import { lazy, Suspense } from "react";
const RallyChart = lazy(() => import("./RallyChart"));
import {
  Activity,
  Github,
  Upload,
  Play,
  Pause,
  StepBack,
  StepForward,
  Trash2,
  Plus,
  Flag,
  ScanLine,
  Pencil,
  ArrowLeftRight,
} from "lucide-react";
import {
  at,
  blank,
  clock,
  demo,
  identity,
  measure,
  types,
  validRally,
  type Match,
  type Point,
  type Side,
} from "./model";
import { Court } from "./Court";
import { scan, project } from "./tracking";
import { identify } from "./shirts";
import "./style.css";

const sides = [0, 1] as const;
function App() {
  const [m, set] = useState<Match>(demo);
  const [marking, annotate] = useState(false);
  const marks = m.shuttleMarks ?? [];
  const [file, choose] = useState<File>();
  const [url, source] = useState("");
  const [reading, read] = useState(false);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    read(true);
    identify(url, controller.signal)
      .then((shirts) => {
        if (!controller.signal.aborted) set((old) => ({ ...old, shirts }));
      })
      .catch(() => {
        if (!controller.signal.aborted)
          warn(
            "Could not identify shirts. Edit player descriptions with the pencil.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) read(false);
      });
    return () => controller.abort();
  }, [url]);
  function description(id: Side) {
    const end = id === 0 ? "Far end" : "Near end";
    const shirt = m.shirts?.[id];
    const same = shirt && shirt === m.shirts?.[1 - id];
    return (
      m.descriptions?.[id] ||
      (shirt
        ? shirt + " shirt" + (same ? " · " + end + " start" : "")
        : end + " start")
    );
  }
  function rename(id: Side) {
    const result = prompt(
      "Describe Player " + (id + 1) + " (clear to restore automatic label)",
      description(id),
    );
    if (result === null) return;
    set((old) => {
      const descriptions = [...(old.descriptions ?? ["", ""])];
      descriptions[id] = result.trim().slice(0, 36);
      return { ...old, descriptions };
    });
  }
  const [t, time] = useState(0);
  const [duration, length] = useState(121);
  const [playing, play] = useState(false);
  const [rate, speed] = useState(1);
  const [start, mark] = useState<number>();
  const [side, player] = useState<Side>(0);
  const [type, label] = useState("Unknown");
  const [tab, view] = useState("Rallies");
  const [filter, select] = useState("All");
  const [cal, setCal] = useState<Point[]>();
  const [progress, status] = useState<number>();
  const [error, warn] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const key = file
    ? "sv:" + file.name + ":" + file.size + ":" + file.lastModified
    : "";
  const current = at(m, t);
  const end = m.rallies.at(-1)?.end;
  useEffect(() => {
    if (!url && end) length(Math.max(121, end));
  }, [url, end]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => {
    if (key)
      try {
        localStorage.setItem(key, JSON.stringify(m));
      } catch {
        warn("Browser storage full. Changes could not be saved.");
      }
  }, [key, m]);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(
      () =>
        time((old) =>
          Math.min(duration, video.current?.currentTime ?? old + 0.04 * rate),
        ),
      40,
    );
    return () => clearInterval(id);
  }, [playing, rate, duration]);
  useEffect(() => {
    if (t >= duration) play(false);
  }, [t, duration]);
  function seek(v: number) {
    const next = Math.min(duration, Math.max(0, v));
    if (video.current) video.current.currentTime = next;
    time(next);
  }
  function pause() {
    video.current?.pause();
    play(false);
  }
  function jump(v: number) {
    pause();
    seek(v);
  }
  async function toggle() {
    if (playing) return pause();
    if (t >= duration) seek(0);
    try {
      if (video.current) {
        video.current.playbackRate = rate;
        await video.current.play();
      }
      play(true);
    } catch {
      warn("Playback unavailable. Try an H.264 MP4.");
    }
  }
  function open(f: File) {
    if (busy) return;
    if (
      !f.type.startsWith("video/") &&
      !/\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(f.name)
    ) {
      warn("Choose a video file, such as an MP4.");
      return;
    }
    annotate(false);
    pause();
    mark(undefined);
    setCal(undefined);
    warn("");
    view("Rallies");
    choose(f);
    source(URL.createObjectURL(f));
    time(0);
    length(0);
    const stored = localStorage.getItem(
      "sv:" + f.name + ":" + f.size + ":" + f.lastModified,
    );
    set(stored ? JSON.parse(stored) : blank());
  }
  async function detect(local = false) {
    if (!file) return;
    pause();
    warn("");
    status(0);
    const controller = new AbortController();
    abort.current = controller;
    try {
      project(m.corners);
      let frames;
      if (local) {
        const data = new FormData();
        data.append("video", file);
        data.append("corners", JSON.stringify(m.corners));
        const response = await fetch("/track", {
          method: "POST",
          body: data,
          signal: controller.signal,
        });
        if (!response.ok)
          throw Error("Local tracker failed. Check the Python terminal.");
        frames = await response.json();
      } else frames = await scan(url, m.corners, status, controller.signal);
      if (!controller.signal.aborted)
        set((old) => ({
          ...old,
          frames,
          engine: local ? "YOLO" : "EfficientDet",
        }));
    } catch (e) {
      if (!controller.signal.aborted) warn(String(e));
    } finally {
      status(undefined);
    }
  }
  function edit(i: number) {
    const r = m.rallies[i];
    const input = prompt(
      "Start and end in seconds, separated by a space",
      r.start + " " + r.end,
    );
    if (!input) return;
    const [a, b] = input.trim().split(/\s+/).map(Number);
    const next = { ...r, start: a, end: b };
    if (!validRally(m, next, duration, i))
      return warn("Choose a valid non-overlapping interval.");
    set({
      ...m,
      rallies: m.rallies
        .map((v, j) => (i === j ? next : v))
        .sort((a, b) => a.start - b.start),
    });
  }
  const active = m.rallies.reduce((n, r) => n + r.end - r.start, 0);
  const busy = progress !== undefined;
  const p = m.frames.findLast((f) => f.t <= t);
  return (
    <main
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = busy ? "none" : "copy";
        setDragging(!busy);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (busy) return;
        const files = e.dataTransfer.files;
        if (files.length !== 1) return warn("Drop one rally video at a time.");
        open(files[0]);
      }}
    >
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-xl border-2 border-dashed border-[#c1f868] bg-black/80 text-xl text-[#c1f868]">
          Drop rally video
        </div>
      )}
      <header>
        <div className="flex items-center gap-4">
          <div className="brand">
            <Activity />
            Shuttle<span>Vision</span>
          </div>
          <a
            className="inline-flex items-center gap-2 rounded-lg border border-[#354045] px-3 py-2 text-sm font-medium hover:text-[#c1f868] focus-visible:outline-[#c1f868]"
            href="https://github.com/fahadjavaid114/ShuttleVision"
            target="_blank"
            rel="noopener noreferrer"
            title="Open the private ShuttleVision repository in a new tab"
          >
            <Github size={16} /> GitHub
          </a>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            className="primary"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <Upload />
            Drop rally video
          </button>
          <input
            ref={picker}
            hidden
            disabled={busy}
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) open(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>
      <div className="title">
        <div>
          <small>
            {file ? "LOCAL VIDEO · SINGLES" : "SIMULATED MATCH · SINGLES"}
          </small>
          <h1>{file?.name ?? "Match review"}</h1>
        </div>
        <div className="flex gap-3 flex-wrap">
          {sides.map((id) => (
            <button
              key={id}
              className={"p" + id}
              title="Edit player description"
              onClick={() => rename(id)}
            >
              Player {id + 1} ({description(id)}){" "}
              <strong>{m.rallies.filter((r) => r.winner === id).length}</strong>
              <Pencil />
            </button>
          ))}
        </div>
      </div>
      {file && (
        <small className="block mb-3">
          {reading
            ? "Checking shirt colors…"
            : "Shirt colors are estimates. Select a player to edit."}{" "}
          P1 starts far, P2 starts near.
        </small>
      )}
      {error && (
        <button className="error" onClick={() => warn("")}>
          {error} ×
        </button>
      )}
      <section className="workspace">
        <div>
          <article>
            <div className="stage">
              {url ? (
                <div
                  className="film"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (!cal) {
                      if (marking) {
                        pause();
                        const point: Point = [
                          (e.clientX - rect.left) / rect.width,
                          (e.clientY - rect.top) / rect.height,
                        ];
                        set({
                          ...m,
                          shuttleMarks: [
                            ...marks.filter((v) => Math.abs(v.t - t) > 0.005),
                            { t, point },
                          ].sort((a, b) => a.t - b.t),
                        });
                      }
                      return;
                    }
                    const next: Point[] = [
                      ...cal,
                      [
                        (e.clientX - rect.left) / rect.width,
                        (e.clientY - rect.top) / rect.height,
                      ],
                    ];
                    if (next.length === 4) {
                      try {
                        project(next);
                        set({
                          ...m,
                          corners: next,
                          frames: [],
                          engine: undefined,
                        });
                        setCal(undefined);
                        warn("");
                      } catch (e) {
                        warn(String(e));
                        setCal([]);
                      }
                    } else setCal(next);
                  }}
                >
                  <video
                    ref={video}
                    src={url}
                    playsInline
                    onLoadedMetadata={(e) => length(e.currentTarget.duration)}
                    onSeeked={(e) => time(e.currentTarget.currentTime)}
                    onEnded={() => play(false)}
                    onError={() => warn("Unsupported video. Try H.264 MP4.")}
                  />
                  {!cal && m.corners.length === 4 && <Overlay m={m} t={t} />}
                  {marks
                    .filter((v) => v.t <= t + 0.005 && v.t > t - 0.65)
                    .map((v) => (
                      <span
                        key={v.t}
                        className="absolute pointer-events-none bg-white rounded-full size-3 border border-black -translate-1/2"
                        style={{
                          left: v.point[0] * 100 + "%",
                          top: v.point[1] * 100 + "%",
                          opacity: 1 - (t - v.t) / 0.65,
                        }}
                      />
                    ))}
                  {(cal ?? m.corners).map(([x, y], i) => (
                    <b
                      className="dot"
                      key={i}
                      style={{ left: x * 100 + "%", top: y * 100 + "%" }}
                    >
                      {i + 1}
                    </b>
                  ))}
                </div>
              ) : (
                <Court match={m} time={t} />
              )}
            </div>
            <div className="controls">
              {file && (
                <div className="row mb-3">
                  <button
                    disabled={!!cal}
                    className={marking ? "chosen" : ""}
                    onClick={() => {
                      pause();
                      annotate(!marking);
                    }}
                  >
                    {marking ? "Finish marking" : "Mark shuttle"}
                  </button>
                  {marking && (
                    <small>Click the shuttle on each paused frame.</small>
                  )}
                  {marks.length > 0 && (
                    <>
                      <select
                        aria-label="Jump to shuttle mark"
                        value=""
                        onChange={(e) => jump(Number(e.target.value))}
                      >
                        <option disabled value="">
                          {marks.length} marks
                        </option>
                        {marks.map((v) => (
                          <option key={v.t} value={v.t}>
                            {v.t.toFixed(3)} s
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={!marks.some((v) => Math.abs(v.t - t) < 0.005)}
                        onClick={() =>
                          set({
                            ...m,
                            shuttleMarks: marks.filter(
                              (v) => Math.abs(v.t - t) >= 0.005,
                            ),
                          })
                        }
                      >
                        Remove mark
                      </button>
                    </>
                  )}
                </div>
              )}
              <input
                aria-label="Playback position"
                type="range"
                min="0"
                max={duration}
                step=".001"
                value={t}
                onChange={(e) => seek(+e.target.value)}
              />
              <div className="row">
                <button title="Back 0.04s" onClick={() => jump(t - 0.04)}>
                  <StepBack />
                </button>
                <button
                  className="primary"
                  title={playing ? "Pause" : "Play"}
                  onClick={toggle}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button title="Forward 0.04s" onClick={() => jump(t + 0.04)}>
                  <StepForward />
                </button>
                <code>
                  {clock(t)}.
                  {String(Math.floor(t * 100) % 100).padStart(2, "0")} /{" "}
                  {clock(duration)}
                </code>
                <select
                  className="ml-auto"
                  value={rate}
                  onChange={(e) => {
                    speed(+e.target.value);
                    if (video.current)
                      video.current.playbackRate = +e.target.value;
                  }}
                >
                  {[0.25, 0.5, 1, 1.5, 2].map((n) => (
                    <option value={n} key={n}>
                      {n}×
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </article>
          <article className="pad">
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  if (start === undefined) return mark(t);
                  const r = { start, end: t };
                  if (!validRally(m, r, duration))
                    return warn(
                      "End after the start and avoid overlapping rallies.",
                    );
                  set({
                    ...m,
                    rallies: [...m.rallies, r].sort(
                      (a, b) => a.start - b.start,
                    ),
                  });
                  mark(undefined);
                  view("Rallies");
                  warn("");
                }}
              >
                <Flag />
                {start === undefined
                  ? "Start rally"
                  : "End rally · " + clock(start)}
              </button>
              {start !== undefined && (
                <button onClick={() => mark(undefined)}>Cancel</button>
              )}
              <select
                value={side}
                onChange={(e) => player(+e.target.value as Side)}
              >
                {sides.map((id) => (
                  <option value={id} key={id}>
                    P{id + 1} ({description(id)})
                  </option>
                ))}
              </select>
              <select value={type} onChange={(e) => label(e.target.value)}>
                {types.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <button
                onClick={() => {
                  set({
                    ...m,
                    shots: [...m.shots, { t, side, type }].sort(
                      (a, b) => a.t - b.t,
                    ),
                  });
                  view("Shots");
                  select("All");
                }}
              >
                <Plus />
                Log shot
              </button>
            </div>
          </article>
          {file && (
            <article className="pad">
              <h2>Player tracking</h2>
              <p>
                {cal
                  ? "Click the " +
                    ["far left", "far right", "near right", "near left"][
                      cal.length
                    ] +
                    " singles corner in the video."
                  : "Use a fixed camera behind the baseline. P1 starts at the far end. Calibration replaces previous tracks."}
              </p>
              <div className="row">
                {busy ? (
                  <>
                    <span>Scanning {progress}%</span>
                    <button onClick={() => abort.current?.abort()}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        pause();
                        setCal(cal ? undefined : []);
                      }}
                    >
                      {cal ? "Cancel" : "Mark corners"}
                    </button>
                    <button
                      disabled={!m.corners.length || !!cal}
                      onClick={() => detect()}
                    >
                      <ScanLine />
                      Track in browser
                    </button>
                    {["localhost", "127.0.0.1"].includes(location.hostname) && (
                      <button
                        disabled={!m.corners.length || !!cal}
                        onClick={() => detect(true)}
                      >
                        Local YOLO
                      </button>
                    )}
                    <button
                      onClick={() =>
                        set({
                          ...m,
                          switches: m.switches.includes(t)
                            ? m.switches.filter((v) => v !== t)
                            : [...m.switches, t],
                        })
                      }
                    >
                      <ArrowLeftRight />
                      Switch ends
                    </button>
                  </>
                )}
              </div>
              {m.switches.map((v) => (
                <button
                  key={v}
                  onClick={() =>
                    set({ ...m, switches: m.switches.filter((x) => x !== v) })
                  }
                >
                  {clock(v)} ×
                </button>
              ))}
              {!!p && <Court match={m} time={t} />}
            </article>
          )}
        </div>
        <article className="log">
          <nav>
            {["Rallies", "Shots"].map((v, i) => (
              <button
                key={v}
                className={tab === v ? "chosen" : ""}
                onClick={() => view(v)}
              >
                {v} {i ? m.shots.length : m.rallies.length}
              </button>
            ))}
          </nav>
          {tab === "Rallies" ? (
            <>
              {!m.rallies.length && (
                <p>
                  Mark the start and end of a rally during playback. Select its
                  winner only when confirmed.
                </p>
              )}
              {m.rallies.map((r, i) => (
                <div
                  key={i}
                  className={"entry " + (current === i ? "current" : "")}
                >
                  <button className="event" onClick={() => jump(r.start)}>
                    Rally {String(i + 1).padStart(2, "0")}
                    <small>
                      {clock(r.start)} · {+(r.end - r.start).toFixed(2)}s ·{" "}
                      {
                        m.shots.filter((s) => s.t >= r.start && s.t < r.end)
                          .length
                      }{" "}
                      shots
                    </small>
                  </button>
                  <select
                    aria-label={`Rally ${i + 1} winner`}
                    title={r.winner === undefined ? "Select winner" : description(r.winner)}
                    value={r.winner ?? ""}
                    onChange={(e) =>
                      set({
                        ...m,
                        rallies: m.rallies.map((v, j) =>
                          i === j
                            ? {
                                ...v,
                                winner:
                                  e.target.value === ""
                                    ? undefined
                                    : (+e.target.value as Side),
                              }
                            : v,
                        ),
                      })
                    }
                  >
                    <option value="">—</option>
                    {sides.map((id) => (
                      <option key={id} value={id}>
                        P{id + 1}
                      </option>
                    ))}
                  </select>
                  <button title="Edit times" onClick={() => edit(i)}>
                    <Pencil />
                  </button>
                  <button
                    title="Delete rally"
                    onClick={() =>
                      set({
                        ...m,
                        rallies: m.rallies.filter((_, j) => i !== j),
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <select
                className="m-3"
                value={filter}
                onChange={(e) => select(e.target.value)}
              >
                {["All", ...types].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              {m.shots.map(
                (s, i) =>
                  (filter === "All" || s.type === filter) && (
                    <div key={i} className="entry">
                      <button className="event" onClick={() => jump(s.t)}>
                        {clock(s.t)}.
                        {String(Math.floor(s.t * 100) % 100).padStart(2, "0")}
                      </button>
                      <button
                        className={"p" + s.side}
                        onClick={() =>
                          set({
                            ...m,
                            shots: m.shots.map((v, j) =>
                              i === j ? { ...s, side: s.side ? 0 : 1 } : v,
                            ),
                          })
                        }
                      >
                        P{s.side + 1}
                      </button>
                      <select
                        value={s.type}
                        onChange={(e) =>
                          set({
                            ...m,
                            shots: m.shots.map((v, j) =>
                              i === j ? { ...s, type: e.target.value } : v,
                            ),
                          })
                        }
                      >
                        {types.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      <button
                        title="Delete shot"
                        onClick={() =>
                          set({
                            ...m,
                            shots: m.shots.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ),
              )}
            </>
          )}
        </article>
      </section>
      <section className="metrics">
        {[
          ["Active time", clock(active)],
          [
            "Avg. rally",
            m.rallies.length
              ? (active / m.rallies.length).toFixed(1) + " s"
              : "—",
          ],
          ["Shots logged", m.shots.length],
          [
            "Longest rally",
            m.rallies.length
              ? Math.max(...m.rallies.map((r) => r.end - r.start)).toFixed(1) +
                " s"
              : "—",
          ],
        ].map(([k, v]) => (
          <article className="pad" key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </article>
        ))}
      </section>
      <section className="grid md:grid-cols-2 gap-4">
        {sides.map((id) => {
          const { positions, distance, seconds } = measure(m, m.frames, id);
          return (
            <article key={id} className="pad">
              <h2 className={"p" + id}>
                Player {id + 1} ({description(id)})
              </h2>
              <p>
                {seconds
                  ? distance.toFixed(1) +
                    " m estimated · " +
                    (distance / seconds).toFixed(2) +
                    " m/s · " +
                    seconds.toFixed(1) +
                    " s tracked"
                  : "No continuous track"}{" "}
              </p>
              <Court match={m} time={t} heat={positions} />
              <p>
                Position samples ·{" "}
                {m.frames.length
                  ? Math.round((100 * positions.length) / m.frames.length) +
                    "% coverage"
                  : "Awaiting tracking"}{" "}
                · Far end on left
              </p>
              <div className="row">
                {types.map((v) => {
                  const count = m.shots.filter(
                    (s) => s.side === id && s.type === v,
                  ).length;
                  return count ? (
                    <span key={v}>
                      {v} {count}
                    </span>
                  ) : null;
                })}
              </div>
            </article>
          );
        })}
      </section>
      {m.rallies.length > 0 && (
        <Suspense>
          <RallyChart m={m} jump={jump} />
        </Suspense>
      )}
      <footer>
        {file
          ? "Events save in this browser for the same file."
          : "Simulated data for exploration. Open a recording to begin your own log."}{" "}
        Scores count confirmed rally wins.
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
