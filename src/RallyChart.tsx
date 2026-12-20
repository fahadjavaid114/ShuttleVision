import {
  Bar,
  BarChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import type { Match } from "./model";
export default function RallyChart({
  m,
  jump,
}: {
  m: Match;
  jump: (t: number) => void;
}) {
  const data = m.rallies.map((r, i) => ({
    rally: i + 1,
    seconds: +(r.end - r.start).toFixed(2),
    start: r.start,
  }));
  return (
    <article className="pad mb-4">
      <h2>Rally duration</h2>
      <p>Seconds by rally · Select a bar to replay</p>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart
          data={data}
          onClick={(state) => {
            if (state.activeIndex != null && data[Number(state.activeIndex)])
              jump(data[Number(state.activeIndex)].start);
          }}
        >
          <XAxis dataKey="rally" stroke="#9eaeb3" tickLine={false} />
          <YAxis
            width={40}
            stroke="#9eaeb3"
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "#253137" }}
            contentStyle={{ background: "#0c1113", border: "none" }}
            labelFormatter={(n) => "Rally " + n}
          />
          <Bar
            dataKey="seconds"
            fill="#c1f868"
            maxBarSize={44}
            radius={[5, 5, 0, 0]}
            cursor="pointer"
          />
        </BarChart>
      </ResponsiveContainer>
    </article>
  );
}
