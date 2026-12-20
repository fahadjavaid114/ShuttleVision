import { useState, useRef, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Github,
  Upload,
  Play,
  Pause,
  StepForward,
  StepBack,
  ScanLine,
  Footprints,
} from "lucide-react";
import { blank, clock, type Side, type Rally, type Match } from "./model";
import { scan } from "./tracking";
import { Overlay } from "./Overlay";
import { screen } from "./geometry";
import { Court } from "./Court";
import { Results, Maps } from "./Results";
import { splitRallies } from "./rallies";
import "./style.css";

type Mode = "Game" | "Freestyle";
const RallyChart = lazy(() => import("./RallyChart"));
function App() {
  const [file, choose] = useState<File>();
  const [mode, setMode] = useState<Mode>();
  const [m, set] = useState<Match>(blank);
  const [clip, selectClip] = useState<Rally>();
  const [url, source] = useState("");
  const [progress, status] = useState<number>();
  const [checkingShots, checkShots] = useState(false);
  const [error, warn] = useState("");
  const [t, time] = useState(0);
  const [duration, length] = useState(0);
  const [playing, play] = useState(false);
  const [rate, speed] = useState(1);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = progress !== undefined;
  const court = m.corners.length === 4;
  const ready = !busy && m.frames.length > 0;
  useEffect(
    () => () => {
      abort.current?.abort();
      URL.revokeObjectURL(url);
    },
    [url],
  );
  function description(id: Side) {
    const name = m.shirts?.[id];
    return name
      ? name + " shirt"
      : court
        ? id === 0
          ? "Far end"
          : "Near end"
        : "Shirt unclear";
  }
  async function analyze(selection: Mode) {
    if (!file || busy) return;
    setMode(selection);
    checkShots(false);
    status(0);
    warn("");
    const controller = new AbortController();
    abort.current = controller;
    const signal = controller.signal;
    try {
      const result = await scan(
        url,
        selection === "Game",
        status,
        signal,
        (corners) => set((old) => ({ ...old, corners })),
      );
      if (signal.aborted) return;
      const rallies = splitRallies(
        result.frames,
        result.duration,
        result.calibrated,
      );
      length(result.duration);
      let strokes: Pick<Match, "shots"> | undefined;
      if (result.court && result.frames.some((f) => f.players.every(Boolean))) {
        checkShots(true);
        status(0);
        try {
          const { shotScan } = await import("./shotScan");
          strokes = await shotScan(
            file,
            result.frames,
            result.court,
            result.duration,
            signal,
            status,
          );
        } catch {
          // Preserve player tracking when the browser lacks a compatible frame decoder.
        }
        if (signal.aborted) return;
      }
      set((old) => ({
        ...old,
        shots: strokes?.shots ?? [],
        frames: result.frames,
        rallies,
        shirts: result.shirts,
        engine: "EfficientDet",
        analyzed: true,
      }));
    } catch {
      if (!signal.aborted)
        warn(
          "Sorry, we couldn’t analyse this recording. Check your connection or try a playable MP4.",
        );
    } finally {
      if (abort.current === controller) status(undefined);
    }
  }
  function open(f: File) {
    if (
      !f.type.startsWith("video/") &&
      !/\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(f.name)
    ) {
      warn("Please choose a video, such as an MP4.");
      return;
    }
    abort.current?.abort();
    abort.current = null;
    status(undefined);
    pause();
    set(blank());
    setMode(undefined);
    selectClip(undefined);
    warn("");
    time(0);
    length(0);
    choose(f);
    source(URL.createObjectURL(f));
  }
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => time(video.current?.currentTime ?? 0), 35);
    return () => clearInterval(id);
  }, [playing]);
  useEffect(() => {
    if (t >= duration) play(false);
    if (clip && playing && t >= clip.end) {
      pause();
      seek(clip.end);
    }
  }, [t, duration, clip, playing]);
  function seek(v: number) {
    const next = Math.min(duration, Math.max(0, v));
    if (video.current) video.current.currentTime = next;
    time(next);
  }
  function pause() {
    video.current?.pause();
    play(false);
  }
  function playClip(r: Rally) {
    pause();
    selectClip(r);
    seek(r.start);
    void startPlayback();
  }
  function jump(v: number) {
    selectClip(undefined);
    pause();
    seek(v);
  }
  async function toggle() {
    if (playing) return pause();
    if (clip && (t >= clip.end || t < clip.start)) seek(clip.start);
    else if (t >= duration) seek(0);
    await startPlayback();
  }
  async function startPlayback() {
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
  return (
    <main
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);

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

            onClick={() => picker.current?.click()}
          >
            <Upload />
            Drop rally video
          </button>
          <input
            ref={picker}
            hidden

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

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!file ? (
        <section className="welcome">
          <h1>Review your badminton video</h1>
          <p>Upload a single rally or several rallies in one video.</p>
          <button className="drop" onClick={() => picker.current?.click()}>
            <Upload />
            <strong>Drop a video here or browse files</strong>
            <small>
              Leave the breaks in so ShuttleVision can split the rallies into
              clips for replay.
            </small>
          </button>
          <small>Your recording stays in this browser.</small>
        </section>
      ) : !mode ? (
        <section className="welcome">
          <small>{file.name}</small>
          <h1>How were you playing?</h1>
          <div className="options">
            <button onClick={() => analyze("Game")}>
              <ScanLine />
              <strong>Game</strong>
              <span>
                Singles on a marked court. A steady view from behind works best.
              </span>
            </button>
            <button onClick={() => analyze("Freestyle")}>
              <Footprints />
              <strong>Freestyle</strong>
              <span>
                Casual play from any angle, with or without court lines or a
                net.
              </span>
            </button>
          </div>
          <p>Choose one and the analysis starts automatically.</p>
        </section>
      ) : (
        <>
          <div className="title">
            <div>
              <small>{mode}</small>
              <h1>{file.name}</h1>
            </div>
            {ready && (
              <div className="row">
                {([0, 1] as const).map(
                  (id) =>
                    m.frames.some((f) => f.players[id]) && (
                      <span key={id} className={"p" + id}>
                        Player {id + 1} ({description(id)})
                      </span>
                    ),
                )}
              </div>
            )}
          </div>
          <section className="workspace">
            <div>
              <article>
                <div className="stage">
                  <div className="film">
                    <video
                      ref={video}
                      src={url}
                      playsInline
                      onLoadedMetadata={(e) => length(e.currentTarget.duration)}
                      onSeeked={(e) => time(e.currentTarget.currentTime)}
                      onEnded={() => play(false)}
                      onError={() =>
                        warn(
                          "Sorry, this video can’t play here. Try an H.264 MP4.",
                        )
                      }
                    />
                    {ready && <Overlay m={m} t={t} />}
                    {court && (
                      <svg
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                      >
                        <polygon
                          points={m.corners
                            .map(([x, y]) => x * 100 + "," + y * 100)
                            .join(" ")}
                          fill="none"
                          stroke="#c1f868"
                          strokeWidth=".35"
                        />
                        {[4.72 / 13.4, 1 - 4.72 / 13.4].map((v) => {
                          const endpoints = [0, 1].map((u) =>
                            screen(m.corners, [u, v]),
                          );
                          return (
                            <polyline
                              key={v}
                              points={endpoints
                                .map(([x, y]) => x * 100 + "," + y * 100)
                                .join(" ")}
                              stroke="white"
                              strokeDasharray="1 1"
                              strokeWidth=".25"
                            />
                          );
                        })}
                      </svg>
                    )}
                    {m.corners.map(([x, y], i) => (
                      <b
                        className={
                          "corner " + (i === 1 || i === 2 ? "right-edge" : "")
                        }
                        key={i}
                        style={{ left: x * 100 + "%", top: y * 100 + "%" }}
                      >
                        {
                          ["Far left", "Far right", "Near right", "Near left"][
                            i
                          ]
                        }
                      </b>
                    ))}
                  </div>
                </div>
                <div className="controls">
                  <input
                    aria-label="Playback position"
                    type="range"
                    min="0"
                    max={duration}
                    step=".001"
                    value={t}
                    onChange={(e) => {
                      selectClip(undefined);
                      seek(+e.target.value);
                    }}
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
                    <button
                      title="Forward 0.04s"
                      onClick={() => jump(t + 0.04)}
                    >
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

              {ready && court && (
                <details>
                  <summary>Watch movement from above</summary>
                  <Court match={m} time={t} />
                </details>
              )}
            </div>
            {busy ? (
              <article className="pad self-start" role="status">
                <h2>
                  {checkingShots
                    ? "Checking shuttle flights…"
                    : mode === "Game" && !court && !progress
                      ? "Finding the court…"
                      : "Looking for movement…"}
                </h2>
                <p>
                  {checkingShots
                    ? "Looking for smashes and drop shots."
                    : court
                      ? "Four corners marked. Preparing your rally clips."
                      : "We’re checking the footage for players and breaks in play."}
                </p>
                <progress
                  className="w-full accent-lime-300"
                  max={100}
                  value={progress || undefined}
                />
                <div className="row justify-between mt-3">
                  <small>
                    {progress ? progress + "% complete" : "Keep this tab open"}
                  </small>
                  <button
                    onClick={() => {
                      abort.current?.abort();
                      abort.current = null;
                      status(undefined);
                      setMode(undefined);
                      set(blank());
                      pause();
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </article>
            ) : ready ? (
              <Results
                match={m}
                game={mode === "Game"}
                duration={duration}
                description={description}
                clip={clip}
                playClip={playClip}
                review={(t) => {
                  selectClip(undefined);
                  seek(Math.max(0, t - 0.5));
                  void startPlayback();
                }}
                reset={() => {
                  pause();
                  selectClip(undefined);
                }}
              />
            ) : null}
          </section>
          {ready && m.rallies.length > 1 && (
            <Suspense>
              <RallyChart
                m={m}
                jump={(start) => {
                  const rally = m.rallies.find((r) => r.start === start);
                  if (rally) playClip(rally);
                }}
              />
            </Suspense>
          )}
          {ready && court && <Maps match={m} clip={clip} />}
          <footer>
            Video and results stay in this tab. Open another recording to start
            over.
          </footer>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
