import { useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

// Video tab: blended watch drop-off by Angle / Sub-angle / Format.
// Source: Meta via Triple Whale. "Plays" = video starts (Meta "Video plays");
// 25/50/75/100% = plays that reached that point of the video (Meta "Video plays at X%").
// Blended = summed across every creative in the group, so big spenders weigh most.
const DIMS = [
  { key: "angle", label: "Angle" },
  { key: "sub_angle", label: "Sub-angle" },
  { key: "format", label: "Format" },
];
const COLORS = ["#171512", "#1F5FD0", "#b45309", "#0e7490", "#7c3aed", "#be185d", "#15803d", "#9a8c7a"];
const STEPS = [["25%", "v25"], ["50%", "v50"], ["75%", "v75"], ["100%", "v100"]];

const money = n => n == null ? "—" : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`;
const num = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : `${Math.round(n)}`;
const pct = v => v == null ? "—" : `${v.toFixed(1)}%`;
const th = { padding: "8px 10px", color: "#6B7280", fontWeight: 600, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.3, textAlign: "right", cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" };
const td = { padding: "8px 10px", fontSize: 12, color: "#1F2937", textAlign: "right", fontVariantNumeric: "tabular-nums" };

function roll(name, ads) {
  const s = { name, ads, n: 0, spend: 0, rev: 0, imps: 0, clicks: 0, vplay: 0, v25: 0, v50: 0, v75: 0, v100: 0, secW: 0, secPlays: 0 };
  for (const a of ads) {
    const m = a.metrics || {};
    if (!m.vplay) continue;
    s.n += 1; s.spend += m.spend || 0; s.rev += m.rev || 0; s.imps += m.impressions || 0; s.clicks += m.clicks || 0;
    for (const k of ["vplay", "v25", "v50", "v75", "v100"]) s[k] += m[k] || 0;
    if (a.video_seconds) { s.secW += a.video_seconds * m.vplay; s.secPlays += m.vplay; }
  }
  const r = k => (s.vplay ? (s[k] / s.vplay) * 100 : null);
  return {
    ...s, playRate: s.imps ? (s.vplay / s.imps) * 100 : null,
    p25: r("v25"), p50: r("v50"), p75: r("v75"), p100: r("v100"),
    ctr: s.imps ? (s.clicks / s.imps) * 100 : null,
    clicksPerK: s.vplay ? (s.clicks / s.vplay) * 1000 : null,
    roas: s.spend ? s.rev / s.spend : null,
    avgLen: s.secPlays ? s.secW / s.secPlays : null,
  };
}

export default function VideoTab({ ads, onOpen }) {
  const [dim, setDim] = useState("angle");
  const [minPlays, setMinPlays] = useState(50000);
  const [sort, setSort] = useState({ col: "vplay", dir: -1 });
  const [picked, setPicked] = useState(null); // names shown on the chart (null = top 6)

  const videoAds = useMemo(() => ads.filter(a => (a.metrics?.vplay || 0) > 0), [ads]);
  const account = useMemo(() => roll("Whole account", videoAds), [videoAds]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const a of videoAds) {
      let k = a[dim] ?? "Not tagged";
      if (dim === "sub_angle" && a.sub_angle) k = `${a.sub_angle} · ${a.angle ?? "?"}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(a);
    }
    return [...m.entries()].map(([k, rs]) => roll(k, rs)).filter(g => g.vplay >= minPlays);
  }, [videoAds, dim, minPlays]);
  const sorted = useMemo(() => groups.slice().sort((a, b) => {
    const x = a[sort.col], y = b[sort.col];
    if (sort.col === "name") return sort.dir * String(x).localeCompare(String(y));
    return sort.dir * ((x ?? -1) - (y ?? -1));
  }), [groups, sort]);

  const byPlays = groups.slice().sort((a, b) => b.vplay - a.vplay);
  const shown = (picked && picked.filter(n => groups.some(g => g.name === n))) || byPlays.slice(0, 6).map(g => g.name);
  const series = [account, ...shown.map(n => groups.find(g => g.name === n)).filter(Boolean)];
  const chart = STEPS.map(([lab, k]) => {
    const row = { step: lab };
    for (const g of series) row[g.name] = k ? g[k === "v25" ? "p25" : k === "v50" ? "p50" : k === "v75" ? "p75" : "p100"] : 100;
    return row;
  });
  const toggle = name => setPicked(p => {
    const cur = p || shown;
    return cur.includes(name) ? cur.filter(n => n !== name) : cur.length >= 7 ? cur : [...cur, name];
  });
  const head = (label, col, left) => (
    <th style={{ ...th, textAlign: left ? "left" : "right", color: sort.col === col ? "#171512" : "#6B7280" }}
      onClick={() => setSort(s => ({ col, dir: s.col === col ? -s.dir : -1 }))}>
      {label}{sort.col === col ? (sort.dir < 0 ? " ↓" : " ↑") : ""}
    </th>
  );
  const delta = (v, base, inverse) => {
    if (v == null || base == null || !base) return null;
    const ch = ((v - base) / base) * 100;
    if (Math.abs(ch) < 5) return null;
    const good = inverse ? ch < 0 : ch > 0;
    return <span style={{ fontSize: 9, fontWeight: 700, marginLeft: 4, color: good ? "#15803d" : "#b91c1c" }}>{ch > 0 ? "▲" : "▼"}</span>;
  };
  const colorOf = name => name === account.name ? "#9CA3AF" : COLORS[(shown.indexOf(name) + 1) % COLORS.length];

  return (
    <div>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 16, padding: "10px 14px", background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 8 }}>
        <span style={{ fontSize: 13, lineHeight: 1.2 }}>ⓘ</span>
        <div style={{ fontSize: 11, color: "#1e3a5f", lineHeight: 1.55 }}>
          <strong>Where people drop off in the video, blended.</strong> Each line shows the share of video plays
          still watching at 25%, 50%, 75% and 100% of the video (Meta's "video plays at X%", via Triple Whale). Groups add up every
          video creative in them, so big spenders count most. <strong>Play rate</strong> = plays ÷ impressions (Meta counts a play when the
          video starts, not after 3 seconds). <strong>Clicks / 1K plays</strong> = outbound clicks per 1,000 plays. ▲▼ mark groups at least
          5% better or worse than the whole account. Static ads are left out.
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 4, padding: 4, background: "#fff", border: "1px solid var(--d-line)", borderRadius: 10 }}>
          {DIMS.map(d => (
            <button key={d.key} onClick={() => { setDim(d.key); setPicked(null); }} style={{
              padding: "7px 14px", border: "none", borderRadius: 7, cursor: "pointer", fontSize: 12, fontWeight: 600,
              background: dim === d.key ? "var(--d-green)" : "transparent", color: dim === d.key ? "var(--d-cream)" : "var(--d-muted)",
            }}>By {d.label}</button>
          ))}
        </div>
        <label style={{ fontSize: 12, color: "#6B7280" }}>Hide groups under
          <select value={minPlays} onChange={e => setMinPlays(+e.target.value)} style={{ marginLeft: 6, padding: "5px 8px", borderRadius: 6, border: "1px solid #D1D5DB", fontSize: 12, fontWeight: 600 }}>
            {[0, 10000, 50000, 250000, 1000000].map(v => <option key={v} value={v}>{v ? `${num(v)} plays` : "no minimum"}</option>)}
          </select>
        </label>
        <span style={{ fontSize: 11, color: "#9CA3AF" }}>{videoAds.length.toLocaleString()} video creatives · {num(account.vplay)} plays in this period</span>
      </div>

      <div style={{ background: "#fff", borderRadius: 12, padding: 20, border: "1px solid var(--d-line)", marginBottom: 16 }}>
        <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 4px", color: "#1F2937" }}>Watch drop-off by {DIMS.find(d => d.key === dim).label.toLowerCase()}</h3>
        <p style={{ fontSize: 11, color: "#9CA3AF", margin: "0 0 12px" }}>% of video plays that reached each point of the video (everyone who pressed play = 100%) · dashed grey = whole account · tick rows in the table to change the lines (up to 7)</p>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chart} margin={{ top: 6, right: 24, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#F0E6DD" vertical={false} />
            <XAxis dataKey="step" tick={{ fontSize: 11, fill: "#6E685E" }} />
            <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} tickFormatter={v => `${v}%`} domain={[0, "auto"]} />
            <Tooltip formatter={v => `${v.toFixed(1)}%`} itemSorter={it => -(it.value || 0)} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {series.map(g => (
              <Line key={g.name} dataKey={g.name} stroke={colorOf(g.name)} strokeWidth={g.name === account.name ? 2 : 2}
                strokeDasharray={g.name === account.name ? "5 4" : undefined} dot={{ r: 3 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={{ background: "#fff", borderRadius: 12, padding: 16, border: "1px solid var(--d-line)", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #E5E7EB" }}>
              <th style={{ ...th, width: 28, cursor: "default" }} />
              {head(DIMS.find(d => d.key === dim).label, "name", true)}
              {head("Creatives", "n")}{head("Spend", "spend")}{head("Plays", "vplay")}{head("Play rate", "playRate")}
              {head("Watched 25%", "p25")}{head("50%", "p50")}{head("75%", "p75")}{head("100%", "p100")}
              {head("Avg length", "avgLen")}{head("CTR (out)", "ctr")}{head("Clicks / 1K plays", "clicksPerK")}{head("ROAS", "roas")}
            </tr>
          </thead>
          <tbody>
            {[account, ...sorted].map(g => {
              const isAcct = g.name === account.name;
              const on = shown.includes(g.name);
              return (
                <tr key={g.name} style={{ borderBottom: "1px solid #F3F4F6", background: isAcct ? "#F9FAFB" : undefined, fontWeight: isAcct ? 700 : undefined }}>
                  <td style={{ ...td, textAlign: "center" }}>
                    {!isAcct && <input type="checkbox" checked={on} onChange={() => toggle(g.name)} style={{ accentColor: on ? colorOf(g.name) : undefined, cursor: "pointer" }} />}
                  </td>
                  <td style={{ ...td, textAlign: "left", fontWeight: 600, cursor: isAcct ? "default" : "pointer", color: g.name === "Not tagged" ? "#9CA3AF" : "#1F2937" }}
                    onClick={() => !isAcct && onOpen(g.name, `${g.n} video creatives · ${num(g.vplay)} plays`, g.ads)}>
                    {on && !isAcct && <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: colorOf(g.name), marginRight: 6 }} />}
                    {g.name}
                  </td>
                  <td style={{ ...td, color: "#6B7280" }}>{g.n.toLocaleString()}</td>
                  <td style={td}>{money(g.spend)}</td>
                  <td style={td}>{num(g.vplay)}</td>
                  <td style={td}>{pct(g.playRate)}{!isAcct && delta(g.playRate, account.playRate)}</td>
                  <td style={td}>{pct(g.p25)}{!isAcct && delta(g.p25, account.p25)}</td>
                  <td style={td}>{pct(g.p50)}{!isAcct && delta(g.p50, account.p50)}</td>
                  <td style={td}>{pct(g.p75)}{!isAcct && delta(g.p75, account.p75)}</td>
                  <td style={td}>{pct(g.p100)}{!isAcct && delta(g.p100, account.p100)}</td>
                  <td style={{ ...td, color: "#6B7280" }}>{g.avgLen ? `${Math.floor(g.avgLen / 60)}:${String(Math.round(g.avgLen % 60)).padStart(2, "0")}` : "—"}</td>
                  <td style={td}>{g.ctr == null ? "—" : `${g.ctr.toFixed(2)}%`}{!isAcct && delta(g.ctr, account.ctr)}</td>
                  <td style={td}>{g.clicksPerK == null ? "—" : g.clicksPerK.toFixed(1)}{!isAcct && delta(g.clicksPerK, account.clicksPerK)}</td>
                  <td style={td}>{g.roas == null ? "—" : `${g.roas.toFixed(2)}x`}{!isAcct && delta(g.roas, account.roas)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
