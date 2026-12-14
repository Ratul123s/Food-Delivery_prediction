"use strict";

/* ===== Config ===== */
const API = "http://127.0.0.1:8001/";

const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const fmtHour = h => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const FORMATS = { hour: fmtHour };

/* ===== Background: riders racing across a neon street grid ===== */
(function background() {
  const c = $("#bg"), g = c.getContext("2d"), S = 48;
  const COLORS = ["#ffd23f", "#ff3d8b", "#27e6ff", "#ffffff"];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W, H, cols, rows, riders = [], pulses = [];
  const rnd = n => Math.floor(Math.random() * n);

  function spawn() {
    const horiz = Math.random() < 0.5, sign = Math.random() < 0.5 ? 1 : -1;
    return { gx: rnd(cols), gy: rnd(rows), dx: horiz ? sign : 0, dy: horiz ? 0 : sign,
             t: 0, v: 0.015 + Math.random() * 0.03, col: COLORS[rnd(4)], px: null, py: null };
  }
  function resize() {
    W = c.width = innerWidth; H = c.height = innerHeight;
    cols = Math.ceil(W / S) + 1; rows = Math.ceil(H / S) + 1;
    riders = Array.from({ length: Math.min(70, Math.floor(W * H / 24000)) }, spawn);
  }
  function frame() {
    g.globalCompositeOperation = "destination-out";   // fade old trails
    g.fillStyle = "rgba(0,0,0,.1)";
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";

    for (const r of riders) {
      r.t += r.v;
      if (r.t >= 1) {
        r.gx += r.dx; r.gy += r.dy; r.t = 0;
        if (Math.random() < 0.35) [r.dx, r.dy] = Math.random() < 0.5 ? [r.dy, r.dx] : [-r.dy, -r.dx];
        if (Math.random() < 0.03) pulses.push({ x: r.gx * S, y: r.gy * S, a: 1, col: r.col });
        if (r.gx < 0 || r.gx > cols || r.gy < 0 || r.gy > rows) { Object.assign(r, spawn()); continue; }
      }
      const x = (r.gx + r.dx * r.t) * S, y = (r.gy + r.dy * r.t) * S;
      if (r.px !== null) {
        g.strokeStyle = r.col; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(r.px, r.py); g.lineTo(x, y); g.stroke();
      }
      r.px = x; r.py = y;
      g.fillStyle = r.col; g.beginPath(); g.arc(x, y, 3.5, 0, 6.283); g.fill();
    }
    // "delivered" pulses
    pulses = pulses.filter(p => p.a > 0);
    for (const p of pulses) {
      p.a -= 0.02;
      g.globalAlpha = Math.max(p.a, 0); g.strokeStyle = p.col; g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, (1 - p.a) * 44, 0, 6.283); g.stroke();
      g.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }
  resize();
  addEventListener("resize", resize);
  if (!still) requestAnimationFrame(frame);

  // cursor spotlight
  addEventListener("pointermove", e => {
    document.body.style.setProperty("--mx", e.clientX + "px");
    document.body.style.setProperty("--my", e.clientY + "px");
  });
})();

/* ===== API status pill (uses your GET /health) ===== */
(function checkHealth() {
  const st = $("#status");
  fetch(API + "/health")
    .then(r => r.json())
    .then(() => { st.textContent = "API online"; st.className = "status on"; })
    .catch(() => { st.textContent = "API offline"; st.className = "status off"; });
})();

/* ===== Build segmented radio controls ===== */
function seg(box, name, items, def) {
  box.innerHTML = items.map(([v, l]) =>
    `<label><input type="radio" name="${name}" value="${v}" ${v === def ? "checked" : ""}><span>${l}</span></label>`
  ).join("");
}
seg($("#traffic"), "traffic",
  [["Low", "🟢 Low"], ["Medium", "🟡 Medium"], ["High", "🟠 High"], ["Jam", "🔴 Jam"]], "Medium");
seg($("#multi"), "multiple_deliveries", [[0, "0"], [1, "1"], [2, "2"], [3, "3"]], 1);

/* ===== Sliders: fill colour + sync with number inputs ===== */
function paint(r) {
  r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");
}
$$('input[type="range"]').forEach(r => {
  const target = $("#" + r.dataset.t);
  const isInput = target.tagName === "INPUT";
  const fmt = FORMATS[r.dataset.fmt] || (v => v);
  const update = () => { paint(r); isInput ? (target.value = r.value) : (target.textContent = fmt(+r.value)); };
  r.addEventListener("input", update);
  paint(r);
  if (isInput) {
    target.addEventListener("input", () => {
      if (target.value !== "" && !isNaN(target.value)) {
        r.value = Math.min(Math.max(+target.value, +r.min), +r.max);
        paint(r);
      }
    });
  }
});

/* ===== Validation (mirrors the Pydantic model) ===== */
const RULES = {
  age:         { min: 18, max: 60, int: true, name: "Age" },
  rating:      { min: 1,  max: 5,  name: "Rating" },
  distance_km: { min: 0,  max: 30, gtMin: true, name: "Distance" }
};
const form = $("#form"), banner = $("#banner");

function showBanner(msg) {
  banner.textContent = msg;
  banner.classList.toggle("show", !!msg);
}
function fieldError(key, msg) {
  const slot = $(`.err[data-for="${key}"]`);
  if (!slot) return false;
  slot.textContent = msg;
  $("#" + key)?.classList.add("bad");
  return true;
}
function clearErrors() {
  $$(".err").forEach(e => (e.textContent = ""));
  $$(".bad").forEach(e => e.classList.remove("bad"));
  showBanner("");
}
function validate() {
  let ok = true;
  for (const [key, r] of Object.entries(RULES)) {
    const raw = $("#" + key).value.trim(), v = Number(raw);
    let msg = "";
    if (raw === "" || isNaN(v)) msg = "Enter a number.";
    else if (r.int && !Number.isInteger(v)) msg = "Use a whole number.";
    else if (r.gtMin ? v <= r.min : v < r.min) msg = r.gtMin ? `Must be greater than ${r.min}.` : `Minimum is ${r.min}.`;
    else if (v > r.max) msg = `Maximum is ${r.max}.`;
    if (msg) { fieldError(key, msg); ok = false; }
  }
  return ok;
}

/* ===== Submit -> FastAPI ===== */
const busy = on => { $("#loader").hidden = !on; $("#submitBtn").disabled = on; };

form.addEventListener("submit", async e => {
  e.preventDefault();
  clearErrors();
  if (!validate()) return showBanner("Please fix the highlighted fields.");

  const fd = new FormData(form);
  const payload = {
    age: Number(fd.get("age")),
    rating: Number(fd.get("rating")),
    distance_km: Number(fd.get("distance_km")),
    order_hour: Number(fd.get("order_hour")),
    traffic: fd.get("traffic"),
    weather: fd.get("weather"),
    order_type: fd.get("order_type"),
    vehicle: fd.get("vehicle"),
    vehicle_condition: Number(fd.get("vehicle_condition")),
    multiple_deliveries: Number(fd.get("multiple_deliveries")),
    festival: fd.get("festival") ? "Yes" : "No",
    city: fd.get("city")
  };

  busy(true);
  try {
    const res = await fetch(API + "/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);

    if (res.ok && data && typeof data.predicted_minutes === "number") {
      showResult(payload, data.predicted_minutes);
    } else if (res.status === 422 && Array.isArray(data?.detail)) {
      const extra = [];
      data.detail.forEach(d => {
        const key = d.loc[d.loc.length - 1];
        if (!fieldError(key, d.msg)) extra.push(`${key}: ${d.msg}`);
      });
      showBanner("The server rejected some values. " + extra.join(" | "));
    } else {
      showBanner(`The server returned an error (${res.status}). Check the FastAPI terminal for details.`);
    }
  } catch {
    showBanner(`Can't reach the API at ${API}. Start FastAPI with uvicorn, then try again.`);
  } finally {
    busy(false);
  }
});

/* ===== Result view ===== */
const NICE = {
  electric_scooter: "Electric scooter", motorcycle: "Motorcycle", scooter: "Scooter", bicycle: "Bicycle"
};

function countUp(el, to, ms = 1500) {
  const t0 = performance.now();
  (function step(t) {
    const k = Math.min((t - t0) / ms, 1), ease = 1 - Math.pow(1 - k, 4);
    el.textContent = (to * ease).toFixed(1);
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

function showResult(p, minutes) {
  $("#formView").hidden = true;
  $("#resultView").hidden = false;
  scrollTo({ top: 0 });

  const tag = minutes < 20 ? "Lightning fast" : minutes < 30 ? "Nice and quick" : minutes < 40 ? "Standard delivery" : "Expect a wait";
  $("#etaTag").textContent = tag;
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  $("#etaLong").textContent = h ? `About ${h} h ${m} min door to door.` : "Door to door, from order to delivery.";

  const rows = [
    ["Rider age", p.age], ["Rider rating", p.rating.toFixed(1)],
    ["Distance", p.distance_km + " km"], ["Order time", fmtHour(p.order_hour)],
    ["Traffic", p.traffic], ["Weather", p.weather],
    ["Order type", p.order_type], ["Vehicle", NICE[p.vehicle]],
    ["Vehicle condition", p.vehicle_condition], ["Deliveries at once", p.multiple_deliveries],
    ["Festival day", p.festival], ["City type", p.city]
  ];
  $("#summary").innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

  const bar = $("#bar"), rider = $("#rider");
  bar.style.strokeDashoffset = 553;
  rider.classList.remove("go");
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bar.style.strokeDashoffset = 553 * (1 - Math.min(minutes / 60, 1));
    rider.classList.add("go");
  }));
  countUp($("#etaNum"), minutes);
}

$("#again").addEventListener("click", () => {
  clearErrors();
  $("#resultView").hidden = true;
  $("#formView").hidden = false;
  scrollTo({ top: 0 });
});