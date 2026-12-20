import { Play } from "lucide-react";
import { clock, measure, type Match, type Side, type Rally } from "./model";
import { Court, heatScale, ShotMap } from "./Court";
import { useMemo } from "react";

export function Results({
  game,
  duration,
  match,
  description,
  clip,
  playClip,
  reset,
  review,
}: {
  game: boolean;
  duration: number;
  match: Match;
  description: (id: Side) => string;
  clip?: Rally;
  playClip: (r: Rally) => void;
  reset: () => void;
  review: (t: number) => void;
}) {
  const calibrated = match.corners.length === 4;
  const stats = useMemo(() => {
    const frames = clip
      ? match.frames.filter((f) => f.t >= clip.start && f.t < clip.end)
      : match.frames;
    return ([0, 1] as const).map((id) => {
      const data = calibrated
        ? measure(match, frames, id)
        : {
            positions: frames.flatMap((f) =>
              f.players[id] ? [f.players[id]!] : [],
            ),
            seconds: 0,
            distance: 0,
          };
      const zones = [0, 0, 0];
      const included = (t: number) =>
        !clip || (t >= clip.start && t < clip.end);
      const shots = match.shots.filter((s) => s.side === id && included(s.t));
      const measured = shots.length > 0;
      for (const [x, y] of data.positions)
        zones[
          Math.min(2, Math.floor(calibrated ? Math.abs(y - 0.5) * 6 : x * 3))
        ]++;
      return {
        ...data,
        shots,
        measured,
        coverage: Math.round(
          (100 * data.positions.length) / Math.max(1, frames.length),
        ),
        zone: (calibrated
          ? ["near the net", "in midcourt", "near the back line"]
          : ["left", "middle", "right"])[zones.indexOf(Math.max(...zones))],
      };
    });
  }, [match, clip, calibrated]);
  if (!stats.some((s) => s.coverage))
    return (
      <aside className="results">
        <article className="pad">
          <h2>{clock(duration)} video</h2>
          <p className="notice">
            Sorry, we couldn’t see the players clearly enough to measure
            movement or find rallies.
          </p>
          <p>
            You can still watch the video. For clearer results, keep both
            players in view and rest the camera on a steady surface.
          </p>
        </article>
      </aside>
    );
  return (
    <aside className="results">
      <article className="pad">
        <div className="row justify-between">
          <h2>
            {clip
              ? "Rally " + (match.rallies.indexOf(clip) + 1)
              : "Your results"}
          </h2>
          {clip && <button onClick={reset}>Full video</button>}
        </div>
        <p>Video length · {clock(duration)}</p>
        {!calibrated && (
          <p className="notice">
            {game
              ? "Sorry, we couldn’t confirm all four corners. Showing what we could see in the video."
              : "Freestyle tracks movement in the picture."}{" "}
            Distance and speed need a clear view of a marked court.
          </p>
        )}
        <p>
          {clip
            ? (clip.end - clip.start).toFixed(1) + " seconds"
            : match.rallies.length
              ? match.rallies.length +
                (match.rallies.length === 1 ? " rally" : " rallies") +
                " · " +
                match.rallies
                  .reduce((s, r) => s + r.end - r.start, 0)
                  .toFixed(1) +
                " seconds in clips"
              : "Sorry, we couldn’t separate the rallies reliably."}
        </p>
        {stats.map(
          ({ seconds, distance, coverage, zone, shots, measured }, i) => (
            <div className="player-result" key={i}>
              <h3 className={"p" + i}>
                P{i + 1} · {description(i as Side)}
              </h3>
              {!coverage ? (
                <p>Sorry, we couldn’t follow this player clearly.</p>
              ) : !calibrated ? (
                <>
                  <p>
                    In view for about{" "}
                    {(
                      ((clip ? clip.end - clip.start : duration) * coverage) /
                      100
                    ).toFixed(1)}{" "}
                    seconds.
                  </p>
                  <p>Seen most often in the {zone} of the picture.</p>
                </>
              ) : seconds > 0 && coverage >= 25 ? (
                <>
                  <strong>{distance.toFixed(1)} m</strong> moved
                  <p>
                    Average speed {((distance / seconds) * 3.6).toFixed(1)} km/h
                  </p>
                  <p>Spent the most time {zone}.</p>
                </>
              ) : (
                <p>Too little visible movement to measure.</p>
              )}
              <small>Visible for {coverage}% of the footage</small>
              {calibrated && (
                <div className="mt-3">
                  {measured ? (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        {(["Smash", "Drop"] as const).map((type) => {
                          const events = shots.filter((s) => s.type === type);
                          return (
                            <div
                              className="rounded-lg bg-black/20 p-2"
                              key={type}
                            >
                              <small>
                                {type === "Smash" ? "Smashes" : "Drop shots"}
                              </small>
                              <div className="text-xl font-semibold">
                                {events.length}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {shots.length > 0 && (
                        <details>
                          <summary>Review estimated shots</summary>
                          <div className="row">
                            {shots.map((s) => (
                              <button key={s.t} onClick={() => review(s.t)}>
                                <Play />
                                {s.type === "Other" ? "Shot" : s.type} ·{" "}
                                {clock(s.t)}
                              </button>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  ) : (
                    <small>Smashes and drops · Couldn’t estimate</small>
                  )}
                </div>
              )}
            </div>
          ),
        )}
        <small>
          {calibrated
            ? "Experimental shot counts use visible shuttle flights. A zero means none detected. Fast or hidden shots may be missed."
            : "Smash and drop estimates need a marked court and a visible shuttle."}
        </small>
      </article>
      <article className="pad">
        <h2>Rally clips</h2>
        <p>Breaks are estimated from player movement.</p>
        <div className="clips">
          {match.rallies.map((r, i) => (
            <button
              key={i}
              className={r === clip ? "chosen" : ""}
              onClick={() => playClip(r)}
            >
              <Play /> Rally {i + 1}
              <span className="ml-auto">
                {clock(r.start)} · {(r.end - r.start).toFixed(1)} s
              </span>
            </button>
          ))}
        </div>
        {!match.rallies.length && (
          <small>Use the video controls to watch the full recording.</small>
        )}
      </article>
    </aside>
  );
}

export function Maps({ match, clip }: { match: Match; clip?: Rally }) {
  const maps = useMemo(() => {
    const frames = clip
      ? match.frames.filter((f) => f.t >= clip.start && f.t < clip.end)
      : match.frames;
    return ([0, 1] as const).map((id) => measure(match, frames, id).positions);
  }, [match, clip]);
  return (
    <section className="my-5">
      <h2>Where players spent time</h2>
      <p>Each map shows one player’s movement. The far end is on the left.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {maps.map((positions, id) => (
          <article className="pad" key={id}>
            <h3 className={"p" + id}>Player {id + 1}</h3>
            {positions.length ? (
              <>
                <Court match={match} time={0} heat={positions} />
                <div
                  className="flex flex-wrap gap-x-5 gap-y-2 text-sm"
                  aria-label="Time spent in each square"
                >
                  {heatScale.map(({ color, label }) => (
                    <span
                      className="inline-flex items-center gap-2"
                      key={color}
                    >
                      <i
                        className="size-3 rounded-sm"
                        style={{ backgroundColor: color }}
                      />
                      {label}
                    </span>
                  ))}
                </div>
                <small className="block mt-2">
                  Colors are relative to this player’s busiest square. Unmarked
                  areas had no detections.
                </small>
              </>
            ) : (
              <p>No positions found.</p>
            )}
            <ShotMap
              side={id as Side}
              shots={match.shots.flatMap((s) =>
                s.side === id &&
                s.destination &&
                (!clip || (s.t >= clip.start && s.t < clip.end))
                  ? [s.destination]
                  : [],
              )}
            />
          </article>
        ))}
      </div>
    </section>
  );
}
