(function () {
  "use strict";

  const PATCHES = window.PATCHES || [];
  const GROUPS = window.PARAM_GROUPS || [];

  // ---- baseline: most common value per key (for "non-default" highlighting) ----
  const baseline = {};
  {
    const counts = {};
    for (const p of PATCHES) {
      for (const k in p.params) {
        (counts[k] || (counts[k] = {}))[p.params[k]] =
          (counts[k][p.params[k]] || 0) + 1;
      }
    }
    for (const k in counts) {
      let best = null, n = -1;
      for (const v in counts[k]) if (counts[k][v] > n) { n = counts[k][v]; best = +v; }
      baseline[k] = best;
    }
  }

  const banks = [...new Set(PATCHES.map(p => p.bank))].sort((a, b) => a - b);

  const el = {
    bank: document.getElementById("bank"),
    pattern: document.getElementById("pattern"),
    prev: document.getElementById("prev"),
    next: document.getElementById("next"),
    cards: document.getElementById("cards"),
    meta: document.getElementById("patchmeta"),
    adv: document.getElementById("showAdvanced"),
    onlySet: document.getElementById("onlySet"),
    tip: document.getElementById("tip"),
  };

  let current = 0; // index into PATCHES

  // ---------- value formatting ----------
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  function signedByte(b) { return b < 128 ? b : b - 256; }

  // returns { label, labelClass, raw, bar:{pct, center} | null, viz: fn | null }
  function interpret(def, v) {
    const t = def.type;
    if (t === "cont") {
      const max = def.max || 255;
      const pct = clamp(Math.round((v / max) * 100), 0, 100);
      return { label: pct + "%", raw: v + " / " + max, bar: { pct } };
    }
    if (t === "bipolar") {
      const c = def.center != null ? def.center : 128;
      const max = def.max || 255;
      const d = v - c;
      const pct = clamp((v / max) * 100, 0, 100);
      return { label: (d > 0 ? "+" : "") + d, raw: v + " / " + max, bar: { pct, center: true } };
    }
    if (t === "signed") {
      const u = def.unit ? " " + def.unit : "";
      const span = def.span || 12;
      const pct = clamp(((v + span) / (span * 2)) * 100, 0, 100);
      return { label: (v > 0 ? "+" : "") + v + u, raw: String(v), bar: { pct, center: true } };
    }
    if (t === "enum") {
      const lab = def.labels && def.labels[v];
      return { label: lab != null ? lab : "? (" + v + ")",
               labelClass: lab == null ? "off" : "", raw: "idx " + v };
    }
    if (t === "list") {
      const lab = def.labels && def.labels[v];
      return { label: (lab != null ? lab : "?") + (def.suffix && lab && lab !== "FLAT" ? def.suffix : ""),
               raw: "idx " + v };
    }
    if (t === "switch") {
      return { label: v ? "On" : "Off", labelClass: v ? "on" : "off", raw: "idx " + v };
    }
    if (t === "tempo") {
      return { label: (v / 100).toFixed(1) + " BPM", raw: String(v) };
    }
    if (t === "motioncc") {
      return v === -1
        ? { label: "Unassigned", labelClass: "off", raw: "-1" }
        : { label: "CC/idx " + v, raw: String(v) };
    }
    if (t === "raw") {
      return { label: v + (def.suffix || ""), raw: String(v) };
    }
    if (t === "draw") {
      const steps = [];
      for (const k of def.keys) {
        const raw = def.__patch.params[k];
        if (raw == null) continue;
        steps.push(signedByte((raw >> 8) & 0xff));
        steps.push(signedByte(raw & 0xff));
      }
      return { label: "16-step wave", raw: def.keys.length + "×16-bit", drawSteps: steps };
    }
    if (t === "chopmask") {
      const raw = def.__patch.params[def.key];
      const bits = [];
      for (let i = 0; i < 16; i++) bits.push((raw >> i) & 1);
      const onCount = bits.filter(Boolean).length;
      return { label: onCount === 16 ? "no chop" : onCount + "/16 steps",
               labelClass: onCount === 16 ? "off" : "", raw: raw + "", chopBits: bits };
    }
    return { label: String(v), raw: String(v) };
  }

  // ---------- DOM builders ----------
  function drawSvg(steps) {
    const n = steps.length, W = 300, H = 70, mid = H / 2;
    const dx = W / n;
    let d = "";
    steps.forEach((s, i) => {
      const y = mid - (clamp(s, -100, 100) / 100) * (mid - 6);
      const x0 = i * dx, x1 = (i + 1) * dx;
      d += (i === 0 ? "M" : "L") + x0.toFixed(1) + "," + y.toFixed(1) +
           " L" + x1.toFixed(1) + "," + y.toFixed(1) + " ";
    });
    return '<div class="viz"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<line x1="0" y1="' + mid + '" x2="' + W + '" y2="' + mid + '" stroke="#ffffff22" stroke-width="1"/>' +
      '<path d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/></svg></div>';
  }

  function envelopeViz(patch) {
    const p = patch.params;
    if (!("ENV_ATTACK" in p)) return "";
    const a = p.ENV_ATTACK, d = p.ENV_DECAY, s = p.ENV_SUSTAIN, r = p.ENV_RELEASE;
    const W = 300, H = 90, pad = 8, top = pad, bot = H - pad;
    const sy = bot - (clamp(s, 0, 255) / 255) * (bot - top); // sustain level y
    const eps = 6;                                           // keep zero-time segments visible
    const tA = a + eps, tD = d + eps, tR = r + eps, sum = tA + tD + tR;
    const hold = (W - 2 * pad) * 0.18;                       // fixed sustain-hold width
    const timeW = (W - 2 * pad) - hold;
    const wA = timeW * tA / sum, wD = timeW * tD / sum, wR = timeW * tR / sum;
    const x0 = pad, xA = x0 + wA, xD = xA + wD, xH = xD + hold, xR = xH + wR;
    const pts = "M" + x0 + "," + bot + " L" + xA.toFixed(1) + "," + top +
      " L" + xD.toFixed(1) + "," + sy.toFixed(1) +
      " L" + xH.toFixed(1) + "," + sy.toFixed(1) +
      " L" + xR.toFixed(1) + "," + bot;
    return '<div class="envviz"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<line x1="0" y1="' + bot + '" x2="' + W + '" y2="' + bot + '" stroke="#ffffff18"/>' +
      '<line x1="' + xD.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + xH.toFixed(1) +
      '" y2="' + sy.toFixed(1) + '" stroke="#ffffff22" stroke-dasharray="2 3"/>' +
      '<path d="' + pts + ' L' + x0 + ',' + bot + ' Z" fill="var(--accent-dim)"/>' +
      '<path d="' + pts + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>' +
      '</svg><div class="envlabels"><span>A</span><span>D</span><span>S</span><span>R</span></div></div>';
  }

  function drawValues(steps) {
    return '<div class="drawvals">' + steps.map((s, i) => {
      const v = clamp(s, -100, 100);
      const cls = v > 0 ? "pos" : v < 0 ? "neg" : "zero";
      return '<span class="' + cls + '" data-tip="Step ' + (i + 1) + '">' + v + "</span>";
    }).join("") + "</div>";
  }

  function chopStrip(bits) {
    return '<div class="chopstrip">' +
      bits.map(b => '<span class="' + (b ? "on" : "") + '"></span>').join("") + "</div>";
  }

  function paramRow(def, patch) {
    if (!(def.key in patch.params) && def.type !== "draw") return "";
    def.__patch = patch;
    const v = patch.params[def.key];
    const r = interpret(def, v);

    const isDefault = baseline[def.key] != null && v === baseline[def.key];
    const q = def.uncertain
      ? '<span class="qbadge" data-tip="Best-effort decoding — not confirmed in official docs. Match the raw value on the hardware.">?</span>'
      : "";

    let bar = "";
    if (r.bar) {
      let istyle;
      if (r.bar.center) {
        // fill from the centre outward toward the value
        const lo = Math.min(50, r.bar.pct);
        const w = Math.abs(r.bar.pct - 50);
        istyle = "left:" + lo + "%;width:" + w + "%";
      } else {
        istyle = "left:0;width:" + r.bar.pct + "%";
      }
      bar = '<div class="bar' + (r.bar.center ? " center" : "") +
        '"><i style="' + istyle + '"></i></div>';
    }
    let extra = "";
    if (r.drawSteps) extra = drawSvg(r.drawSteps) + drawValues(r.drawSteps);
    if (r.chopBits) extra = chopStrip(r.chopBits);

    return '<div class="param ' + (isDefault ? "default" : "changed") +
      '" data-def="' + (isDefault ? 1 : 0) + '">' +
      '<span class="pname" data-tip="' + escAttr(def.help || "") + '">' + esc(def.name) + q + '</span>' +
      '<span class="pval"><span class="label ' + (r.labelClass || "") + '">' + esc(r.label) +
      '</span><span class="raw">' + esc(r.raw) + '</span></span>' +
      bar + extra + '</div>';
  }

  function render() {
    const patch = PATCHES[current];
    const showAdv = el.adv.checked;
    const onlySet = el.onlySet.checked;

    el.meta.innerHTML = "Bank <strong>" + patch.bank + "</strong> · Pattern <strong>" +
      String(patch.pattern).padStart(2, "0") + "</strong> · <code>" + esc(patch.file) + "</code>";

    let html = "";
    for (const g of GROUPS) {
      if (g.advanced && !showAdv) continue;
      let rows = "";
      let shown = 0;
      for (const def of g.params) {
        if (!(def.key in patch.params) && def.type !== "draw") continue;
        const v = patch.params[def.key];
        const isDefault = baseline[def.key] != null && v === baseline[def.key];
        if (onlySet && isDefault) continue;
        rows += paramRow(def, patch);
        shown++;
      }
      if (!shown) continue;
      const pre = g.id === "env" ? envelopeViz(patch) : "";
      html += '<section class="card"><h2>' + esc(g.name) + "</h2>" +
        (g.blurb ? '<p class="blurb">' + esc(g.blurb) + "</p>" : "") +
        pre + '<div class="grid">' + rows + "</div></section>";
    }
    if (!html) html = '<p style="color:var(--muted);padding:20px">No parameters to show with the current filters.</p>';
    el.cards.innerHTML = html;
  }

  // ---------- selectors ----------
  function fillPatternSelect() {
    const bank = +el.bank.value;
    const list = PATCHES.filter(p => p.bank === bank);
    el.pattern.innerHTML = list.map(p =>
      '<option value="' + PATCHES.indexOf(p) + '">' +
      String(p.pattern).padStart(2, "0") + "</option>").join("");
  }

  function syncSelectorsToCurrent() {
    const p = PATCHES[current];
    el.bank.value = p.bank;
    fillPatternSelect();
    el.pattern.value = current;
  }

  function init() {
    el.bank.innerHTML = banks.map(b => '<option value="' + b + '">' + b + "</option>").join("");
    el.bank.value = banks[0];
    fillPatternSelect();
    el.pattern.value = 0;

    el.bank.addEventListener("change", () => {
      fillPatternSelect();
      current = +el.pattern.value;
      render();
    });
    el.pattern.addEventListener("change", () => { current = +el.pattern.value; render(); });
    el.prev.addEventListener("click", () => step(-1));
    el.next.addEventListener("click", () => step(1));
    el.adv.addEventListener("change", render);
    el.onlySet.addEventListener("change", render);
    document.addEventListener("keydown", e => {
      if (e.target.tagName === "SELECT") return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });

    setupTips();
    render();
  }

  function step(dir) {
    current = (current + dir + PATCHES.length) % PATCHES.length;
    syncSelectorsToCurrent();
    render();
  }

  // ---------- tooltip ----------
  function setupTips() {
    const tip = el.tip;
    document.addEventListener("mouseover", e => {
      const t = e.target.closest("[data-tip]");
      if (!t) return;
      const txt = t.getAttribute("data-tip");
      if (!txt) return;
      tip.textContent = txt;
      tip.hidden = false;
      moveTip(e);
    });
    document.addEventListener("mousemove", e => { if (!tip.hidden) moveTip(e); });
    document.addEventListener("mouseout", e => {
      if (e.target.closest("[data-tip]")) tip.hidden = true;
    });
    function moveTip(e) {
      const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
      let x = e.clientX + pad, y = e.clientY + pad;
      if (x + w > innerWidth) x = e.clientX - w - pad;
      if (y + h > innerHeight) y = e.clientY - h - pad;
      tip.style.left = x + "px"; tip.style.top = y + "px";
    }
  }

  // ---------- escaping ----------
  function esc(s) { return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }
  function escAttr(s) { return esc(s).replace(/"/g, "&quot;"); }

  if (!PATCHES.length) {
    el.cards.innerHTML = '<p style="padding:20px;color:var(--muted)">No patches loaded. Run <code>python3 build/generate.py</code>.</p>';
  } else {
    init();
  }
})();
