const UNIVERSE_META = {
  medieval: { label: "🛡️ Médiéval", walker: "🛡️", goal: "🏰" },
  space: { label: "🚀 Espace", walker: "🚀", goal: "🪐" },
  ninja: { label: "🥷 Ninja", walker: "🥷", goal: "🏯" },
  adventure: { label: "🧭 Aventure", walker: "🧭", goal: "🏝️" },
};

const state = {
  voice: localStorage.getItem("hisoire_voice") || "Fr_female",
  speed: parseFloat(localStorage.getItem("hisoire_speed") || "0.90"),
  animation: localStorage.getItem("hisoire_anim") !== "false",
  duoMode: localStorage.getItem("hisoire_duo") === "true",
  syncText: localStorage.getItem("hisoire_sync") === "true",
  universe: localStorage.getItem("hisoire_uni") || "medieval",
  pinCode: localStorage.getItem("hisoire_pin") || "1212",
  parentUnlocked: false,
  pendingTab: null,
  pinBuffer: "",
  currentSituationId: "leo_ch4",
  timestamps: [],
  heroesCache: [],
  situationsCache: [],
  editingHeroId: null,
};

const audio = document.getElementById("story-audio");

function fmtTime(sec) {
  if (!isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function applySettingsToUI() {
  document.body.dataset.theme = state.universe;
  document.body.classList.toggle("animation-off", !state.animation);

  const meta = UNIVERSE_META[state.universe] || UNIVERSE_META.medieval;
  document.getElementById("universe-pill").textContent = meta.label;
  document.getElementById("walker-emoji").textContent = meta.walker;
  document.querySelector(".trail-goal").textContent = meta.goal;

  audio.playbackRate = state.speed;
  document.getElementById("range-speed").value = state.speed;
  document.getElementById("speed-val-label").textContent = `${state.speed.toFixed(2)}x`;
  document.getElementById("toggle-anim").checked = state.animation;
  document.getElementById("toggle-duo").checked = state.duoMode;
  document.getElementById("toggle-sync-text").checked = state.syncText;
  document.getElementById("current-pin-display").textContent = state.pinCode;
  document.getElementById("sync-paragraphs-box").classList.toggle("hidden", !state.syncText);

  document.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.voice === state.voice);
  });
  document.querySelectorAll(".uni-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.uni === state.universe);
  });
  document.querySelectorAll(".speed-chip").forEach((b) => {
    b.classList.toggle("active", Math.abs(parseFloat(b.dataset.speed) - state.speed) < 0.06);
  });

  localStorage.setItem("hisoire_voice", state.voice);
  localStorage.setItem("hisoire_speed", String(state.speed));
  localStorage.setItem("hisoire_anim", String(state.animation));
  localStorage.setItem("hisoire_duo", String(state.duoMode));
  localStorage.setItem("hisoire_sync", String(state.syncText));
  localStorage.setItem("hisoire_uni", state.universe);
  localStorage.setItem("hisoire_pin", state.pinCode);
}

// === Navigation + Sécurité Code PIN Parental ===
function switchTab(target) {
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.querySelector(`.nav-btn[data-tab="${target}"]`).classList.add("active");
  document.getElementById(`tab-${target}`).classList.add("active");
  if (target === "lecture") {
    state.parentUnlocked = false; // Re-verrouille automatiquement dès qu'on revient sur Lecture
  }
}

function openPinModal(targetTab) {
  state.pendingTab = targetTab;
  state.pinBuffer = "";
  document.getElementById("pin-error").textContent = "";
  updatePinDots();
  document.getElementById("pin-modal").classList.remove("hidden");
}

function updatePinDots() {
  const dots = [0, 1, 2, 3].map((i) => (i < state.pinBuffer.length ? "●" : "○")).join(" ");
  document.getElementById("pin-dots").textContent = dots;
}

document.querySelectorAll(".pin-key").forEach((btn) => {
  btn.addEventListener("click", () => {
    const k = btn.dataset.k;
    if (k === "cancel") {
      document.getElementById("pin-modal").classList.add("hidden");
      return;
    }
    if (k === "clear") {
      state.pinBuffer = state.pinBuffer.slice(0, -1);
      updatePinDots();
      return;
    }
    if (state.pinBuffer.length < 4) {
      state.pinBuffer += k;
      updatePinDots();
    }
    if (state.pinBuffer.length === 4) {
      if (state.pinBuffer === state.pinCode) {
        state.parentUnlocked = true;
        document.getElementById("pin-modal").classList.add("hidden");
        switchTab(state.pendingTab);
      } else {
        document.getElementById("pin-error").textContent = "Code incorrect";
        state.pinBuffer = "";
        updatePinDots();
      }
    }
  });
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    if (target !== "lecture" && !state.parentUnlocked) {
      openPinModal(target);
      return;
    }
    switchTab(target);
  });
});

// === Paragraphes cliquables & Synchro ===
function renderParagraphMarkers(timestamps) {
  state.timestamps = timestamps || [];
  const list = document.getElementById("sync-paragraphs-list");
  list.innerHTML = "";
  state.timestamps.forEach((seg) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sync-item";
    btn.dataset.idx = seg.index;
    btn.innerHTML = `<span class="sync-tag">[${seg.voix} · ${fmtTime(seg.startMs / 1000)}]</span>${seg.texte}`;
    btn.addEventListener("click", async () => {
      if (!audio.src) await ensureAudioLoaded();
      audio.currentTime = seg.startMs / 1000;
      if (audio.paused) await audio.play();
    });
    list.appendChild(btn);
  });
}

// === Scrubbing cliquable sur le sentier ===
const trailTrack = document.getElementById("trail-track");
function seekFromPointer(e) {
  if (!audio.duration) return;
  const rect = trailTrack.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  audio.currentTime = ratio * audio.duration;
}
trailTrack.addEventListener("click", seekFromPointer);

// === Media Session API (Audio en veille Android) ===
function updateMediaSession(title, heroName) {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: title || "Chapitre Hi'soire",
    artist: `Hi'soire · ${heroName || "Héros"}`,
    album: "Livre audio compagnon",
  });
  navigator.mediaSession.setActionHandler("play", () => audio.play());
  navigator.mediaSession.setActionHandler("pause", () => audio.pause());
  navigator.mediaSession.setActionHandler("seekbackward", () => {
    audio.currentTime = Math.max(0, audio.currentTime - 10);
  });
  navigator.mediaSession.setActionHandler("seekforward", () => {
    audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10);
  });
}

async function ensureAudioLoaded() {
  if (audio.src) return true;
  document.getElementById("audio-status").textContent = "Préparation audio...";
  const res = await fetch("/api/audio/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      situation_id: state.currentSituationId,
      voice: state.voice,
      speed: 0.90,
      duo_mode: state.duoMode,
    }),
  });
  const data = await res.json();
  audio.src = `${data.audio_url}?t=${Date.now()}`;
  audio.playbackRate = state.speed;
  renderParagraphMarkers(data.timestamps);
  document.getElementById("audio-status").textContent = `Prêt (${data.engine})`;
  return true;
}

document.getElementById("btn-play").addEventListener("click", async () => {
  if (!audio.src) await ensureAudioLoaded();
  if (audio.paused) await audio.play();
  else audio.pause();
});
document.getElementById("btn-rewind").addEventListener("click", () => {
  audio.currentTime = Math.max(0, audio.currentTime - 10);
});
document.getElementById("btn-forward").addEventListener("click", () => {
  audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10);
});

audio.addEventListener("play", () => {
  document.body.classList.add("is-playing");
  document.getElementById("play-icon").textContent = "⏸️";
  document.getElementById("play-label").textContent = "PAUSE";
  document.getElementById("audio-status").textContent = "Lecture en cours";
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
});

audio.addEventListener("pause", () => {
  document.body.classList.remove("is-playing");
  document.getElementById("play-icon").textContent = "▶️";
  document.getElementById("play-label").textContent = "ÉCOUTER";
  document.getElementById("audio-status").textContent = "En pause";
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
});

audio.addEventListener("timeupdate", () => {
  const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  document.getElementById("trail-fill").style.width = `${pct}%`;
  document.getElementById("trail-walker").style.left = `${4 + pct * 0.88}%`;
  document.getElementById("time-current").textContent = fmtTime(audio.currentTime);
  document.getElementById("time-total").textContent = fmtTime(audio.duration);

  const ms = audio.currentTime * 1000;
  document.querySelectorAll(".sync-item").forEach((el, idx) => {
    const seg = state.timestamps[idx];
    const active = seg && ms >= seg.startMs && ms <= seg.endMs;
    el.classList.toggle("active", Boolean(active));
  });
});

// === Paramètres ===
document.querySelectorAll(".speed-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.speed = parseFloat(btn.dataset.speed);
    applySettingsToUI();
  });
});
document.getElementById("range-speed").addEventListener("input", (e) => {
  state.speed = parseFloat(e.target.value);
  applySettingsToUI();
});
document.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.voice = btn.dataset.voice;
    audio.removeAttribute("src");
    applySettingsToUI();
  });
});
document.getElementById("toggle-anim").addEventListener("change", (e) => {
  state.animation = e.target.checked;
  applySettingsToUI();
});
document.getElementById("toggle-duo").addEventListener("change", (e) => {
  state.duoMode = e.target.checked;
  audio.removeAttribute("src");
  applySettingsToUI();
});
document.getElementById("toggle-sync-text").addEventListener("change", (e) => {
  state.syncText = e.target.checked;
  applySettingsToUI();
});
document.getElementById("input-new-pin").addEventListener("input", (e) => {
  const val = e.target.value.replace(/\D/g, "");
  e.target.value = val;
  if (val.length === 4) {
    state.pinCode = val;
    e.target.value = "";
    applySettingsToUI();
  }
});
document.querySelectorAll(".uni-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.universe = btn.dataset.uni;
    applySettingsToUI();
  });
});

// === Espace Parent : Données, Création Profil, Génération, Backoffice ===
async function loadInitialData() {
  const res = await fetch("/api/data");
  const data = await res.json();
  state.heroesCache = data.heroes;
  state.situationsCache = data.situations;

  const select = document.getElementById("select-situation");
  select.innerHTML = "";
  data.situations.forEach((s) => {
    const hero = data.heroes.find((h) => h.id === s.hero_id);
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = `${hero ? hero.prenom : s.hero_id} — Chapitre ${s.chapitre_cible} (${hero ? hero.univers : ""})`;
    select.appendChild(opt);
  });
  if ([...select.options].some((o) => o.value === state.currentSituationId)) {
    select.value = state.currentSituationId;
  }

  const boList = document.getElementById("backoffice-list");
  boList.innerHTML = "";
  data.backoffice.slice(0, 6).forEach((row) => {
    const div = document.createElement("div");
    div.className = "bo-item";
    div.innerHTML = `
      <div><strong>${row.enfant}</strong> · ${row.univers} (${row.chapitre})</div>
      <div class="bo-status">${row.statut}</div>
    `;
    boList.appendChild(div);
  });
}

document.getElementById("btn-toggle-new-hero").addEventListener("click", () => {
  state.editingHeroId = null;
  document.getElementById("hero-form-title").textContent = "Créer le profil de l'enfant";
  ["nh-prenom", "nh-niveau", "nh-apparence", "nh-caractere", "nh-proches", "nh-gouts", "nh-valeurs"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("new-hero-form").classList.toggle("hidden");
});

document.getElementById("btn-edit-hero").addEventListener("click", () => {
  const sitId = document.getElementById("select-situation").value;
  const sit = state.situationsCache.find((s) => s.id === sitId);
  const hero = sit ? state.heroesCache.find((h) => h.id === sit.hero_id) : null;
  if (!hero) return;

  state.editingHeroId = hero.id;
  document.getElementById("hero-form-title").textContent = `Modifier le profil de ${hero.prenom}`;
  document.getElementById("nh-prenom").value = hero.prenom;
  document.getElementById("nh-age").value = hero.age;
  document.getElementById("nh-classe").value = hero.classe;
  document.getElementById("nh-univers").value = hero.univers;
  document.getElementById("nh-niveau").value = hero.niveau_lecture;
  document.getElementById("nh-apparence").value = hero.apparence;
  document.getElementById("nh-caractere").value = hero.caractere;
  document.getElementById("nh-proches").value = (hero.proches || []).join(", ");
  document.getElementById("nh-gouts").value = hero.gouts_enfant || "";
  document.getElementById("nh-valeurs").value = hero.valeurs_parent || "";
  document.getElementById("new-hero-form").classList.remove("hidden");
});

document.getElementById("btn-create-hero").addEventListener("click", async () => {
  const prenom = document.getElementById("nh-prenom").value.trim();
  if (!prenom) return alert("Indiquez le prénom de l'enfant.");
  const prochesRaw = document.getElementById("nh-proches").value;
  const payload = {
    prenom,
    age: parseInt(document.getElementById("nh-age").value || "7", 10),
    classe: document.getElementById("nh-classe").value,
    univers: document.getElementById("nh-univers").value,
    niveau_lecture: document.getElementById("nh-niveau").value || "Lit des phrases courtes",
    apparence: document.getElementById("nh-apparence").value || "Cheveux bouclés",
    caractere: document.getElementById("nh-caractere").value || "Curieux",
    proches: prochesRaw.split(",").map((s) => s.trim()).filter(Boolean),
    gouts_enfant: document.getElementById("nh-gouts").value.trim(),
    valeurs_parent: document.getElementById("nh-valeurs").value.trim(),
  };

  if (state.editingHeroId) {
    await fetch(`/api/heroes/${state.editingHeroId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } else {
    const res = await fetch("/api/heroes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const created = await res.json();
    state.currentSituationId = created.situation.id;
  }

  document.getElementById("new-hero-form").classList.add("hidden");
  await loadInitialData();
  document.getElementById("select-situation").value = state.currentSituationId;
});

document.getElementById("input-drawing").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const sitId = document.getElementById("select-situation").value;
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`/api/situations/${sitId}/drawing`, {
    method: "POST",
    body: formData,
  });
  const data = await res.json();
  if (data.drawing_url) {
    document.getElementById("drawing-preview").src = `${data.drawing_url}?t=${Date.now()}`;
    document.getElementById("drawing-preview-wrap").classList.remove("hidden");
  }
});

// Enregistrement vocal de l'enfant (MediaRecorder)
let mediaRecorder = null;
let voiceChunks = [];
document.getElementById("btn-record-voice").addEventListener("click", async () => {
  const btn = document.getElementById("btn-record-voice");
  const statusEl = document.getElementById("voice-rec-status");

  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    btn.textContent = "🎙️ Enregistrer un vocal";
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    voiceChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (e) => voiceChunks.push(e.data);
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(voiceChunks, { type: "audio/webm" });
      const sitId = document.getElementById("select-situation").value;
      const formData = new FormData();
      formData.append("file", blob, "vocal_enfant.webm");
      const res = await fetch(`/api/situations/${sitId}/voice`, { method: "POST", body: formData });
      const data = await res.json();
      if (data.voice_url) {
        const preview = document.getElementById("child-voice-preview");
        preview.src = `${data.voice_url}?t=${Date.now()}`;
        preview.classList.remove("hidden");
        statusEl.textContent = "Vocal enregistré ✅";
      }
    };
    mediaRecorder.start();
    btn.textContent = "⏹️ Arrêter";
    statusEl.textContent = "Enregistrement...";
  } catch {
    statusEl.textContent = "Micro bloqué (HTTP) — utilisez le champ texte ci-dessous";
  }
});

document.getElementById("btn-generate").addEventListener("click", async () => {
  const statusEl = document.getElementById("gen-status");
  statusEl.textContent = "⏳ Génération des agents IA et de l'audio...";
  state.currentSituationId = document.getElementById("select-situation").value;

  const res = await fetch("/api/chapters/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      situation_id: state.currentSituationId,
      choix_override: document.getElementById("input-choice").value,
      avis_override: document.getElementById("select-avis").value,
      avis_parent: document.getElementById("input-avis-parent").value,
      vocal_enfant_texte: document.getElementById("input-vocal-text").value,
    }),
  });
  const data = await res.json();

  document.getElementById("chapter-badge").textContent =
    `Chapitre ${data.situation.chapitre_cible} · ${data.hero.prenom}`;
  document.getElementById("chapter-title").textContent = data.best_draft.titre_chapitre;
  document.getElementById("chapter-hook").textContent = data.best_draft.accroche;
  updateMediaSession(data.best_draft.titre_chapitre, data.hero.prenom);

  document.getElementById("parent-review-card").classList.remove("hidden");
  document.getElementById("review-metrics").textContent =
    `Score: ${data.best_review.score_total}/100 · Itérations: ${data.iterations.length} · Coût: ${data.total_cost_eur}€`;
  document.getElementById("parent-preview").innerHTML = data.best_draft.blocs
    .map((b) => `<p><strong>[${b.voix}]</strong> ${b.texte}</p>`)
    .join("");
  document.getElementById("btn-open-letter").href = data.letter_url;

  audio.removeAttribute("src");
  await ensureAudioLoaded();
  await loadInitialData();
  statusEl.textContent = "✅ Chapitre & audio prêts !";
});

applySettingsToUI();
loadInitialData();
