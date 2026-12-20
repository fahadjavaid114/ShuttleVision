import { Play } from "lucide-react";
import { clock, measure, type Match, type Side, type Rally } from "./model";
import { Court } from "./Court";
import { useMemo } from "react";

export function Results({
  match,
  description,
  clip,
  playClip,
  reset,
}: {
  match: Match;
  description: (id: Side) => string;
  clip?: Rally;
  playClip: (r: Rally) => void;
  reset: () => void;
}) {
  const stats = useMemo(() => {
    const frames = clip
      ? match.frames.filter((f) => f.t >= clip.start && f.t < clip.end)
      : match.frames;
    return ([0, 1] as const).map((id) => {
      const data = measure(match, frames, id);
      const zones = [0, 0, 0];
      for (const [, y] of data.positions)
        zones[Math.min(2, Math.floor(Math.abs(y - 0.5) * 6))]++;
      return {
        ...data,
        coverage: Math.round(
          (100 * data.positions.length) / Math.max(1, frames.length),
        ),
        zone: ["near the net", "in midcourt", "near the back line"][
          zones.indexOf(Math.max(...zones))
        ],
      };
    });
  }, [match, clip]);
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
                " seconds of play"
              : "No clear rally found"}
        </p>
        {stats.map(({ seconds, distance, coverage, zone }, i) => (
          <div className="player-result" key={i}>
            <h3 className={"p" + i}>
              P{i + 1} · {description(i as Side)}
            </h3>
            {seconds > 0 && coverage >= 25 ? (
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
          </div>
        ))}
        <small>Estimates use the parts where each player was visible.</small>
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
      <p>
        Brighter squares show where each player spent more time. The far end is
        on the left.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {maps.map((positions, id) => (
          <article className="pad" key={id}>
            <h3 className={"p" + id}>Player {id + 1}</h3>
            {positions.length ? (
              <Court match={match} time={0} heat={positions} />
            ) : (
              <p>No positions found.</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
