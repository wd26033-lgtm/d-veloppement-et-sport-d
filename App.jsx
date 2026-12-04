import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./styles.css";

/* Contexte partagé : niveau et usage de la personne, taille de vélo trouvée. */
const Ctx = createContext(null);
const useCtx = () => useContext(Ctx);
const fmt = n => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const LEVELS = ["Débutant", "Passionné", "Compétiteur"];
const LVKW = {
  "Débutant": ["facile", "simple", "premier", "confort", "stable"],
  "Passionné": ["longue", "sortie", "polyvalent", "durable", "qualité"],
  "Compétiteur": ["léger", "rigid", "perf", "vitesse", "rapide", "course", "précis", "rendement"]
};

/* Moteurs locaux : utilisés si l’API d’IA du serveur n’est pas configurée. */
const localSheet = (p, level, usage) => {
  const h = p.hot || [], f = x => x.t + " : " + x.d;
  return {
    resume: (p.levels && p.levels[level]) || p.tagline,
    points: (level === "Débutant" ? h.slice(0, 3) : h).map(f).slice(0, level === "Compétiteur" ? 7 : 4),
    pour_vous: usage ? "Pour votre usage (« " + usage + " »), regardez surtout : " + (h[0] || { t: "les détails" }).t + "." : "",
    vigilance: p.caveat || ""
  };
};
const localScore = (rv, level, usage) => {
  const ws = usage.toLowerCase().match(/[a-zéèêàùç]{4,}/g) || [], kw = LVKW[level] || [], m = {};
  rv.forEach(a => {
    const t = a.text.toLowerCase();
    const hit = [...new Set([...ws, ...kw].filter(w => t.includes(w.slice(0, Math.max(4, w.length - 2)))))];
    m[a.id] = { pertinence: Math.min(10, hit.length * 3 + a.stars / 2), themes: hit.slice(0, 2), raison: hit.length ? "Mots en commun avec votre profil" : "Avis général" };
  });
  return m;
};
const post = async (url, body) => {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
};

const Sec = ({ title, keep, className = "", children }) => (
  <section className={((keep ? "keep " : "") + className).trim() || undefined}>{title && <h2>{title}</h2>}{children}</section>
);

const Brief = ({ p }) => (
  <Sec title="En bref" keep className="brief">
    <ul>{p.brief.map(t => <li key={t}>{t}</li>)}</ul>
    <p className="price">{p.price}</p>
  </Sec>
);

const Photo = ({ p }) => <section className="wide"><img src={p.img} alt={p.name} /></section>;

function Levels({ p }) {
  const { level, setLevel } = useCtx();
  return (
    <Sec title="Quel est votre niveau ?">
      <div className="seg" role="group" aria-label="Niveau">{LEVELS.map(k => <button key={k} aria-pressed={k === level} onClick={() => setLevel(k)}>{k}</button>)}</div>
      <p>{p.levels[level]}</p>
    </Sec>
  );
}

function Hotspots({ p }) {
  const [cur, setCur] = useState(-1);
  const [tour, setTour] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const box = useRef(null);
  const card = useRef(null);
  useEffect(() => {
    if (!tour) return;
    const t = setInterval(() => setCur(c => (c + 1) % p.hot.length), 3200);
    return () => clearInterval(t);
  }, [tour, p.hot.length]);
  useLayoutEffect(() => {
    if (cur < 0 || !card.current) return;
    const W = box.current.offsetWidth, H = box.current.offsetHeight;
    const cw = card.current.offsetWidth, ch = card.current.offsetHeight;
    const h = p.hot[cur], px = h.x * W / 100, py = h.y * H / 100;
    const l = px > W / 2 ? px - cw - 24 : px + 24;
    setPos({ left: Math.max(8, Math.min(W - cw - 8, l)), top: Math.max(8, Math.min(H - ch - 8, py - ch / 2)) });
  }, [cur, p]);
  const pick = i => { setTour(false); setCur(i === cur ? -1 : i); };
  const h = p.hot[cur];
  return (
    <section className={"hs" + (cur >= 0 ? " dim" : "")} ref={box}>
      <img src={p.img} alt={p.name} onClick={() => { setTour(false); setCur(-1); }} />
      {p.hot.map((x, i) => (
        <button key={x.t} className="pin" aria-label={x.t} aria-expanded={i === cur}
          style={{ left: x.x + "%", top: x.y + "%", "--i": i }} onClick={() => pick(i)}>{i + 1}</button>
      ))}
      {h && <div className="card" role="status" ref={card} style={pos}><b>{h.t}</b>{h.d}</div>}
      <button className="tour" onClick={() => { if (!tour) setCur(0); setTour(t => !t); }}>{tour ? "❚❚ Pause" : "▶ Visite guidée"}</button>
    </section>
  );
}

const Specs = ({ p }) => (
  <Sec title="Fiche technique">
    <dl>{Object.entries(p.specs).map(([k, v]) => <><dt key={k}>{k}</dt><dd>{v}</dd></>)}</dl>
  </Sec>
);

function Size({ p }) {
  const { setSize } = useCtx();
  const [h, setH] = useState(175);
  const f = p.sizes.find(s => h >= s[1] && h <= s[2]);
  const label = f ? f[0] : "M";
  useEffect(() => { setSize(label); }, [label, setSize]);
  return (
    <Sec title="Trouver ma taille" keep>
      <label>Votre taille : <b>{h}</b> cm<input type="range" min="155" max="200" value={h} onChange={e => setH(+e.target.value)} /></label>
      <p className="big">Taille {f ? f[0] : "?"}</p>
    </Sec>
  );
}

function Geo({ p }) {
  const { size } = useCtx();
  return (
    <Sec title="Géométrie par taille">
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr>{["Taille", "Stack", "Reach", "Entrejambe mini"].map(x => <th key={x} scope="col">{x}</th>)}</tr></thead>
          <tbody>{p.geo.map(r => (
            <tr key={r[0]} className={r[0] === size ? "me" : undefined}><th scope="row">{r[0]}</th>{r.slice(1).map((x, i) => <td key={i}>{x}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <p className="sub">Votre taille est surlignée.</p>
    </Sec>
  );
}

function Workshop({ p }) {
  const { size } = useCtx();
  const [sl, setSl] = useState(0);
  const [ok, setOk] = useState("");
  return (
    <Sec title="Atelier et disponibilité">
      <p>Taille {size} : {p.stock[size]}</p>
      <div className="seg" role="group" aria-label="Créneaux atelier">{p.slots.map((x, i) => <button key={x} aria-pressed={i === sl} onClick={() => setSl(i)}>{x}</button>)}</div>
      <button className="act" onClick={() => setOk("Créneau « " + p.slots[sl] + " » réservé pour le montage et les réglages (simulation).")}>Réserver le montage</button>
      <p role="status">{ok}</p>
    </Sec>
  );
}

function Packs({ p }) {
  const [i, setI] = useState(0);
  const k = p.packs[i], u0 = p.packs[0].price / p.packs[0].n;
  return (
    <Sec title="Choisissez votre lot" keep>
      <div className="seg" role="group" aria-label="Lots">{p.packs.map((x, j) => <button key={x.n} aria-pressed={i === j} onClick={() => setI(j)}>Lot de {x.n}</button>)}</div>
      <p className="big">{fmt(k.price)}</p>
      <p className="sub">{k.n} paires, soit {fmt(k.price / k.n)} la paire{i ? " (" + Math.round((1 - (k.price / k.n) / u0) * 100) + " % d’économie)" : ""}</p>
    </Sec>
  );
}

const Resist = ({ p }) => (
  <Sec title="Résistance">
    {p.resist.map(([l, t, v]) => (
      <div key={l}>
        <div className="row"><span>{l}</span><b>{t}</b></div>
        <div className="bar" role="img" aria-label={l + " : " + t}><i style={{ width: v + "%" }} /></div>
      </div>
    ))}
  </Sec>
);

function Context({ p }) {
  const ks = Object.keys(p.ctx);
  const [k, setK] = useState(ks[0]);
  return (
    <Sec title={p.ctxTitle}>
      <div className="seg" role="group" aria-label="Contexte">{ks.map(x => <button key={x} aria-pressed={x === k} onClick={() => setK(x)}>{x}</button>)}</div>
      <ul className="acc">{p.ctx[k].map(([n, r]) => <li key={n}><b>{n}</b> — {r}</li>)}</ul>
    </Sec>
  );
}

function Repair({ p }) {
  const r = p.repair;
  const [y, setY] = useState(2);
  return (
    <Sec title="Seconde vie et réparabilité">
      <p><span className="big">{r.score}</span><br />{r.label}</p>
      <ul>{r.parts.map(x => <li key={x}>{x}</li>)}</ul>
      {r.reprise && (
        <div>
          <label>Revente dans <b>{y}</b> ans<input type="range" min="0" max="6" value={y} onChange={e => setY(+e.target.value)} /></label>
          <p>Reprise estimée : <span className="big">{fmt(Math.round(r.reprise.price * Math.max(r.reprise.floor, 1 - r.reprise.perYear * y)))}</span></p>
        </div>
      )}
      <p className="sub">Valeurs d’exemple, en attendant les données officielles.</p>
    </Sec>
  );
}

function Sheet({ p }) {
  const { level, setLevel, usage, setUsage } = useCtx();
  const [r, setR] = useState(null);
  const [eng, setEng] = useState("moteur local");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    let out = await post("/api/ai/adapt", { productId: p.id, level, usage });
    if (out && out.resume) setEng("IA"); else { out = localSheet(p, level, usage); setEng("moteur local"); }
    setR(out); setBusy(false);
  };
  return (
    <Sec title={<>Fiche sur mesure <span className="badge">{eng}</span></>}>
      <div className="seg" role="group" aria-label="Votre niveau">{LEVELS.map(k => <button key={k} aria-pressed={k === level} onClick={() => setLevel(k)}>{k}</button>)}</div>
      <label>Votre usage (facultatif)<input type="text" maxLength={140} placeholder={p.ph} value={usage} onChange={e => setUsage(e.target.value)} /></label>
      <button className="act" onClick={go} disabled={busy}>{busy ? "Adaptation en cours…" : "Adapter la fiche"}</button>
      <div aria-live="polite">
        {r && <>
          <p>{String(r.resume)}</p>
          <ul>{(Array.isArray(r.points) ? r.points : []).slice(0, 7).map((x, i) => <li key={i}>{String(x)}</li>)}</ul>
          {r.pour_vous && <p>{String(r.pour_vous)}</p>}
          {r.vigilance && <p className="sub">À savoir : {String(r.vigilance)}</p>}
        </>}
      </div>
    </Sec>
  );
}

function Reviews({ p }) {
  const { level, usage } = useCtx();
  const [order, setOrder] = useState(p.reviews);
  const [meta, setMeta] = useState({});
  const [syn, setSyn] = useState(null);
  const [badge, setBadge] = useState("ordre d’origine");
  const sort = async () => {
    let m = null, s = null;
    const r = await post("/api/ai/reviews", { productId: p.id, level, usage });
    if (r && Array.isArray(r.avis)) { m = {}; r.avis.forEach(x => { m[x.id] = x; }); s = r.synthese || null; setBadge("trié par IA"); }
    if (!m) { m = localScore(p.reviews, level, usage); setBadge("trié par moteur local"); }
    setMeta(m); setSyn(s);
    setOrder([...p.reviews].sort((a, b) => ((m[b.id] || {}).pertinence || 0) - ((m[a.id] || {}).pertinence || 0)));
  };
  const list = a => [].concat(a || []).join(" ; ");
  return (
    <Sec title={<>Avis clients <span className="badge">{badge}</span></>}>
      <p className="sub">Profil : {level}{usage ? " · " + usage : ""}</p>
      <button className="act" onClick={sort}>Trier selon mon profil</button>
      {syn && <div className="syn"><p>Points forts : {list(syn.forts)}</p><p>Points d’attention : {list(syn.faibles)}</p></div>}
      <div>{order.map(a => {
        const m = meta[a.id];
        return (
          <article className="rev" key={a.id}>
            <b>{a.who} · {"★".repeat(a.stars)}{"☆".repeat(5 - a.stars)}</b>
            <p>{a.text}</p>
            {m && <p className="why">{m.themes && m.themes.length ? m.themes.map(t => "#" + t).join(" ") + " · " : ""}{m.raison || ""}</p>}
          </article>
        );
      })}</div>
    </Sec>
  );
}
function Gear({ p }) {
  const [ch, setCh] = useState(p.chainrings[1]);
  const [cad, setCad] = useState(85);
  const v = cog => (cad * (ch / cog) * 2.15 * 60 / 1000).toFixed(1);
  return (
    <Sec title="Simulateur de vitesse">
      <label>Plateau <select value={ch} onChange={e => setCh(+e.target.value)}>{p.chainrings.map(c => <option key={c}>{c}</option>)}</select> dents</label>
      <label><br />Cadence : <b>{cad}</b> tr/min<input type="range" min="50" max="120" value={cad} onChange={e => setCad(+e.target.value)} /></label>
      <div className="row">
        <div><span className="big">{v(p.cassette[1])}</span> km/h<br />plus petit braquet</div>
        <div><span className="big">{v(p.cassette[0])}</span> km/h<br />plus grand braquet</div>
      </div>
    </Sec>
  );
}
function Colors({ p }) {
  const [i, setI] = useState(0);
  return (
    <Sec title="Choisissez votre couleur">
      <div className="sw">{p.colors.map((c, j) => <button key={c[0]} aria-label={c[0]} aria-pressed={i === j} style={{ background: c[1] }} onClick={() => setI(j)} />)}</div>
      <svg viewBox="0 0 120 150" width="160" role="img" aria-label="Chaussette">
        <path fill={p.colors[i][1]} d="M40 10h40v70l30 30c8 10 4 30-12 30H50c-14 0-22-14-14-26l4-6z" />
      </svg>
      <p>{p.colors[i][0]}</p>
    </Sec>
  );
}

function Shoe({ p }) {
  const [s, setS] = useState(p.shoes[0][1]);
  return (
    <Sec title="Quelle pointure ?" keep>
      <select aria-label="Pointure" value={s} onChange={e => setS(e.target.value)}>{p.shoes.map(x => <option key={x[1]} value={x[1]}>{x[0]}</option>)}</select>
      <p className="big">Taille {s}</p>
    </Sec>
  );
}

function Story({ p }) {
  const [km, setKm] = useState(0);
  const line = [...p.story].reverse().find(x => km >= x[0])[1];
  return (
    <Sec title={p.storyTitle || "Vos pieds après…"}>
      <label><b>{km}</b> {p.storyUnit || "km de marche"}<input type="range" min="0" max={p.storyMax || 25} value={km} onChange={e => setKm(+e.target.value)} /></label>
      <p style={{ font: "500 1.3rem var(--display)" }}>{line}</p>
    </Sec>
  );
}

const Care = ({ p }) => <Sec title="Entretien"><ul>{p.care.map(c => <li key={c}>{c}</li>)}</ul></Sec>;

/* Barre d’accessibilité : lecture épurée, police lisible, taille du texte, synthèse audio. */
function A11y({ p }) {
  const [calm, setCalm] = useState(false);
  const [lis, setLis] = useState(false);
  const [fs, setFs] = useState(1);
  const [talk, setTalk] = useState(false);
  useEffect(() => { document.body.classList.toggle("calm", calm); }, [calm]);
  useEffect(() => { document.body.classList.toggle("lisible", lis); }, [lis]);
  useEffect(() => { document.documentElement.style.setProperty("--fs", fs); }, [fs]);
  useEffect(() => () => { if (window.speechSynthesis) window.speechSynthesis.cancel(); }, [p.id]);
  const z = d => setFs(v => Math.min(1.5, Math.max(0.9, +(v + d).toFixed(2))));
  const speak = () => {
    const s = window.speechSynthesis;
    if (talk) { s.cancel(); return; }
    const u = new SpeechSynthesisUtterance([p.name, p.tagline, "Prix : " + p.price, ...(p.brief || [])].join(". "));
    u.lang = "fr-FR"; u.onstart = () => setTalk(true); u.onend = u.onerror = () => setTalk(false);
    s.cancel(); s.speak(u);
  };
  const can = typeof window !== "undefined" && "speechSynthesis" in window;
  return (
    <div id="a11y" role="toolbar" aria-label="Accessibilité">
      <button aria-pressed={calm} onClick={() => setCalm(v => !v)}>Lecture épurée</button>
      <button aria-pressed={lis} onClick={() => setLis(v => !v)}>Police lisible</button>
      <button aria-label="Réduire la taille du texte" onClick={() => z(-0.15)}>A−</button>
      <button aria-label="Agrandir la taille du texte" onClick={() => z(0.15)}>A+</button>
      {can && <button onClick={speak}>{talk ? "⏹ Arrêter" : "🔊 Écouter"}</button>}
    </div>
  );
}

const MODULES = {
  brief: Brief, hotspots: Hotspots, photo: Photo, levels: Levels, specs: Specs, size: Size, gear: Gear, geo: Geo,
  workshop: Workshop, packs: Packs, resist: Resist, colors: Colors, shoe: Shoe, story: Story, context: Context,
  repair: Repair, ai: Sheet, reviews: Reviews, care: Care
};

export default function App({ initialItems = [], initialIndex = 0 }) {
  const [items, setItems] = useState(initialItems);
  const [i, setI] = useState(initialIndex);
  const [out, setOut] = useState(false);
  const [level, setLevel] = useState("Passionné");
  const [usage, setUsage] = useState("");
  const [size, setSize] = useState("M");
  useEffect(() => {
    if (!initialItems.length) fetch("/api/products").then(r => r.json()).then(setItems);
  }, []);
  const p = items[i];
  useEffect(() => { if (p) document.body.dataset.p = p.profile; }, [p]);
  const pick = n => { setOut(true); setTimeout(() => { setI(n); setOut(false); }, 300); };
  if (!p) return <main>Chargement…</main>;
  return (
    <Ctx.Provider value={{ level, setLevel, usage, setUsage, size, setSize }}>
      <a className="skip" href="#stage">Aller au contenu</a>
      <header>
        <nav id="nav" aria-label="Choisir un produit">{items.map((x, n) => <button key={x.id} aria-pressed={n === i} onClick={() => pick(n)}>{x.name}</button>)}</nav>
        <A11y p={p} />
      </header>
      <main id="stage" tabIndex={-1} className={out ? "out" : ""}>
        <div className="hero"><h1>{p.name}</h1><p className="tag">{p.tagline}</p><div className="price">{p.price}</div></div>
        <div className="mods" key={p.id}>{p.modules.map(m => { const C = MODULES[m]; return <C key={m} p={p} />; })}</div>
      </main>
      <div className="sr" role="status">Produit affiché : {p.name}</div>
    </Ctx.Provider>
  );
}
