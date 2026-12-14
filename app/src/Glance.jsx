import { useMemo, useState } from "react";
import AdPreview, { PlayBadge, playable } from "./AdPreview.jsx";
import { adsManagerUrl } from "./links.js";

// Overview "At a glance": where the money went by Angle, and the creatives
// carrying the period. Reads the same filtered `ads` as the rest of the page.
const money = n => n == null ? "—" : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`;
const label = v => (v == null || v === "(untagged)" ? "Not tagged" : v);

const card = { background: "#fff", borderRadius: 12, padding: 20, border: "1px solid var(--d-line)" };
const h = { fontSize: 14, fontWeight: 650, margin: 0, color: "#171512", fontFamily: "var(--font-heading)" };
const sub = { fontSize: 11, color: "#9CA3AF", fontWeight: 400 };

export default function Glance({ ads, baseline, onOpen }) {
  const [preview, setPreview] = useState(null);
  const total = useMemo(() => ads.reduce((s, a) => s + (a.metrics?.spend || 0), 0), [ads]);

  const angles = useMemo(() => {
    const m = new Map();
    for (const a of ads) {
      const k = a.angle ?? "(untagged)";
      const r = m.get(k) || { name: k, spend: 0, rev: 0, nc: 0, n: 0, ads: [] };
      r.spend += a.metrics?.spend || 0; r.rev += a.metrics?.rev || 0; r.nc += a.metrics?.nc_rev || 0; r.n += 1; r.ads.push(a);
      m.set(k, r);
    }
    return [...m.values()].sort((x, y) => y.spend - x.spend);
  }, [ads]);
  const topAngles = angles.slice(0, 8);
  const rest = angles.slice(8);
  const max = topAngles[0]?.spend || 1;

  const top = useMemo(() => ads.slice().sort((x, y) => (y.metrics?.spend || 0) - (x.metrics?.spend || 0)).slice(0, 6), [ads]);
  const roasColor = r => r == null ? "#9CA3AF" : r >= baseline * 1.1 ? "#15803d" : r >= baseline * 0.9 ? "#6E685E" : "#b91c1c";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 5fr) minmax(0, 6fr)", gap: 16, marginBottom: 20 }}>
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
          <h3 style={h}>Spend by angle</h3>
          <span style={sub}>Meta ROAS · click a bar for its creatives</span>
        </div>
        {topAngles.map(r => {
          const roas = r.spend ? r.rev / r.spend : null;
          return (
            <button key={r.name} onClick={() => onOpen(`Angle: ${label(r.name)}`, `${r.n} creatives · Spend ${money(r.spend)}`, r.ads)}
              style={{ display: "grid", gridTemplateColumns: "128px 1fr 64px 52px", alignItems: "center", gap: 10, width: "100%", padding: "5px 0", border: "none", background: "none", cursor: "pointer", textAlign: "left" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: r.name === "(untagged)" ? "#9CA3AF" : "#24211C", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label(r.name)}</span>
              <span style={{ height: 14, background: "#F1EEE8", borderRadius: 4, overflow: "hidden" }}>
                <span style={{ display: "block", height: "100%", width: `${Math.max(2, (r.spend / max) * 100)}%`, background: r.name === "(untagged)" ? "#D6D1C7" : "var(--d-accent)", borderRadius: 4 }} />
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#171512", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(r.spend)}<span style={{ fontSize: 10, color: "#9CA3AF", fontWeight: 500, marginLeft: 4 }}>{total ? Math.round((r.spend / total) * 100) : 0}%</span></span>
              <span style={{ fontSize: 12, fontWeight: 700, color: roasColor(roas), textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{roas == null ? "—" : `${roas.toFixed(2)}x`}</span>
            </button>
          );
        })}
        {rest.length > 0 && (
          <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 6 }}>
            + {rest.length} more angles · {money(rest.reduce((s, r) => s + r.spend, 0))} (see the Angles tab)
          </div>
        )}
      </div>

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
          <h3 style={h}>Top creatives this period</h3>
          <span style={sub}>by spend · click a thumbnail to watch</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {top.map(a => {
            const m = a.metrics || {};
            const roas = m.spend ? m.rev / m.spend : null;
            return (
              <div key={a.creative_key || a.ad_name} style={{ display: "flex", gap: 10, padding: 8, border: "1px solid #F0ECE5", borderRadius: 10, minWidth: 0 }}>
                <button onClick={() => setPreview({ name: a.ad_name, image: a.thumbnail_url, video: a.video_url, managerUrl: a.preview_link || adsManagerUrl(a.ad_account, a.meta_ad_ids || []) })}
                  title={playable(a.video_url) ? "Play the video" : "View the ad"}
                  style={{ position: "relative", flex: "0 0 auto", padding: 0, border: "none", background: "#F1EEE8", borderRadius: 8, cursor: "pointer", width: 54, height: 68, overflow: "hidden" }}>
                  {a.thumbnail_url && <img src={a.thumbnail_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.style.visibility = "hidden"; }}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                  {playable(a.video_url) && <PlayBadge />}
                </button>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 650, color: "#171512", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={a.ad_name}>
                    {a.creative_no ? `#${String(a.creative_no).replace(/^#+/, "")} · ` : ""}{label(a.sub_angle || a.angle)}
                  </div>
                  <div style={{ fontSize: 10, color: "#6E685E", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>
                    {[label(a.angle), a.format].filter(Boolean).join(" · ")}
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 6, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ fontWeight: 700, color: "#171512" }}>{money(m.spend)}</span>
                    <span style={{ fontWeight: 700, color: roasColor(roas) }}>{roas == null ? "—" : `${roas.toFixed(2)}x`}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <AdPreview ad={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
