/**
 * app.js — Logique JavaScript de l'interface ProofChain
 * =====================================================
 * Ce fichier gère :
 *  - La navigation entre les onglets
 *  - Le drag & drop / sélection d'images
 *  - Le calcul SHA-256 côté client (prévisualisation)
 *  - Les appels API vers le backend Flask (stamp, verify)
 *  - L'affichage des résultats
 */

// ─────────────────────────────────────────────────────────────────────────────
// ÉTAT GLOBAL
// ─────────────────────────────────────────────────────────────────────────────

// Fichier sélectionné pour chaque panneau
const state = {
  stampFile : null,
  verifyFile: null,
};

// ─────────────────────────────────────────────────────────────────────────────
// VÉRIFICATION DU STATUT AU CHARGEMENT
// ─────────────────────────────────────────────────────────────────────────────

window.addEventListener("DOMContentLoaded", () => {
  checkStatus();
});

/**
 * Interroge /status pour savoir si le backend est connecté à la blockchain.
 * Met à jour le badge en haut à droite en conséquence.
 */
async function checkStatus() {
  const badge = document.getElementById("statusBadge");
  const text  = document.getElementById("statusText");
  try {
    const res  = await fetch("/status");
    const data = await res.json();

    if (data.connected && data.contract_loaded && data.wallet_loaded) {
      badge.className = "status-badge status-ok";
      text.textContent = "Connecté · Sepolia";
    } else if (data.connected) {
      badge.className = "status-badge status-error";
      text.textContent = "Contrat ou wallet manquant";
    } else {
      badge.className = "status-badge status-error";
      text.textContent = "Non connecté";
    }
  } catch {
    badge.className = "status-badge status-error";
    text.textContent = "Serveur inaccessible";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// NAVIGATION PAR ONGLETS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Affiche le panneau correspondant à l'onglet cliqué.
 * @param {string} name - 'stamp' | 'verify' | 'how'
 */
function switchTab(name) {
  // Mettre à jour les onglets
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.getElementById(`tab-${name}`).classList.add("active");

  // Afficher/masquer les panneaux
  ["stamp", "verify", "how"].forEach(p => {
    const panel = document.getElementById(`panel-${p}`);
    panel.style.display = p === name ? "block" : "none";
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// GESTION DES FICHIERS (drag & drop + click)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Gère le drag & drop d'un fichier sur une zone de dépôt.
 * @param {DragEvent} event
 * @param {string}    mode  - 'stamp' ou 'verify'
 */
function handleDrop(event, mode) {
  event.preventDefault();
  document.getElementById(`drop${capitalize(mode)}`).classList.remove("drag-over");
  const file = event.dataTransfer.files[0];
  if (file) processFile(file, mode);
}

/**
 * Gère la sélection via <input type="file">.
 * @param {Event}  event
 * @param {string} mode  - 'stamp' ou 'verify'
 */
function handleFileSelect(event, mode) {
  const file = event.target.files[0];
  if (file) processFile(file, mode);
}

/**
 * Traite un fichier sélectionné :
 *  1. Stocke la référence dans state
 *  2. Prévisualise l'image
 *  3. Calcule et affiche le SHA-256 (via SubtleCrypto — API navigateur)
 *
 * @param {File}   file
 * @param {string} mode  - 'stamp' ou 'verify'
 */
async function processFile(file, mode) {
  state[`${mode}File`] = file;

  // ── Prévisualisation ──────────────────────────────────────────
  const imgEl     = document.getElementById(`${mode}Img`);
  const previewEl = document.getElementById(`${mode}Preview`);
  const reader    = new FileReader();

  reader.onload = e => { imgEl.src = e.target.result; };
  reader.readAsDataURL(file);

  previewEl.style.display = "flex";

  // Afficher le nom du fichier (seulement pour stamp)
  const filenameEl = document.getElementById(`${mode}Filename`);
  if (filenameEl) filenameEl.textContent = `${file.name} (${formatSize(file.size)})`;

  // ── Calcul SHA-256 côté navigateur (SubtleCrypto) ─────────────
  // SubtleCrypto est l'API cryptographique native du navigateur
  // Cela nous permet d'afficher le hash immédiatement sans appel serveur
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer  = await crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashArray   = Array.from(new Uint8Array(hashBuffer));
  const hashHex     = "0x" + hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

  document.getElementById(`${mode}Hash`).textContent = hashHex;

  // Afficher le bouton stamp si on est en mode stamp
  if (mode === "stamp") {
    document.getElementById("btnStamp").style.display = "flex";
    document.getElementById("stampResult").style.display = "none";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ACTION : TAMPONNER (STAMP)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie l'image au backend Flask via POST /stamp.
 * Le backend calcule le SHA-256, construit et envoie la transaction.
 */
async function doStamp() {
  if (!state.stampFile) return;

  const btn     = document.getElementById("btnStamp");
  const btnIcon = document.getElementById("btnStampIcon");
  const btnText = document.getElementById("btnStampText");
  const result  = document.getElementById("stampResult");

  // ── État : chargement ─────────────────────────────────────────
  btn.disabled = true;
  btnIcon.innerHTML = '<span class="spinner"></span>';
  btnText.textContent = "Envoi en cours... (peut prendre 30s)";

  // Préparer le formulaire multipart
  const form = new FormData();
  form.append("file", state.stampFile);

  try {
    const res  = await fetch("/stamp", { method: "POST", body: form });
    const data = await res.json();

    result.style.display = "block";

    if (data.success) {
      // ── Succès ──────────────────────────────────────────────
      result.className = "result-box success";
      result.innerHTML = `
        <div class="result-title">✅ Preuve enregistrée avec succès !</div>
        ${row("Fichier",   data.filename)}
        ${row("Hash SHA-256", `<span class="mono" style="font-size:.75rem">${data.hash}</span>`)}
        ${row("Bloc",      "#" + data.block)}
        ${row("Gas utilisé", data.gas_used + " unités")}
        ${row("Transaction",
          `<a class="result-link mono" href="${data.etherscan_url}" target="_blank" rel="noopener">
            ${data.tx_hash.slice(0,12)}…${data.tx_hash.slice(-6)} ↗
           </a>`)}
      `;
    } else if (data.error === "already_exists") {
      // ── Doublon ──────────────────────────────────────────────
      result.className = "result-box warning";
      result.innerHTML = `
        <div class="result-title">⚠️ Déjà enregistré</div>
        <p style="font-size:.88rem;color:var(--text-muted);margin-bottom:12px">
          Ce fichier a déjà une preuve d'existence sur la blockchain.
        </p>
        ${row("Date originale", data.timestamp)}
        ${row("Propriétaire", `<span class="mono" style="font-size:.78rem">${data.owner}</span>`)}
      `;
    } else {
      // ── Erreur ───────────────────────────────────────────────
      result.className = "result-box error";
      result.innerHTML = `<div class="result-title">❌ Erreur</div>
        <p style="font-size:.88rem;color:var(--text-muted)">${data.error}</p>`;
    }

  } catch (e) {
    result.style.display = "block";
    result.className = "result-box error";
    result.innerHTML = `<div class="result-title">❌ Impossible de contacter le serveur</div>
      <p style="font-size:.88rem;color:var(--text-muted)">${e.message}</p>`;
  } finally {
    // ── Réinitialiser le bouton ───────────────────────────────
    btn.disabled = false;
    btnIcon.textContent = "🕐";
    btnText.textContent = "Tamponner sur la Blockchain";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ACTION : VÉRIFIER (VERIFY)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Vérifie si un fichier (ou hash) est enregistré via POST /verify.
 * Aucun gas nécessaire — c'est une lecture seule.
 */
async function doVerify() {
  const result     = document.getElementById("verifyResult");
  const manualHash = document.getElementById("manualHash").value.trim();

  let body, headers;

  if (manualHash) {
    // Option A : hash fourni directement
    body    = JSON.stringify({ hash: manualHash });
    headers = { "Content-Type": "application/json" };
  } else if (state.verifyFile) {
    // Option B : fichier image
    const form = new FormData();
    form.append("file", state.verifyFile);
    body = form;
  } else {
    showAlert(result, "warning", "⚠️ Déposez une image ou collez un hash");
    return;
  }

  result.style.display = "block";
  result.className = "result-box";
  result.innerHTML = `<div style="text-align:center"><span class="spinner"></span> Vérification...</div>`;

  try {
    const res  = await fetch("/verify", { method: "POST", body, headers });
    const data = await res.json();

    if (data.exists) {
      // ── Trouvé ───────────────────────────────────────────────
      result.className = "result-box success";
      result.innerHTML = `
        <div class="result-title">✅ Preuve d'existence confirmée !</div>
        ${row("Date de preuve", data.timestamp)}
        ${row("Propriétaire",  `<span class="mono" style="font-size:.78rem">${data.owner}</span>`)}
        ${row("Hash SHA-256",  `<span class="mono" style="font-size:.72rem">${data.hash}</span>`)}
        ${row("Etherscan",
          `<a class="result-link" href="${data.etherscan_url}" target="_blank" rel="noopener">Voir le contrat ↗</a>`)}
      `;
    } else if (data.error) {
      result.className = "result-box error";
      result.innerHTML = `<div class="result-title">❌ Erreur</div>
        <p style="font-size:.88rem;color:var(--text-muted)">${data.error}</p>`;
    } else {
      // ── Non trouvé ───────────────────────────────────────────
      result.className = "result-box error";
      result.innerHTML = `
        <div class="result-title">❌ Aucune preuve trouvée</div>
        <p style="font-size:.88rem;color:var(--text-muted);margin-bottom:12px">
          Ce fichier n'est pas enregistré sur la blockchain.<br/>
          Il peut avoir été modifié ou n'a jamais été tamponné.
        </p>
        ${row("Hash calculé", `<span class="mono" style="font-size:.72rem">${data.hash}</span>`)}
      `;
    }
  } catch (e) {
    result.className = "result-box error";
    result.innerHTML = `<div class="result-title">❌ Erreur réseau</div>
      <p style="font-size:.88rem;color:var(--text-muted)">${e.message}</p>`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// UTILITAIRES
// ─────────────────────────────────────────────────────────────────────────────

/** Génère une ligne de résultat clé/valeur */
function row(key, value) {
  return `<div class="result-row">
    <span class="result-key">${key}</span>
    <span class="result-val">${value}</span>
  </div>`;
}

/** Copie le contenu d'un élément dans le presse-papiers */
function copyHash(elementId) {
  const text = document.getElementById(elementId).textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = event.target;
    btn.textContent = "✅ Copié !";
    setTimeout(() => { btn.textContent = "📋 Copier"; }, 2000);
  });
}

/** Formate une taille en octets en format lisible */
function formatSize(bytes) {
  if (bytes < 1024) return bytes + " o";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " Ko";
  return (bytes / (1024 * 1024)).toFixed(1) + " Mo";
}

/** Capitalise la première lettre d'une chaîne */
function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/** Affiche une alerte simple dans une zone */
function showAlert(el, type, msg) {
  el.style.display = "block";
  el.className = `result-box ${type}`;
  el.innerHTML = `<div class="result-title">${msg}</div>`;
}
