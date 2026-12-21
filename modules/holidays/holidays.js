window.PLANNING_MODIFIED = false;

// Échappement pour injecter une valeur dans du HTML (noms de lieux, de dépenses, notes…)
function holEsc(v) {
  return String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}

// Écouteur pour activer le thème sombre de Flatpickr selon le thème global HouseHub
document.addEventListener("DOMContentLoaded", () => {
  const checkDarkTheme = () => {
    const isDark =
      document.documentElement.getAttribute("data-theme") === "dark";
    const themeLink = document.getElementById("flatpickr-dark-theme");
    if (themeLink) themeLink.disabled = !isDark;
  };
  checkDarkTheme();
  document
    .getElementById("theme-toggle")
    ?.addEventListener("click", () => setTimeout(checkDarkTheme, 50));
});

// ============================================================================
// FONCTION DE TRADUCTION JS & LANGUE COURANTE
// ============================================================================
function tr(key) {
  return window.I18N && window.I18N[key] ? window.I18N[key] : key;
}

var currentLang = document.documentElement.lang === "ca" ? "ca-ES" : "fr-FR";
var selectedItemIdForMove = null;

// ============================================================================
// UTILITAIRES DE GESTION DES MODALES / ONGLETS
// ============================================================================

function toggleTripMap() {
  const mapWrapper = document.getElementById("tripMapWrapper");
  if (!mapWrapper) return;

  if (mapWrapper.classList.contains("hol-hidden")) {
    mapWrapper.classList.remove("hol-hidden");
    if (typeof detailMap !== "undefined" && detailMap !== null) {
      // Première ouverture : la carte était invisible, il faut la recadrer sur l'itinéraire
      setTimeout(() => (window.holFitMap ? window.holFitMap() : detailMap.invalidateSize()), 100);
    }
  } else {
    mapWrapper.classList.add("hol-hidden");
  }
}

function closeCheckpointModal() {
  const modal = document.getElementById("checkpointModal");
  if (modal) modal.style.display = "none";
  document.body.classList.remove("no-scroll");
}

// ============================================================================
// UTILITAIRES MÉTÉO
// ============================================================================
function getWeatherInfo(code) {
  if (code === 0) return { icon: "☀️", label: tr("weather_sunny") };
  if ([1, 2].includes(code)) return { icon: "🌤️", label: tr("weather_sunny") };
  if ([3, 45, 48].includes(code))
    return { icon: "☁️", label: tr("weather_cloudy") };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code))
    return { icon: "🌧️", label: tr("weather_rainy") };
  if ([71, 73, 75, 77, 85, 86].includes(code))
    return { icon: "❄️", label: tr("weather_snowy") };
  if ([95, 96, 99].includes(code))
    return { icon: "⛈️", label: tr("weather_rainy") };

  return { icon: "🌡️", label: tr("weather_forecast") };
}

async function loadWeatherForStep(pt) {
  if (!pt.step_start_date || !pt.lat || !pt.lng) return;

  const container = document.querySelector(
    `#step-card-${pt.sort_order} .hol-weather-info`,
  );
  if (!container) return;

  try {
    const resp = await fetch(
      `/modules/holidays/includes/api/get_weather.php?lat=${pt.lat}&lng=${pt.lng}&date=${pt.step_start_date}`,
    );
    const res = await resp.json();

    if (res.success) {
      const info = getWeatherInfo(res.data.code);
      const approxSymbol = res.data.is_historical ? "~" : "";
      const badgeTitle = res.data.is_historical
        ? `${info.label} (${tr("weather_historical")})`
        : info.label;
      const opacityStyle = res.data.is_historical
        ? "opacity: 0.85; font-style: italic;"
        : "";

      container.innerHTML = `
        <div class="pf-weather-badge" title="${badgeTitle}" style="${opacityStyle}">
          <span class="pf-weather-icon">${info.icon}</span>
          <span>${approxSymbol}${Math.round(res.data.temp_min)}° / ${Math.round(res.data.temp_max)}°C</span>
        </div>`;
    }
  } catch (e) {
    console.error("Weather error", e);
  }
}

// ============================================================================
// FERMETURE UNIVERSELLE DES MODALES
// ============================================================================
window.addEventListener("click", function (event) {
  if (event.target.classList.contains("pf-modal")) {
    event.target.style.display = "none";
    document.body.classList.remove("no-scroll");
  }
});

// ============================================================================
// 1. GESTION DE LA MODALE D'ÉDITION RAPIDE (BASES VOYAGE)
// ============================================================================
function openHolidayModal(mode) {
  const modal = document.getElementById("holidayModal");
  const form = document.getElementById("holidayForm");
  const btnDelete = document.getElementById("btn_delete");

  if (form) form.reset();
  if (document.getElementById("inp_id"))
    document.getElementById("inp_id").value = "";

  if (mode === "add") {
    if (document.getElementById("modalTitle"))
      document.getElementById("modalTitle").innerText = tr("hdl_modal_title");
    if (btnDelete) btnDelete.style.display = "none";
    if (document.getElementById("btn_duplicate"))
      document.getElementById("btn_duplicate").style.display = "none";

    // Réinitialisation du calendrier global
    if (document.getElementById("inp_start"))
      document.getElementById("inp_start").value = "";
    if (document.getElementById("inp_end"))
      document.getElementById("inp_end").value = "";
    initHolFlatpickr("", "");
  } else {
    if (document.getElementById("modalTitle"))
      document.getElementById("modalTitle").innerText = tr(
        "hdl_quick_edit_title",
      );
    if (btnDelete) btnDelete.style.display = "block";
    if (document.getElementById("btn_duplicate"))
      document.getElementById("btn_duplicate").style.display = "";
  }

  if (modal) {
    modal.style.display = "flex";
    setTimeout(() => {
      if (document.getElementById("inp_title"))
        document.getElementById("inp_title").focus();
    }, 100);
  }
}

function closeHolidayModal() {
  const modal = document.getElementById("holidayModal");
  if (modal) modal.style.display = "none";
  document.body.classList.remove("no-scroll");
}

function editHoliday(data) {
  const h = data.main;
  const modal = document.getElementById("holidayModal");
  if (!modal) return;

  openHolidayModal("edit");

  if (document.getElementById("inp_id"))
    document.getElementById("inp_id").value = h.id;
  if (document.getElementById("inp_title"))
    document.getElementById("inp_title").value = h.title;
  if (document.getElementById("inp_status"))
    document.getElementById("inp_status").value = h.status;
  if (document.getElementById("inp_period"))
    document.getElementById("inp_period").value = h.period_hint || "";

  if (document.getElementById("inp_food")) {
    document.getElementById("inp_food").value =
      h.budget_food > 0 ? h.budget_food : "";
  }
  if (document.getElementById("inp_extra")) {
    document.getElementById("inp_extra").value =
      h.budget_extra > 0 ? h.budget_extra : "";
  }

  if (document.getElementById("inp_notes")) {
    document.getElementById("inp_notes").value = h.notes || "";
  }

  const vehicleInput = document.getElementById("inp_vehicle_id");
  if (vehicleInput) {
    vehicleInput.value = h.vehicle_id || "";
  }

  // Initialisation des dates
  const startD = h.start_date || "";
  const endD = h.end_date || "";
  if (document.getElementById("inp_start"))
    document.getElementById("inp_start").value = startD;
  if (document.getElementById("inp_end"))
    document.getElementById("inp_end").value = endD;

  initHolFlatpickr(startD, endD);
}

function deleteHoliday() {
  if (!confirm(tr("hdl_js_confirm_del_trip"))) return;
  const form = document.getElementById("holidayForm");
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "action_delete";
  input.value = "1";
  form.appendChild(input);
  form.submit();
}

// ============================================================================
// 4. GESTION DE LA CARTE DÉTAILLÉE (ROADTRIP) ET TRACÉS OSRM
// ============================================================================
var detailMap = null;

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("tripMap")) {
    initDetailMap();
  }
});

function initDetailMap() {
  if (typeof L === "undefined" || typeof MAP_POINTS === "undefined") return;

  // 1. Nettoyage de l'ancienne carte
  if (detailMap !== null) {
    detailMap.remove();
    detailMap = null;
  }

  const mapContainer = document.getElementById("tripMap");
  if (!mapContainer) return;

  mapContainer.style.touchAction = "none";
  mapContainer.ondragstart = function (e) {
    e.preventDefault();
  };

  detailMap = L.map("tripMap", { tap: false, dragging: true });

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(detailMap);

  if (MAP_POINTS.length === 0) {
    detailMap.setView([46.6, 2.4], 5);
    return;
  }

  const latlngs = [];
  const bounds = L.latLngBounds();

  // 2. Placement des marqueurs d'étapes
  MAP_POINTS.forEach((pt, index) => {
    const pos = [pt.lat, pt.lng];
    latlngs.push(pos);
    bounds.extend(pos);

    const marker = L.circleMarker(pos, {
      color: "#2563eb",
      radius: window.innerWidth < 768 ? 6 : 8,
      fillOpacity: 1,
      fillColor: "white",
      weight: 3,
    }).addTo(detailMap);

    const stepLabel = window.I18N
      ? window.I18N["hdl_js_step_label"]
      : tr("hdl_js_step_label");

    marker.bindPopup(`
        <div style="text-align:center;">
            <div style="font-size:0.75rem; color:#64748b; margin-bottom:2px; font-weight:bold;">${stepLabel} ${index + 1}</div>
            <strong style="font-size:1rem; color:#0f172a;">${holEsc(pt.location_name)}</strong><br>
            <span style="font-weight:bold; color:#2563eb;">${parseFloat(pt.total_amount).toFixed(2)} €</span>
        </div>
    `);

    marker.on("click", function () {
      const card = document.getElementById("step-card-" + pt.sort_order);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.style.transition = "box-shadow 0.3s, transform 0.3s";
        card.style.boxShadow = "0 0 0 3px #3b82f6";
        card.style.transform = "scale(1.02)";
        setTimeout(() => {
          card.style.boxShadow = "";
          card.style.transform = "";
        }, 1500);
      }
    });
  });

  const mapPadding = window.innerWidth < 768 ? [20, 20] : [50, 50];

  // 3. Tracés OSRM et calculs
  const routePromises = []; // On déclare routePromises directement

  if (latlngs.length > 1) {
    // Les appels setView et fitBounds ont été déplacés à l'étape 5 !

    for (let i = 0; i < latlngs.length - 1; i++) {
      const startPt = MAP_POINTS[i];
      const endPt = MAP_POINTS[i + 1];
      const coordsString = `${startPt.lng},${startPt.lat};${endPt.lng},${endPt.lat}`;

      const promise = fetch(
        `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`,
      )
        .then((response) => response.json())
        .then((data) => ({
          index: i,
          data: data,
          coords: [latlngs[i], latlngs[i + 1]],
        }))
        .catch((err) => ({
          index: i,
          error: true,
          coords: [latlngs[i], latlngs[i + 1]],
        }));
      routePromises.push(promise);
    }

    Promise.all(routePromises).then((results) => {
      results.sort((a, b) => a.index - b.index);

      let totalTripDistance = 0;
      let totalTripDuration = 0; // en secondes
      let totalFuelCost = 0; // Coût exact accumulé
      let transitDetailsHtml = "";

      let returnStartIndex = latlngs.length - 2;
      if (
        typeof window.GLOBAL_RETURN_STEP_ID !== "undefined" &&
        window.GLOBAL_RETURN_STEP_ID !== null
      ) {
        const customReturnStep = MAP_POINTS.findIndex(
          (p) => p.sort_order == window.GLOBAL_RETURN_STEP_ID,
        );
        if (customReturnStep > 0) returnStartIndex = customReturnStep;
      }

      results.forEach((res) => {
        const i = res.index;
        let routeColor = i >= returnStartIndex ? "#f97316" : "#3b82f6";
        let routeWeight =
          window.innerWidth < 768
            ? i >= returnStartIndex
              ? 3
              : 4
            : i >= returnStartIndex
              ? 4
              : 6;
        let routeDash = i >= returnStartIndex ? "10, 10" : null;

        if (res.data && res.data.code === "Ok" && res.data.routes.length > 0) {
          const routeCoords = res.data.routes[0].geometry.coordinates.map(
            (c) => [c[1], c[0]],
          );
          L.polyline(routeCoords, {
            color: routeColor,
            weight: routeWeight,
            dashArray: routeDash,
            opacity: 0.9,
            lineCap: "round",
            lineJoin: "round",
          }).addTo(detailMap);

          // CALCULS
          const distanceKm = res.data.routes[0].distance / 1000;
          const durationSec = res.data.routes[0].duration; // Durée en secondes

          totalTripDistance += distanceKm;
          totalTripDuration += durationSec;

          const fuelL100 = window.VEHICLE_CONSUMPTION || 7;
          const fuelPrice = window.FUEL_PRICE || 1.85;
          const cost = (distanceKm / 100) * fuelL100 * fuelPrice;

          totalFuelCost += cost;

          // 1. ON DÉCLARE LES POINTS D'ABORD
          const startPt = MAP_POINTS[res.index];
          const endPt = MAP_POINTS[res.index + 1];

          // Trajet de plus de 4 h 30 : signalé dans les « points à vérifier »
          if (durationSec > 4.5 * 3600) {
            const list = document.getElementById("holAlertsList");
            if (list) {
              const li = document.createElement("li");
              li.className = "hol-alert-info";
              li.textContent = tr("hol_al_long_leg")
                .replace("%1", startPt.location_name)
                .replace("%2", endPt.location_name)
                .replace("%3", formatDuration(durationSec));
              list.appendChild(li);
              document.getElementById("holAlerts").classList.remove("hol-hidden");
            }
          }

          // 2. ON SAUVEGARDE EN MÉMOIRE ENSUITE (Correction du bug !)
          window.TRANSIT_DATA = window.TRANSIT_DATA || {};
          window.TRANSIT_DATA[endPt.sort_order] = {
            sec: durationSec,
            from: startPt.location_name,
            cost: cost,
          };

          // 🔥 DÉTECTION DES PÉAGES MANUELS DE L'ÉTAPE
          let stepTollCost = 0;
          if (endPt.items && endPt.items.length > 0) {
            endPt.items.forEach((it) => {
              const normalizedName = (it.name || "")
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");
              if (
                it.category === "transport" &&
                normalizedName.includes("peage")
              ) {
                stepTollCost += parseFloat(it.amount);
              }
            });
          }

          let tollHtml =
            stepTollCost > 0
              ? `<strong style="color: var(--text-main);">💳 ${stepTollCost.toFixed(2)} €</strong>`
              : "";

          // 🔥 CONSTRUCTION DU CONTENU DE LA MODALE
          transitDetailsHtml += `
            <div style="padding: 12px 0; border-bottom: 1px dashed var(--border-light); display: flex; justify-content: space-between; align-items: flex-end;">
                <div style="display: flex; flex-direction: column; gap: 4px;">
                    <div style="font-weight: 600; font-size: 0.9rem; color: var(--text-main);">
                        📍 ${holEsc(startPt.location_name)} ➔ ${holEsc(endPt.location_name)}
                    </div>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">
                        🚗 ${Math.round(distanceKm)} km &nbsp;•&nbsp; ⏱️ ${formatDuration(durationSec)}
                    </div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px; font-size: 0.8rem;">
                    ${tollHtml}
                    <strong style="color: var(--primary);">⛽ ${cost.toFixed(2)} €</strong>
                </div>
            </div>
          `;

          // INJECTION DANS LA CARTE (Sous l'étape)
          const targetCard = document.getElementById(
            "step-card-" + endPt.sort_order,
          );
          if (targetCard) {
            targetCard
              .querySelectorAll(".transit-auto-info")
              .forEach((el) => el.remove());
            const rawLocationName = startPt.location_name;
            const expenseDesc = `Essence depuis ${rawLocationName}`;
            // Une seule ligne « trajet » par étape : déjà ajoutée si elle existe, quel que soit son libellé
            const isAlreadyAdded = endPt.items.some(
              (it) => it.expense_context === "transit" || it.name === expenseDesc,
            );

            const summaryHtml = `
              <div class="transit-auto-info">
                  🚗 ${holEsc(rawLocationName)} ➔ ${Math.round(distanceKm)} km
                  <span style="opacity: 0.5;">|</span>
                  ⏱️ ${formatDuration(durationSec)}
                  <span style="opacity: 0.5;">|</span> 
                  <strong>⛽ ~${cost.toFixed(2)} €</strong>
                  ${!isAlreadyAdded ? `<button type="button" class="hol-transit-add" data-sort="${endPt.sort_order}" data-cost="${cost.toFixed(2)}" data-desc="${holEsc(expenseDesc)}" data-sec="${Math.round(durationSec)}" onclick="addQuickTransitExpense(document.querySelector('input[name=holiday_id]').value, +this.dataset.sort, +this.dataset.cost, this.dataset.desc, this, +this.dataset.sec)">+ Ajouter</button>` : `<span style="color:var(--success); font-weight:bold; margin-left: 5px;" title="Dépense déjà ajoutée à cette étape">✓ Ajouté</span>`}
              </div>`;

            const cpHeader = targetCard.querySelector(".hol-step-header");
            if (cpHeader) cpHeader.insertAdjacentHTML("afterend", summaryHtml);
          }
        } else {
          drawFallbackLine(res.coords, routeColor, routeWeight);
        }
      });

      // 🔥 AFFICHAGE DES TOTAUX (KM + TEMPS) EN HAUT DE PAGE
      const distEl = document.getElementById("global_total_distance");
      const timeEl = document.getElementById("global_total_duration");
      const distBlock = document.getElementById("block_total_distance");
      const globalFuelCostEl = document.getElementById("global_fuel_cost");

      if (distEl && timeEl && distBlock) {
        distEl.innerText = Math.round(totalTripDistance);
        timeEl.innerText = formatDuration(totalTripDuration);
        distBlock.classList.remove("hol-hidden");
      }

      if (globalFuelCostEl) {
        globalFuelCostEl.innerText = Math.round(totalFuelCost);
      }

      // 🔥 INJECTION DU HTML DANS LA MODALE
      const modalContainer = document.getElementById("transitDetailsContainer");
      if (modalContainer) {
        modalContainer.innerHTML =
          transitDetailsHtml ||
          '<p style="text-align:center; color:var(--text-muted);">Aucun trajet calculé.</p>';
      }
    });

    function drawFallbackLine(coords, color, weight) {
      L.polyline(coords, {
        color: color,
        weight: weight || 3,
        dashArray: "8, 8",
        opacity: 0.7,
      }).addTo(detailMap);
    }
  }

  // 5. Cadrage (aussi avec une seule étape) une fois la carte à sa vraie taille
  window.holFitMap = () => {
    if (!detailMap) return;
    detailMap.invalidateSize();
    if (latlngs.length === 1) detailMap.setView(latlngs[0], 12);
    else if (latlngs.length > 1) detailMap.fitBounds(bounds, { padding: mapPadding });
  };
  setTimeout(window.holFitMap, 300);
}

function panMapTo(lat, lng) {
  if (detailMap) {
    // La carte est repliée par défaut : on l'ouvre pour montrer l'étape demandée
    const mapWrapper = document.getElementById("tripMapWrapper");
    if (mapWrapper && mapWrapper.classList.contains("hol-hidden")) {
      mapWrapper.classList.remove("hol-hidden");
      detailMap.invalidateSize();
    }
    detailMap.setView([lat, lng], 12, { animate: true });

    if (window.innerWidth < 768) {
      const mapDiv = document.getElementById("tripMap");
      if (mapDiv) {
        mapDiv.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }
}

// ============================================================================
// 5. LOGIQUE DE LA MODALE CHECKPOINT (ÉTAPES)
// ============================================================================
function openCheckpointModal(mode, data = null) {
  const el = (id) => document.getElementById(id);
  const searchBlock = el("cpSearchBlock");
  const formBlock = el("formCheckpoint");
  const container = el("cpExpensesContainer");
  const btnDel = el("btnDeleteCp");
  const modalTitle = el("cpModalTitle");
  const cpTabs = el("cpTabs");
  const insertGroup = el("cp_insert_group");
  const insertSelect = el("cp_insert_after");
  if (!formBlock) return;

  if (container) container.innerHTML = "";
  el("cp_start_date").value = "";
  el("cp_end_date").value = "";
  el("searchPlaceInput").value = "";
  el("searchResults").innerHTML = "";
  formBlock.querySelectorAll('input[name="action_delete"]').forEach((i) => i.remove());
  const favBox = formBlock.querySelector('input[name="save_favorite"]');
  if (favBox) favBox.checked = false;

  switchCpTab("info");

  const chgBtn = el("cpChangePlaceBtn");
  if (mode === "add") {
    modalTitle.innerText = "📍 " + tr("hdl_btn_add_step");
    searchBlock.style.display = "block";
    formBlock.style.display = "none"; // affiché par selectPlace() une fois le lieu choisi
    btnDel.style.display = "none";
    insertGroup.style.display = "block";
    cpTabs.style.display = "none";
    if (chgBtn) chgBtn.style.display = "";

    let tripStart = new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'});
    try {
      tripStart =
        JSON.parse(el("holidayDataJson").textContent).main.start_date ||
        tripStart;
    } catch (e) {}
    const pts = window.MAP_POINTS || [];
    const lastPt = pts[pts.length - 1];
    const lastDate = lastPt
      ? lastPt.step_end_date || lastPt.step_start_date || tripStart
      : tripStart;

    insertSelect.innerHTML = "";
    const optEnd = document.createElement("option");
    optEnd.value = "end";
    optEnd.dataset.enddate = lastDate;
    optEnd.textContent = tr("hol_step_opt_end");
    insertSelect.appendChild(optEnd);
    pts.forEach((st) => {
      const o = document.createElement("option");
      o.value = st.sort_order;
      o.dataset.enddate = st.step_end_date || st.step_start_date || tripStart;
      o.textContent = tr("hol_step_opt_after") + " " + st.location_name;
      insertSelect.appendChild(o);
    });

    el("cp_start_date").value = lastDate;
    el("cp_end_date").value = lastDate;
    el("cp_old_sort_order").value = "";
    el("cp_name").value = "";
    el("cp_lat").value = "";
    el("cp_lng").value = "";
    // Premier point du voyage = départ par défaut, sinon étape classique
    const defaultType = pts.length === 0 ? "origin" : "stop";
    el("cp_step_type").value = defaultType;
    toggleStepDates(defaultType);
    el("cp_set_as_return").checked = false;
    el("cpPlaceChipName").textContent = "";
    setTimeout(() => el("searchPlaceInput").focus(), 50);
  } else if (mode === "edit" && data) {
    modalTitle.innerText = "✏️ " + tr("hdl_js_edit_step");
    searchBlock.style.display = "none";
    insertGroup.style.display = "none";
    formBlock.style.display = "block";
    btnDel.style.display = "block";
    cpTabs.style.display = "flex";
    if (chgBtn) chgBtn.style.display = "";

    el("cpPlaceChipName").textContent = data.location_name || "";
    el("cp_lat").value = data.lat;
    el("cp_lng").value = data.lng;
    el("cp_old_sort_order").value = data.sort_order;
    el("cp_name").value = data.location_name;
    el("cp_start_date").value = data.step_start_date || "";
    el("cp_end_date").value = data.step_end_date || "";

    const type = data.step_type || "stop";
    el("cp_step_type").value = type;
    toggleStepDates(type);
    el("cp_set_as_return").checked =
      window.GLOBAL_RETURN_STEP_ID == data.sort_order;

    (data.items || []).forEach((it) => {
      if (it.name === "PF_TECHNICAL_POINT") return;
      // Une dépense garde ses propres coordonnées seulement si elles diffèrent de celles de l'étape
      const own =
        it.lat && it.lng && (parseFloat(it.lat) !== parseFloat(data.lat) || parseFloat(it.lng) !== parseFloat(data.lng));
      addCpExpenseLine(
        it.category,
        it.name,
        it.amount,
        it.is_paid,
        it.notes || "",
        it.id || "",
        it.item_date || "",
        it.item_time || "",
        it.duration || 1,
        it.expense_context || "local",
        own ? it.lat : "",
        own ? it.lng : "",
      );
    });
  }

  const modal = el("checkpointModal");
  modal.style.display = "flex";
  document.body.classList.add("no-scroll");
}

// ==========================================
// 🎯 DATES GLOBALES DU VOYAGE (MODALE PRINCIPALE)
// ==========================================
let holDateRangePicker = null;

function initHolFlatpickr(defaultStart, defaultEnd) {
  if (holDateRangePicker) holDateRangePicker.destroy();
  if (typeof flatpickr === "undefined") return;

  holDateRangePicker = flatpickr("#hol_date_range", {
    mode: "range",
    altInput: true,
    altFormat: "d/m",
    dateFormat: "Y-m-d",
    defaultDate:
      defaultStart && defaultEnd && defaultStart !== defaultEnd
        ? [defaultStart, defaultEnd]
        : defaultStart
          ? [defaultStart]
          : [],
    locale: window.appLang === "ca-ES" ? "cat" : "fr",
    onChange: function (selectedDates, dateStr, instance) {
      if (selectedDates.length === 2) {
        if (document.getElementById("inp_start"))
          document.getElementById("inp_start").value = instance.formatDate(
            selectedDates[0],
            "Y-m-d",
          );
        if (document.getElementById("inp_end"))
          document.getElementById("inp_end").value = instance.formatDate(
            selectedDates[1],
            "Y-m-d",
          );
      } else if (selectedDates.length === 1) {
        if (document.getElementById("inp_start"))
          document.getElementById("inp_start").value = instance.formatDate(
            selectedDates[0],
            "Y-m-d",
          );
        if (document.getElementById("inp_end"))
          document.getElementById("inp_end").value = instance.formatDate(
            selectedDates[0],
            "Y-m-d",
          );
      } else {
        if (document.getElementById("inp_start"))
          document.getElementById("inp_start").value = "";
        if (document.getElementById("inp_end"))
          document.getElementById("inp_end").value = "";
      }
    },
  });
}

function switchCpTab(tabId) {
  const isInfo = tabId === "info";
  const btnInfo = document.getElementById("tabBtnInfo");
  const btnProg = document.getElementById("tabBtnProg");
  const tabInfo = document.getElementById("cpTabInfo");
  const tabProg = document.getElementById("cpTabProg");
  if (btnInfo) btnInfo.classList.toggle("active", isInfo);
  if (btnProg) btnProg.classList.toggle("active", !isInfo);
  if (tabInfo) {
    tabInfo.style.display = isInfo ? "block" : "none";
    tabInfo.classList.toggle("hol-hidden", !isInfo);
  }
  if (tabProg) {
    tabProg.style.display = isInfo ? "none" : "block";
    tabProg.classList.toggle("hol-hidden", isInfo);
  }
}

function searchPlace() {
  const q = document.getElementById("searchPlaceInput").value.trim();
  if (q.length < 3) return;

  const resultsDiv = document.getElementById("searchResults");
  if (!resultsDiv) return;

  resultsDiv.innerHTML = `<span style="color:#64748b; font-size:0.85rem;">${tr("hdl_js_search_loading")}</span>`;

  fetch(
    "/modules/holidays/includes/api/geocode.php?limit=5&q=" +
      encodeURIComponent(q),
  )
    .then((res) => res.json())
    .then((data) => {
      resultsDiv.innerHTML = "";
      if (data.error || !data.results || data.results.length === 0) {
        resultsDiv.innerHTML = `<span style="color:#ef4444; font-size:0.85rem;">${tr("hdl_js_no_result")}</span>`;
        return;
      }
      data.results.forEach((place) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "pf-btn btn-secondary";
        btn.style.textAlign = "left";
        btn.style.padding = "8px";
        btn.style.height = "auto";
        btn.innerText = "📍 " + place.display_name;
        btn.onclick = () =>
          selectPlace(place.lat, place.lng, place.display_name);
        resultsDiv.appendChild(btn);
      });
    })
    .catch((err) => {
      resultsDiv.innerHTML = `<span style="color:#ef4444; font-size:0.85rem;">${tr("hdl_js_network_error")}</span>`;
    });
}

function selectPlace(lat, lng, fullName) {
  const el = (id) => document.getElementById(id);
  const editing = el("cp_old_sort_order").value !== "";
  el("cp_lat").value = lat;
  el("cp_lng").value = lng;
  // En modification, on garde le nom déjà donné à l'étape : seul l'emplacement change
  if (!editing || !el("cp_name").value.trim())
    el("cp_name").value = String(fullName).split(",")[0].trim();
  el("cpPlaceChipName").textContent = fullName;
  el("cpSearchBlock").style.display = "none";
  el("formCheckpoint").style.display = "block";
  el("cpTabs").style.display = "flex";
  switchCpTab("info");
  setTimeout(() => el("cp_name").focus(), 50);
}

function cpChangePlace() {
  document.getElementById("formCheckpoint").style.display = "none";
  document.getElementById("cpTabs").style.display = "none";
  document.getElementById("cpSearchBlock").style.display = "block";
  const si = document.getElementById("searchPlaceInput");
  if (si) si.focus();
}

// Compteur de l'onglet « Programme & frais » + validation du formulaire d'étape
document.addEventListener("DOMContentLoaded", () => {
  const cpContainer = document.getElementById("cpExpensesContainer");
  const cpForm = document.getElementById("formCheckpoint");
  if (!cpContainer || !cpForm) return;

  const cpToast = (msg) => {
    if (typeof showToast === "function") showToast(msg, "error");
    else alert(msg);
  };
  const refreshCpCount = () => {
    const n = cpContainer.querySelectorAll(".hol-form-row").length;
    const badge = document.getElementById("cpProgCount");
    badge.textContent = n;
    badge.style.display = n ? "inline-block" : "none";
    document.getElementById("cpExpensesEmpty").style.display = n
      ? "none"
      : "block";
  };
  new MutationObserver(refreshCpCount).observe(cpContainer, { childList: true });
  refreshCpCount();

  cpForm.addEventListener("keydown", (e) => {
    // Entrée dans un champ texte ne doit pas soumettre par erreur
    if (
      e.key === "Enter" &&
      e.target.tagName === "INPUT" &&
      e.target.type !== "submit" &&
      e.target.type !== "checkbox"
    )
      e.preventDefault();
  });
  cpForm.addEventListener("submit", (e) => {
    if (cpForm.querySelector('input[name="action_delete"]')) return;
    const lat = document.getElementById("cp_lat").value;
    const lng = document.getElementById("cp_lng").value;
    const name = document.getElementById("cp_name").value.trim();
    if (!lat || !lng) {
      e.preventDefault();
      cpToast(tr("hol_step_toast_place"));
      cpChangePlace();
      return;
    }
    if (!name) {
      e.preventDefault();
      switchCpTab("info");
      cpToast(tr("hol_step_toast_name"));
      document.getElementById("cp_name").focus();
      return;
    }
    const sd = document.getElementById("cp_start_date").value,
      ed = document.getElementById("cp_end_date").value;
    if (sd && ed && ed < sd) {
      e.preventDefault();
      switchCpTab("info");
      cpToast(tr("hol_step_toast_dates"));
      return;
    }
    // Retire les lignes de dépense totalement vides
    cpContainer.querySelectorAll(".hol-form-row").forEach((row) => {
      const n = row.querySelector('input[name="items[name][]"]').value.trim();
      const a = row.querySelector('input[name="items[amount][]"]').value.trim();
      if (!n && !a) row.remove();
    });
  });
});

function addCpExpenseLine(
  category = "accommodation",
  name = "",
  amount = "",
  isPaid = 0,
  notes = "",
  itemId = "",
  itemDate = "",
  itemTime = "",
  itemDur = 1,
  expenseContext = "local",
  itemLat = "",
  itemLng = "",
) {
  const container = document.getElementById("cpExpensesContainer");
  if (!container) return; // Sécurité si l'élément n'existe pas dans le DOM (ex: page liste)

  const div = document.createElement("div");
  div.className = "hol-form-row";
  const isChecked = isPaid == 1 ? "checked" : "";

  const pinBtnStyle =
    itemLat && itemLng
      ? "background:var(--success);color:white;border-color:var(--success);"
      : "";

  div.innerHTML = `
        <div class="hol-form-inner">
            <select name="items[cat][]" class="pf-input hol-form-select">
                <option value="accommodation" ${category === "accommodation" ? "selected" : ""}>🏨</option>
                <option value="transport" ${category === "transport" ? "selected" : ""}>🚗</option>
                <option value="activity" ${category === "activity" ? "selected" : ""}>🎫</option>
            </select>
            <input type="hidden" name="items[context][]" value="${holEsc(expenseContext)}">
            <input type="text" name="items[name][]" class="pf-input hol-form-text" placeholder="${holEsc(tr("hdl_js_ph_expense_name"))}" value="${holEsc(name)}">
            
            <button type="button" class="btn-icon-action" style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:1px solid var(--border-light);border-radius:6px;${pinBtnStyle}" onclick="toggleItemSearch(this)" title="Adresse précise">📍</button>

            <input type="number" step="0.01" name="items[amount][]" class="pf-input hol-form-number" placeholder="0.00" value="${holEsc(amount)}">
            
            <label class="hol-form-paid-label" title="${tr("hdl_paid")}">
                <input type="checkbox" ${isChecked} onchange="this.nextElementSibling.value = this.checked ? 1 : 0">
                <input type="hidden" name="items[paid][]" value="${isPaid}">
                <span class="hol-form-paid-text">${tr("hdl_paid")}</span>
            </label>
          <button type="button" class="btn-icon-action delete btn-remove-expense" onclick="this.parentElement.parentElement.remove()" title="${tr("btn_delete")}">🗑️</button>
        </div>
        
        <div class="hol-item-search-box" style="display:none; padding: 10px; background: var(--bg-subtle); border-radius: 8px; margin-top: 6px; width: 100%;">
            <div style="display:flex; gap:10px;">
                <input type="text" class="pf-input item-search-input" placeholder="Chercher une adresse..." onkeypress="if(event.key === 'Enter') { searchItemPlace(this); return false; }">
                <button type="button" class="pf-btn btn-secondary" onclick="searchItemPlace(this)">🔍</button>
            </div>
            <div class="item-search-results" style="margin-top:10px; max-height:150px; overflow-y:auto;"></div>
        </div>

        <div class="hol-form-subrow">
            <input type="text" name="items[notes][]" class="pf-input hol-form-notes-input hol-form-notes-full" placeholder="${holEsc(tr("hdl_ph_notes"))}" value="${holEsc(notes)}">
        </div>
        <input type="hidden" name="items[id][]" value="${itemId}">
        <input type="hidden" name="items[date][]" value="${itemDate}">
        <input type="hidden" name="items[time][]" value="${itemTime}">
        <input type="hidden" name="items[duration][]" value="${itemDur}">
        <input type="hidden" name="items[lat][]" value="${itemLat}">
        <input type="hidden" name="items[lng][]" value="${itemLng}">
    `;
  container.appendChild(div);
}

function toggleItemSearch(btn) {
  const searchBox = btn
    .closest(".hol-form-row")
    .querySelector(".hol-item-search-box");
  searchBox.style.display =
    searchBox.style.display === "none" ? "block" : "none";
}

async function searchItemPlace(btn) {
  const container = btn.closest(".hol-item-search-box");
  const input = container.querySelector(".item-search-input");
  const resultsDiv = container.querySelector(".item-search-results");
  const q = input.value.trim();
  if (q.length < 3) return;

  resultsDiv.innerHTML = `<span style="color:#64748b; font-size:0.85rem;">Recherche en cours...</span>`;

  try {
    const data = await pachaFetch(
      "/modules/holidays/includes/api/geocode.php?limit=5&q=" +
        encodeURIComponent(q),
      { method: "GET" },
    );
    resultsDiv.innerHTML = "";
    if (data.error || !data.results || data.results.length === 0) {
      resultsDiv.innerHTML = `<span style="color:#ef4444; font-size:0.85rem;">Aucun résultat</span>`;
      return;
    }
    data.results.forEach((place) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pf-btn btn-secondary";
      b.style.textAlign = "left";
      b.style.padding = "8px";
      b.style.marginBottom = "4px";
      b.style.width = "100%";
      b.innerText = "📍 " + place.display_name;
      b.onclick = () =>
        selectItemPlace(container, place.lat, place.lng, place.display_name);
      resultsDiv.appendChild(b);
    });
  } catch (err) {
    resultsDiv.innerHTML = `<span style="color:#ef4444; font-size:0.85rem;">Erreur de connexion</span>`;
  }
}

function selectItemPlace(container, lat, lng, displayName) {
  const row = container.closest(".hol-form-row");
  row.querySelector('input[name="items[lat][]"]').value = lat;
  row.querySelector('input[name="items[lng][]"]').value = lng;

  const notesInput = row.querySelector('input[name="items[notes][]"]');
  if (notesInput.value === "") {
    notesInput.value = displayName;
  }

  container.style.display = "none";
  const pinBtn = row.querySelector('button[title="Adresse précise"]');
  if (pinBtn) {
    pinBtn.style.background = "var(--success)";
    pinBtn.style.color = "white";
    pinBtn.style.borderColor = "var(--success)";
  }
}

function deleteCheckpoint() {
  if (!confirm(tr("hdl_js_confirm_del_step"))) return;
  const form = document.getElementById("formCheckpoint");
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "action_delete";
  input.value = "1";
  form.appendChild(input);
  form.submit();
}

// ============================================================================
// 6. REORDONNANCEMENT DES ÉTAPES (DRAG & DROP PC + MOBILE)
// ============================================================================
function saveCheckpointOrder() {
  // Chaque étape est repérée par sa position d'origine (data-sort), pas par son nom
  const order = [...document.querySelectorAll(".hol-checkpoint-draggable")].map(
    (el) => parseInt(el.getAttribute("data-sort"), 10),
  );
  // Rien n'a bougé : pas d'enregistrement ni de rechargement
  if (order.every((v, i) => i === 0 || v > order[i - 1])) return;
  const holidayId = document.querySelector('input[name="holiday_id"]').value;

  const formData = new FormData();
  formData.append("holiday_id", holidayId);
  formData.append("order", JSON.stringify(order));

  pachaFetch("/modules/holidays/includes/api/reorder_checkpoints.php", {
    method: "POST",
    body: formData,
  })
    .then((res) => {
      if (res && res.success === false && typeof showToast === "function")
        showToast(res.error || tr("error_occured"), "error");
      window.location.reload();
    })
    .catch(() => window.location.reload());
}

function moveStepMobile(btn, direction) {
  const item = btn.closest(".hol-checkpoint-draggable");
  const container = item.parentElement;

  if (
    direction === -1 &&
    item.previousElementSibling &&
    item.previousElementSibling.classList.contains("hol-checkpoint-draggable")
  ) {
    container.insertBefore(item, item.previousElementSibling);
    saveCheckpointOrder();
  } else if (
    direction === 1 &&
    item.nextElementSibling &&
    item.nextElementSibling.classList.contains("hol-checkpoint-draggable")
  ) {
    container.insertBefore(item, item.nextElementSibling.nextElementSibling);
    saveCheckpointOrder();
  }
}

function initStepDragAndDrop() {
  const checkpoints = document.querySelectorAll(".hol-checkpoint-draggable");
  const container = checkpoints[0]?.parentElement;
  if (!container) return;

  const isMobile = window.innerWidth <= 768;
  let draggedItem = null;

  checkpoints.forEach((item) => {
    const clone = item.cloneNode(true);
    if (item.parentNode) item.parentNode.replaceChild(clone, item);
  });

  const freshCheckpoints = document.querySelectorAll(
    ".hol-checkpoint-draggable",
  );

  freshCheckpoints.forEach((item) => {
    if (isMobile) {
      item.removeAttribute("draggable");
      return;
    }

    item.addEventListener("dragstart", function (e) {
      draggedItem = this;
      setTimeout(() => (this.style.opacity = "0.4"), 0);
    });

    item.addEventListener("dragend", function () {
      setTimeout(() => {
        this.style.opacity = "1";
        draggedItem = null;
        saveCheckpointOrder();
      }, 0);
    });

    item.addEventListener("dragover", function (e) {
      e.preventDefault();
      const afterElement = getDragAfterElement(container, e.clientY);
      if (afterElement == null) {
        container.appendChild(draggedItem);
      } else {
        container.insertBefore(draggedItem, afterElement);
      }
    });
  });

  function getDragAfterElement(container, y) {
    const draggableElements = [
      ...container.querySelectorAll(
        '.hol-checkpoint-draggable:not([style*="opacity: 0.4"])',
      ),
    ];
    return draggableElements.reduce(
      (closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset)
          return { offset: offset, element: child };
        else return closest;
      },
      { offset: Number.NEGATIVE_INFINITY },
    ).element;
  }
}

document.addEventListener("DOMContentLoaded", initStepDragAndDrop);

// ============================================================================
// 7. MOTEUR DRAG & DROP DU PLANNING GLOBAL
// ============================================================================
window.PLANNING_ALL_UNPLACED = [];
window.CURRENT_PLANNING_FILTER_DATE = null;
window.PLANNING_ITEM_MAP = {};
window.CURRENT_DRAG_DURATION = 1;

function closePlanningModal() {
  const modal = document.getElementById("planningModal");
  if (modal) modal.style.display = "none";
  document.body.classList.remove("no-scroll");
}

function openGlobalPlanningModal() {
  const holidayDataJsonEl = document.getElementById("holidayDataJson");
  if (!holidayDataJsonEl) return;

  const holidayData = JSON.parse(holidayDataJsonEl.textContent).main;

  if (!holidayData.start_date || !holidayData.end_date) {
    showToast(tr("hdl_js_missing_global_dates"), "error");
    return;
  }

  document.getElementById("planningModalTitle").innerText =
    "📅 Planning Global : " + holidayData.title;
  const container = document.getElementById("planningContainer");

  selectedItemIdForMove = null;
  let allPlaced = [];
  window.PLANNING_ALL_UNPLACED = [];
  window.PLANNING_ITEM_MAP = {};

  const mapPoints = window.MAP_POINTS || [];
  mapPoints.forEach((step) => {
    let validItems = step.items.filter((it) => {
      if (it.name === "PF_TECHNICAL_POINT") return false;
      if (it.category === "transport" && it.expense_context !== "transit")
        return false;
      return true;
    });

    if (window.TRANSIT_DATA && window.TRANSIT_DATA[step.sort_order]) {
      let hasTransit = validItems.some(
        (it) => it.expense_context === "transit",
      );
      if (!hasTransit) {
        const tData = window.TRANSIT_DATA[step.sort_order];
        const h = Math.max(1, Math.round(tData.sec / 3600));
        validItems.push({
          id: "virtual-transit-" + step.sort_order,
          sort_order: step.sort_order,
          name: `Essence depuis ${tData.from}`,
          category: "transport",
          expense_context: "transit",
          duration: h,
          notes: `Trajet GPS (~${Math.round(tData.sec / 60)} min).`,
          is_virtual: true,
          amount: tData.cost,
        });
      }
    }

    validItems.forEach((it) => {
      it.step_start_date = step.step_start_date;
      it.step_end_date = step.step_end_date;
      it.step_location = step.location_name;
      it.sort_order = step.sort_order;

      const htmlId = it.is_virtual ? it.id : `drag-item-${it.id}`;
      window.PLANNING_ITEM_MAP[htmlId] = it;

      if (it.item_date && it.item_time) {
        allPlaced.push(it);
      } else {
        window.PLANNING_ALL_UNPLACED.push(it);
      }
    });
  });

  let datesToDisplay = [];
  let curr = new Date(holidayData.start_date);
  let endD = new Date(holidayData.end_date);
  while (curr <= endD) {
    datesToDisplay.push(curr.toISOString().split("T")[0]);
    curr.setDate(curr.getDate() + 1);
  }

  let html = `
        <style>
            #unmapped-pool .hol-drag-item {
                min-height: calc(40px + (min(var(--duration) - 1, 3) * 10px)) !important;
            }
            .hol-time-slots-container .hol-drag-item {
                min-height: calc(var(--duration) * 40px - 8px) !important;
            }
            .hol-time-slot.drag-over-duration {
                background: rgba(59, 130, 246, 0.15) !important;
                border-left: 3px solid var(--primary) !important;
            }
        </style>
        <div style="display: flex; width: 100%; height: 100%; gap: 15px;">
            <div class="hol-unmapped-zone" style="width: 280px; display: flex; flex-direction: column; background: var(--bg-subtle); border-radius: 8px; border: 1px solid var(--border-light); padding: 12px; flex-shrink: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-shrink: 0;">
                    <div class="hol-unmapped-title" style="margin:0; font-weight:700; color:var(--text-main);">📥 ${tr("hdl_to_place")}</div>
                    <button onclick="filterPoolByDate(null)" class="pf-btn btn-secondary pf-btn-small" style="padding: 2px 8px; font-size: 0.75rem;">🔄 Tous</button>
                </div>
                <div id="unmapped-pool" style="flex: 1; overflow-y: auto; padding-right: 5px; display: flex; flex-direction: column; gap: 8px;"
                     ondragover="allowDrop(event)" ondrop="handleDropEvent(event, '', '')"
                     onclick="handleZoneTap(event, '', '')">
                </div>
            </div>

            <div class="hol-calendar-zone" id="calendarZoneContainer" style="cursor: grab; flex: 1; display: flex; overflow: auto; gap: 12px; padding: 4px 4px 10px 4px; margin-top: -4px; align-items: flex-start;">
    `;

  datesToDisplay.forEach((dateStr) => {
    const dObj = new Date(dateStr);
    const dayName = dObj.toLocaleDateString(currentLang, { weekday: "short" });
    const dayNum = dObj.toLocaleDateString(currentLang, {
      day: "numeric",
      month: "short",
    });

    let unplacedForDay = window.PLANNING_ALL_UNPLACED.filter((it) =>
      isDateInStep(dateStr, it.step_start_date, it.step_end_date),
    );

    let badgeHtml = `<span class="pf-badge" id="badge-${dateStr}" style="display: ${unplacedForDay.length > 0 ? "inline-block" : "none"}; background: var(--danger); color: white; border-radius: 12px; padding: 3px 8px; font-size: 0.75rem; font-weight: bold; cursor: pointer; box-shadow: 0 2px 4px rgba(0,0,0,0.15); transition: transform 0.2s;" onclick="filterPoolByDate('${dateStr}')">${unplacedForDay.length}</span>`;

    html += `
            <div class="hol-day-column" id="col-${dateStr}" style="width: 240px; flex-shrink: 0; display: flex; flex-direction: column; background: var(--bg-panel); border: 1px solid var(--border-light); border-radius: 8px;">
                <div class="hol-calendar-day-header" style="position: sticky; top: 0; z-index: 20; text-align: center; padding: 12px 12px 8px 12px; background: var(--bg-page); border-bottom: 1px solid var(--border-light); border-radius: 8px 8px 0 0;">
                    <div style="position: absolute; top: 10px; right: 10px;">${badgeHtml}</div>
                    <div class="hol-cal-weekday" style="text-transform: uppercase; font-size: 0.75rem; color: var(--text-muted); font-weight: 700; letter-spacing: 0.05em; line-height: 1.4; margin-bottom: 2px;">${dayName}</div>
                    <div class="hol-cal-date" style="font-size: 1.2rem; font-weight: 800; color: var(--text-main); line-height: 1.2;">${dayNum}</div>
                    <div id="plan-weather-${dateStr}" style="margin-top: 5px; display: flex; justify-content: center; min-height: 22px;"></div>
                </div>
                <div class="hol-time-slots-container" style="flex: 1; overflow: visible; padding-top: 12px;">
        `;

    for (let h = 6; h <= 23; h++) {
      let hourStr = h.toString().padStart(2, "0") + ":00";
      html += `
                <div class="hol-time-slot" data-date="${dateStr}" data-time="${hourStr}"
                     style="min-height: 40px; border-bottom: 1px dashed var(--border-light); position: relative; padding: 6px; display: flex; flex-direction: column; gap: 4px;"
                     ondragover="allowDrop(event)" ondragenter="dragEnter(event)" ondragleave="dragLeave(event)"
                     ondrop="handleDropEvent(event, '${dateStr}', '${hourStr}')"
                     onclick="handleZoneTap(event, '${dateStr}', '${hourStr}')">
                    <span class="hol-slot-label" style="position: absolute; top: -8px; left: 4px; font-size: 0.65rem; color: var(--text-muted); background: var(--bg-panel); padding: 0 4px;">${hourStr}</span>
                </div>
            `;
    }
    html += `</div></div>`;
  });

  html += `</div></div>`;
  container.innerHTML = html;

  allPlaced.forEach((it) => {
    if (datesToDisplay.includes(it.item_date)) {
      const hourPrefix = it.item_time.substring(0, 2) + ":00";
      const targetSlot = container.querySelector(
        `.hol-time-slot[data-date="${it.item_date}"][data-time="${hourPrefix}"]`,
      );
      if (targetSlot)
        targetSlot.insertAdjacentHTML("beforeend", buildDragItemHtml(it));
    }
  });

  datesToDisplay.forEach((dateStr) => {
    let activeStep = mapPoints.find((step) =>
      isDateInStep(dateStr, step.step_start_date, step.step_end_date),
    );
    if (activeStep && activeStep.lat && activeStep.lng) {
      loadWeatherForPlanning(activeStep.lat, activeStep.lng, dateStr);
    }
  });

  document.getElementById("planningModal").style.display = "flex";
  document.body.classList.add("no-scroll");

  let todayStr = new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'});
  let defaultFocusDate =
    todayStr >= holidayData.start_date && todayStr <= holidayData.end_date
      ? todayStr
      : holidayData.start_date;

  filterPoolByDate(defaultFocusDate);

  setTimeout(() => {
    const activeCol = document.getElementById("col-" + defaultFocusDate);
    if (activeCol) {
      document.getElementById("calendarZoneContainer").scrollTo({
        left: activeCol.offsetLeft - 300,
        behavior: "smooth",
      });
    }
  }, 200);

  const slider = document.getElementById("calendarZoneContainer");
  let isDown = false;
  let startX, startY, scrollLeft, scrollTop;

  slider.addEventListener("mousedown", (e) => {
    if (e.target.closest(".hol-drag-item") || e.target.closest("button"))
      return;
    isDown = true;
    slider.style.cursor = "grabbing";
    startX = e.pageX - slider.offsetLeft;
    startY = e.pageY - slider.offsetTop;
    scrollLeft = slider.scrollLeft;
    scrollTop = slider.scrollTop;
  });
  slider.addEventListener("mouseleave", () => {
    isDown = false;
    slider.style.cursor = "grab";
  });
  slider.addEventListener("mouseup", () => {
    isDown = false;
    slider.style.cursor = "grab";
  });
  slider.addEventListener("mousemove", (e) => {
    if (!isDown) return;
    e.preventDefault();
    const x = e.pageX - slider.offsetLeft;
    const y = e.pageY - slider.offsetTop;
    const walkX = (x - startX) * 1.5;
    const walkY = (y - startY) * 1.5;
    slider.scrollLeft = scrollLeft - walkX;
    slider.scrollTop = scrollTop - walkY;
  });
}

function isDateInStep(targetDate, stepStart, stepEnd) {
  if (!stepStart && !stepEnd) return false;

  const start = stepStart || stepEnd;
  const end = stepEnd || stepStart;

  return targetDate >= start && targetDate <= end;
}

function filterPoolByDate(dateStr) {
  window.CURRENT_PLANNING_FILTER_DATE = dateStr;
  const pool = document.getElementById("unmapped-pool");
  if (!pool) return;
  pool.innerHTML = "";

  let poolItemsHtml = "";
  let count = 0;

  Object.values(window.PLANNING_ITEM_MAP).forEach((it) => {
    const htmlId = it.is_virtual ? it.id : `drag-item-${it.id}`;
    const isPlaced = document.querySelector(`.hol-time-slot #${htmlId}`);

    if (!isPlaced) {
      if (
        !dateStr ||
        isDateInStep(dateStr, it.step_start_date, it.step_end_date)
      ) {
        poolItemsHtml += buildDragItemHtml(it);
        count++;
      }
    }
  });

  if (count === 0) {
    pool.innerHTML = `<div style="text-align:center; margin-top:30px; color:var(--text-muted);"><span style="font-size:2rem;">🎉</span><br><br>Rien à placer${dateStr ? " pour cette journée" : ""}.</div>`;
  } else {
    pool.innerHTML = poolItemsHtml;
  }
}

function recalcAllBadges() {
  const pool = document.getElementById("unmapped-pool");
  if (!pool) return;
  const unmappedIds = Array.from(pool.children).map((el) => el.id);

  document.querySelectorAll(".hol-day-column").forEach((col) => {
    const dateStr = col.id.replace("col-", "");
    const badge = document.getElementById("badge-" + dateStr);
    if (!badge) return;

    let dayCount = 0;
    unmappedIds.forEach((htmlId) => {
      const it = window.PLANNING_ITEM_MAP[htmlId];
      if (it && isDateInStep(dateStr, it.step_start_date, it.step_end_date))
        dayCount++;
    });

    badge.innerText = dayCount;
    badge.style.display = dayCount > 0 ? "inline-block" : "none";
  });
}

function buildDragItemHtml(it) {
  let icon = "🏷️";
  let catClass = "cat-activity";

  if (it.category === "accommodation") {
    icon = "🏨";
    catClass = "cat-accommodation";
  } else if (it.category === "transport") {
    icon = "🚗";
    catClass = "cat-transport";
  } else if (it.category === "food") {
    icon = "🍽️";
  } else if (it.category === "visit_free") {
    icon = "🏞️";
  } else if (it.category === "activity") {
    icon = "🎫";
  } else if (it.category === "other") {
    icon = "🛍️";
  }

  const dur = it.duration || 1;
  const noteHtml = it.notes
    ? `<div class="hol-drag-note" style="font-size:0.7rem; color:var(--text-muted); line-height:1.2; margin-top:4px;">${it.notes}</div>`
    : "";
  const isVirtual = it.is_virtual === true;
  const isTransit = it.expense_context === "transit";

  const durControls = `<button class="hol-dur-btn" style="border:none;background:transparent;cursor:pointer;font-weight:bold;padding:0 4px;" onclick="changeDuration(event, '${it.id}', -1)">-</button>
                         <span class="hol-dur-text" id="dur-text-${it.id}" style="font-size:0.75rem;font-weight:bold;">${dur}h</span>
                         <button class="hol-dur-btn" style="border:none;background:transparent;cursor:pointer;font-weight:bold;padding:0 4px;" onclick="changeDuration(event, '${it.id}', 1)">+</button>`;

  const bgStyle =
    isVirtual || isTransit
      ? "background: repeating-linear-gradient(45deg, var(--bg-page), var(--bg-page) 10px, rgba(59, 130, 246, 0.05) 10px, rgba(59, 130, 246, 0.05) 20px); border: 2px dashed var(--primary);"
      : "background: var(--bg-panel); border: 1px solid var(--border-strong);";

  const visualName = isTransit ? `🛣️ Trajet & Essence` : `${icon} ${it.name}`;
  const isMobile = window.innerWidth <= 768;
  const dragAttr = isMobile ? "" : 'draggable="true"';
  const htmlId = isVirtual ? it.id : `drag-item-${it.id}`;

  let locHintHtml = "";
  if (!it.item_date) {
    const datesStr =
      it.step_start_date &&
      it.step_end_date &&
      it.step_start_date !== it.step_end_date
        ? ` <span style="color:var(--text-muted); text-transform:none;">(${new Date(it.step_start_date).toLocaleDateString(currentLang, { day: "2-digit", month: "2-digit" })} > ${new Date(it.step_end_date).toLocaleDateString(currentLang, { day: "2-digit", month: "2-digit" })})</span>`
        : it.step_start_date
          ? ` <span style="color:var(--text-muted); text-transform:none;">(${new Date(it.step_start_date).toLocaleDateString(currentLang, { day: "2-digit", month: "2-digit" })})</span>`
          : "";

    locHintHtml = it.step_location
      ? `<div style="font-size:0.65rem; color:var(--primary); font-weight:800; margin-bottom:4px; text-transform:uppercase;">📍 ${it.step_location}${datesStr}</div>`
      : "";
  }

  return `
        <div class="hol-drag-item ${catClass}" ${dragAttr}
             id="${htmlId}" data-id="${it.id}" data-virtual="${isVirtual}" data-sort="${it.sort_order}"
             style="--duration: ${dur}; flex-shrink: 0; ${bgStyle} padding: 8px 10px; border-radius: 6px; cursor: grab; box-shadow: 0 2px 4px rgba(0,0,0,0.05); transition: transform 0.2s; z-index: 10;"
             ondragstart="dragStart(event)" ondragend="dragEnd(event)" onclick="handleItemTap(event, '${htmlId}')">
            ${locHintHtml}
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap;">
                <div class="hol-drag-title" style="flex:1; min-width: 110px; font-size: 0.85rem; font-weight: 700; color: var(--text-main); line-height:1.2;">${visualName}</div>
                
                <div style="display:flex; align-items:center; flex-shrink: 0; margin-left: auto;">
                    <div class="hol-item-duration-controls" style="display:flex; align-items:center; background:var(--bg-subtle); border-radius:4px; border:1px solid var(--border-light);">
                        ${durControls}
                    </div>
                    <button type="button" class="hol-unplace-btn" onclick="unplaceItem(event, '${htmlId}')" title="Retirer du planning">↩️</button>
                </div>
            </div>
            ${noteHtml}
        </div>
    `;
}

function unplaceItem(e, htmlId) {
  e.stopPropagation();
  handleDropLogic(htmlId, "", "");
}

function changeDuration(e, itemId, delta) {
  e.stopPropagation();
  const itemEl =
    document.getElementById("drag-item-" + itemId) ||
    document.getElementById(itemId);
  if (!itemEl) return;

  let currentDur = parseInt(itemEl.style.getPropertyValue("--duration")) || 1;
  let newDur = currentDur + delta;
  if (newDur < 1) newDur = 1;
  if (newDur > 12) newDur = 12;

  itemEl.style.setProperty("--duration", newDur);
  document.getElementById(`dur-text-${itemId}`).innerText = newDur + "h";

  if (itemEl.getAttribute("data-virtual") === "true") {
    const it = window.PLANNING_ITEM_MAP[itemEl.id];
    if (it) it.duration = newDur;
    return;
  }

  updateItemMemory(itemId, { duration: newDur });

  const formData = new FormData();
  formData.append("action", "update_item_duration");
  formData.append("item_id", itemId);
  formData.append("duration", newDur);
  fetch("/modules/holidays/includes/api/save_checkpoint.php", {
    method: "POST",
    body: formData,
  });
}

function handleItemTap(e, htmlId) {
  e.stopPropagation();
  document
    .querySelectorAll(".hol-drag-item")
    .forEach((el) => el.classList.remove("selected-for-move"));
  if (selectedItemIdForMove === htmlId) {
    selectedItemIdForMove = null;
  } else {
    selectedItemIdForMove = htmlId;
    const el = document.getElementById(htmlId);
    if (el) el.classList.add("selected-for-move");
  }
}

function handleZoneTap(e, dateStr, timeStr) {
  if (selectedItemIdForMove) {
    const itemEl = document.getElementById(selectedItemIdForMove);
    if (itemEl) {
      const targetZone = e.currentTarget;
      if (targetZone.id === "unmapped-pool") {
        handleDropLogic(selectedItemIdForMove, "", "");
      } else {
        targetZone.appendChild(itemEl);
        handleDropLogic(selectedItemIdForMove, dateStr, timeStr);
      }
    }
    selectedItemIdForMove = null;
    document
      .querySelectorAll(".hol-drag-item")
      .forEach((el) => el.classList.remove("selected-for-move"));
  }
}

function dragStart(e) {
  e.dataTransfer.setData("text/plain", e.target.id);
  e.dataTransfer.effectAllowed = "move";
  window.CURRENT_DRAG_DURATION =
    parseInt(e.target.style.getPropertyValue("--duration")) || 1;
}

function dragEnd(e) {
  window.CURRENT_DRAG_DURATION = 1;
  document
    .querySelectorAll(".hol-time-slot")
    .forEach((s) => s.classList.remove("drag-over-duration"));
}

function allowDrop(e) {
  e.preventDefault();
}

function dragEnter(e) {
  e.preventDefault();
  let slot = e.target.closest(".hol-time-slot");
  if (slot) {
    document
      .querySelectorAll(".hol-time-slot")
      .forEach((s) => s.classList.remove("drag-over-duration"));

    let dur = window.CURRENT_DRAG_DURATION || 1;
    let currentSlot = slot;
    for (let i = 0; i < dur; i++) {
      if (currentSlot) {
        currentSlot.classList.add("drag-over-duration");
        currentSlot = currentSlot.nextElementSibling;
      }
    }
  }
}

function dragLeave(e) {}

function handleDropEvent(e, dateStr, timeStr) {
  e.preventDefault();
  document
    .querySelectorAll(".hol-time-slot")
    .forEach((s) => s.classList.remove("drag-over-duration"));

  const idStr = e.dataTransfer.getData("text/plain");
  const itemEl = document.getElementById(idStr);
  const dropZone =
    e.target.closest(".hol-time-slot") ||
    document.getElementById("unmapped-pool");

  if (itemEl && dropZone) {
    if (dropZone.id === "unmapped-pool") {
      handleDropLogic(idStr, "", "");
    } else {
      dropZone.appendChild(itemEl);
      handleDropLogic(idStr, dateStr, timeStr);
    }
  }
}

function handleDropLogic(htmlId, dateStr, timeStr) {
  const itemEl = document.getElementById(htmlId);
  if (!itemEl) return;

  const isVirtual = itemEl.getAttribute("data-virtual") === "true";
  const holidayId = document.querySelector('input[name="holiday_id"]').value;
  const sortOrder = itemEl.getAttribute("data-sort");
  const dur = parseInt(itemEl.style.getPropertyValue("--duration")) || 1;
  const realId = itemEl.getAttribute("data-id");

  if (dateStr === "" || timeStr === "") {
    if (!isVirtual) {
      updateItemMemory(realId, { item_date: null, item_time: null });
      const fd = new FormData();
      fd.append("action", "update_item_datetime");
      fd.append("item_id", realId);
      fd.append("item_date", "");
      fd.append("item_time", "");

      fetch("/modules/holidays/includes/api/save_checkpoint.php", {
        method: "POST",
        body: fd,
      }).then(() => {
        if (typeof showToast === "function")
          showToast("📍 Élément remis en attente", "success");
      });
    }

    itemEl.remove();

    filterPoolByDate(window.CURRENT_PLANNING_FILTER_DATE);
    recalcAllBadges();
    window.PLANNING_MODIFIED = true;
    return;
  }

  if (isVirtual) {
    const tData = window.TRANSIT_DATA[sortOrder];
    const fd = new FormData();
    fd.append("action", "add_single_item");
    fd.append("holiday_id", holidayId);
    fd.append("sort_order", sortOrder);
    fd.append("category", "transport");
    fd.append("context", "transit");
    fd.append("expense_context", "transit");
    fd.append("name", `Essence depuis ${tData.from}`);
    fd.append("amount", tData.cost);
    fd.append("duration", dur);
    fd.append("item_date", dateStr);
    fd.append("item_time", timeStr);
    fd.append("ajax", "1");

    itemEl.setAttribute("data-virtual", "false");

    fetch("/modules/holidays/includes/api/save_checkpoint.php", {
      method: "POST",
      body: fd,
    })
      .then((res) => res.json())
      .then(async (data) => {
        if (data && data.id) {
          itemEl.id = `drag-item-${data.id}`;
          itemEl.setAttribute("data-id", data.id);

          const fdDate = new FormData();
          fdDate.append("action", "update_item_datetime");
          fdDate.append("item_id", data.id);
          fdDate.append("item_date", dateStr);
          fdDate.append("item_time", timeStr);
          await fetch("/modules/holidays/includes/api/save_checkpoint.php", {
            method: "POST",
            body: fdDate,
          });

          window.PLANNING_ITEM_MAP[itemEl.id] = {
            id: data.id,
            step_start_date: dateStr,
            step_end_date: dateStr,
            expense_context: "transit",
            category: "transport",
            is_virtual: false,
          };

          const mapPoints = window.MAP_POINTS || [];
          const stepObj = mapPoints.find((s) => s.sort_order == sortOrder);
          if (stepObj) {
            stepObj.items.push({
              id: data.id,
              category: "transport",
              name: `Essence depuis ${tData.from}`,
              amount: tData.cost,
              expense_context: "transit",
              duration: dur,
              item_date: dateStr,
              item_time: timeStr,
            });
          }

          if (typeof showToast === "function")
            showToast("🚗 Trajet généré et sauvegardé !", "success");
          itemEl.style.transition = "box-shadow 0.3s ease";
          itemEl.style.boxShadow = "0 0 0 3px var(--success)";
          setTimeout(() => (itemEl.style.boxShadow = ""), 1500);
        } else {
          window.location.reload();
        }
      })
      .catch(() => window.location.reload());
  } else {
    updateItemMemory(realId, { item_date: dateStr, item_time: timeStr });
    const fd = new FormData();
    fd.append("action", "update_item_datetime");
    fd.append("item_id", realId);
    fd.append("item_date", dateStr);
    fd.append("item_time", timeStr);

    fetch("/modules/holidays/includes/api/save_checkpoint.php", {
      method: "POST",
      body: fd,
    })
      .then(() => {
        if (typeof showToast === "function")
          showToast("📅 Activité planifiée !", "success");
        itemEl.style.transition = "box-shadow 0.3s ease";
        itemEl.style.boxShadow = "0 0 0 3px var(--success)";
        setTimeout(() => (itemEl.style.boxShadow = ""), 1500);
      })
      .catch(() => {
        if (typeof showToast === "function")
          showToast("❌ Erreur de sauvegarde", "error");
      });
  }

  recalcAllBadges();
  silentlyRefreshSteps();
}

function updateItemMemory(itemId, changes) {
  const mapPoints = window.MAP_POINTS || [];
  mapPoints.forEach((step) => {
    let item = step.items.find((i) => i.id == itemId);
    if (item) Object.assign(item, changes);
  });
}

/**
 * Rafraîchit uniquement le conteneur des étapes sans recharger toute la page
 */
async function silentlyRefreshSteps() {
  try {
    const res = await fetch(window.location.href);
    const html = await res.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const getTargetContainer = (documentObj) =>
      Array.from(documentObj.querySelectorAll(".hol-panel-body")).find(
        (el) =>
          el.querySelector(".hol-checkpoint") ||
          el.innerHTML.toLowerCase().includes("aucune étape") ||
          el.innerHTML.toLowerCase().includes("cap etapa"),
      );

    const currentContainer = getTargetContainer(document);
    const newContainer = getTargetContainer(doc);

    if (currentContainer && newContainer) {
      currentContainer.style.opacity = "0.5";

      setTimeout(() => {
        currentContainer.innerHTML = newContainer.innerHTML;
        currentContainer.style.opacity = "1";

        const globalFuel = document.getElementById("global_fuel_cost");
        const newGlobalFuel = doc.getElementById("global_fuel_cost");
        if (globalFuel && newGlobalFuel)
          globalFuel.innerHTML = newGlobalFuel.innerHTML;

        initStepDragAndDrop();
      }, 150);
    } else {
      window.location.reload();
    }
  } catch (e) {
    console.error("Erreur lors du rafraîchissement silencieux", e);
  }
}

// ============================================================================
// MÉTÉO SPÉCIFIQUE AU HEADER DU PLANNING
// ============================================================================
async function loadWeatherForPlanning(lat, lng, dateStr) {
  const container = document.getElementById(`plan-weather-${dateStr}`);
  if (!container || !lat || !lng) return;

  try {
    const resp = await fetch(
      `/modules/holidays/includes/api/get_weather.php?lat=${lat}&lng=${lng}&date=${dateStr}`,
    );
    const res = await resp.json();

    if (res.success) {
      const info = getWeatherInfo(res.data.code);
      const approxSymbol = res.data.is_historical ? "~" : "";

      container.innerHTML = `
        <div class="pf-weather-badge" style="font-size: 0.65rem; padding: 2px 6px; ${res.data.is_historical ? "opacity: 0.8;" : ""}" title="${info.label}">
          <span class="pf-weather-icon">${info.icon}</span>
          <span>${approxSymbol}${Math.round(res.data.temp_min)}° / ${Math.round(res.data.temp_max)}°C</span>
        </div>
      `;
    }
  } catch (e) {
    console.error("Erreur météo planning", e);
  }
}

// Gère l'affichage des dates dans la modale d'étape (Sécurisé)
const CP_TYPE_HINTS = {
  origin: "Point de départ du voyage : une seule date.",
  stop: "Étape classique, avec une date d'arrivée et de départ.",
  destination: "Fin du voyage : une seule date.",
};
function cpPickType(type) {
  const sel = document.getElementById("cp_step_type");
  sel.value = type;
  toggleStepDates(type);
}
function toggleStepDates(type) {
  document.querySelectorAll("#cpTypeSeg button").forEach((b) => {
    b.classList.toggle("active", b.dataset.type === type);
  });
  const hint = document.getElementById("cpTypeHint");
  if (hint) hint.textContent = CP_TYPE_HINTS[type] || "";
  const grpEnd = document.getElementById("grp_end_date");
  const lblStart = document.getElementById("lbl_start_date");

  if (type === "origin") {
    if (grpEnd) grpEnd.style.display = "none";
    if (lblStart) lblStart.innerText = "📅 Date de départ";
  } else if (type === "destination") {
    if (grpEnd) grpEnd.style.display = "none";
    if (lblStart) lblStart.innerText = "📅 Date d'arrivée";
  } else {
    if (grpEnd) grpEnd.style.display = "block";
    if (lblStart) lblStart.innerText = tr("hdl_label_arrival") || "Arrivée";
  }
}

// Ajout magique d'une dépense d'essence SÉCURISÉE et INSTANTANÉE
async function addQuickTransitExpense(
  holidayId,
  sortOrder,
  amount,
  description,
  btnElement,
  durationSec = 3600,
) {
  if (
    !confirm(
      `Ajouter une dépense de carburant de ${amount}€ pour cette étape ?`,
    )
  )
    return;

  const parentContainer = btnElement.parentElement;
  if (parentContainer) {
    parentContainer.innerHTML = `<span style="color:var(--success); font-weight:bold; margin-left: 5px;">✓ Ajouté</span>`;
  }

  const totalTransitEl = document.querySelector(".hol-summary-value strong");
  if (totalTransitEl) {
    const currentTotal =
      parseFloat(totalTransitEl.innerText.replace(" €", "").replace(" ", "")) ||
      0;
    totalTransitEl.innerText = Math.round(currentTotal + amount) + " €";
  }

  const fd = new FormData();
  fd.append("action", "add_single_item");
  fd.append("holiday_id", holidayId);
  fd.append("sort_order", sortOrder);
  fd.append("category", "transport");
  fd.append("name", description);
  fd.append("amount", amount);
  fd.append("context", "transit");
  fd.append("expense_context", "transit");
  fd.append("duration", Math.max(1, Math.round(durationSec / 3600)));

  try {
    const data = await pachaFetch(
      "/modules/holidays/includes/api/save_checkpoint.php",
      { method: "POST", body: fd },
    );
    if (!data.success)
      showToast((tr("error_occured") || "Erreur : ") + data.error, "error");
  } catch (err) {
    console.error(err);
  }
}

// Permet de modifier le prix du carburant à la volée
function updateFuelPrice() {
  const currentPrice = window.FUEL_PRICE || 1.85;
  let newPrice = prompt(
    "Définit le prix du carburant estimé (€/L) pour tes trajets :",
    currentPrice,
  );

  if (newPrice !== null) {
    newPrice = parseFloat(newPrice.replace(",", "."));
    if (!isNaN(newPrice) && newPrice > 0) {
      localStorage.setItem("holidays_fuel_price", newPrice);
      window.location.reload();
    } else {
      showToast(tr("hdl_invalid_price"), "error");
    }
  }
}

// Formatte les secondes en "XXhYY" ou "YYmin"
function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return "0min";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) {
    return `${h}h${m.toString().padStart(2, "0")}`;
  }
  return `${m}min`;
}

// Ouvre et ferme la modale des détails (L'œil)
function openTransitModal() {
  document.getElementById("transitModal").style.display = "flex";
  document.body.classList.add("no-scroll");
}

function closeTransitModal() {
  document.getElementById("transitModal").style.display = "none";
  document.body.classList.remove("no-scroll");
}

// ============================================================================
// CHOIX DE L'APPLICATION GPS (Google Maps, Waze, Apple Maps)
// ============================================================================
window.currentGpsTarget = { lat: 0, lng: 0 };

function openGpsModal(lat, lng) {
  window.currentGpsTarget = { lat: lat, lng: lng };
  document.getElementById("gpsModal").style.display = "flex";
  document.body.classList.add("no-scroll");
}

function closeGpsModal() {
  document.getElementById("gpsModal").style.display = "none";
  document.body.classList.remove("no-scroll");
}

function launchGpsApp(app) {
  const lat = window.currentGpsTarget.lat;
  const lng = window.currentGpsTarget.lng;
  let url = "";

  if (app === "waze") {
    url = `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
  } else if (app === "gmaps") {
    url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  } else if (app === "amaps") {
    url = `http://maps.apple.com/?daddr=${lat},${lng}`;
  }

  if (url !== "") {
    window.open(url, "_blank");
    closeGpsModal();
  }
}

// ============================================================================
// GESTION DU PORTE-DOCUMENTS (UPLOAD)
// ============================================================================
window.currentDocsStepId = null;
window.isUploadingDocs = window.isUploadingDocs || false;

async function openDocsModal(sortOrder) {
  window.currentDocsStepId = sortOrder;
  document.getElementById("docsModal").style.display = "flex";
  document.body.classList.add("no-scroll");
  document.getElementById("uploadStatus").innerHTML = "";

  const listContainer = document.getElementById("docsListContainer");
  listContainer.innerHTML =
    '<p style="text-align: center; font-size: 0.85rem; color: var(--text-muted);">⏳ Chargement des documents...</p>';

  const holidayId = document.querySelector('input[name="holiday_id"]').value;

  try {
    const data = await pachaFetch(
      `/modules/holidays/includes/api/get_attachments.php?holiday_id=${holidayId}&item_id=${sortOrder}`,
      { method: "GET" },
    );
    listContainer.innerHTML = "";

    if (data.success && data.files.length > 0) {
      data.files.forEach((f) => {
        const docHtml = `
                    <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px; background: var(--bg-page); border: 1px solid var(--border-light); border-radius: 6px; margin-bottom: 6px;">
                        <div style="display: flex; align-items: center; gap: 10px; overflow: hidden; cursor: pointer;" onclick="window.open('/modules/holidays/includes/api/file.php?id=${f.id}', '_blank')">
                            <span style="font-size: 1.2rem;">📄</span>
                            <span style="font-size: 0.9rem; color: var(--primary); font-weight: bold; white-space: nowrap; text-overflow: ellipsis; overflow: hidden;" title="Ouvrir ${holEsc(f.file_name)}">${holEsc(f.file_name)}</span>
                        </div>
                        <button type="button" onclick="deleteAttachment(${f.id}, this)" style="background: none; border: none; color: var(--danger); cursor: pointer; font-size: 1rem;" title="Supprimer">🗑️</button>
                    </div>
                `;
        listContainer.insertAdjacentHTML("beforeend", docHtml);
      });
    } else {
      listContainer.innerHTML =
        '<p style="text-align: center; font-size: 0.85rem; color: var(--text-muted); font-style: italic;">Aucun document pour cette étape.</p>';
    }
  } catch (err) {
    listContainer.innerHTML =
      '<p style="text-align: center; color: var(--danger);">Erreur lors du chargement.</p>';
  }
}

function closeDocsModal() {
  document.getElementById("docsModal").style.display = "none";
  document.body.classList.remove("no-scroll");
}

async function handleFileUpload(input) {
  if (window.isUploadingDocs) return;
  if (!input.files || input.files.length === 0) return;

  window.isUploadingDocs = true;

  const file = input.files[0];
  const holidayId = document.querySelector('input[name="holiday_id"]').value;
  const statusDiv = document.getElementById("uploadStatus");
  const listContainer = document.getElementById("docsListContainer");

  if (file.size > 10 * 1024 * 1024) {
    statusDiv.innerHTML =
      "<span style='color: var(--danger);'>Fichier trop lourd (10 Mo maximum).</span>";
    input.value = "";
    window.isUploadingDocs = false;
    return;
  }

  statusDiv.innerHTML =
    "<span style='color: var(--primary);'>⏳ Envoi en cours...</span>";

  const fd = new FormData();
  fd.append("holiday_id", holidayId);
  fd.append("item_id", window.currentDocsStepId);
  fd.append("file", file);

  try {
    const data = await pachaFetch(
      "/modules/holidays/includes/api/upload_attachment.php",
      { method: "POST", body: fd },
    );
    if (data.success) {
      statusDiv.innerHTML = `<span style='color: var(--success);'>✅ Sauvegardé !</span>`;
      const emptyMsg = listContainer.querySelector("p");
      if (emptyMsg) emptyMsg.remove();
      const docHtml = `
                <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px; background: var(--bg-page); border: 1px solid var(--border-light); border-radius: 6px; margin-bottom: 6px;">
                    <div style="display: flex; align-items: center; gap: 10px; overflow: hidden; cursor: pointer;" onclick="window.open('/modules/holidays/includes/api/file.php?id=${data.id}', '_blank')">
                        <span style="font-size: 1.2rem;">📄</span>
                        <span style="font-size: 0.9rem; color: var(--primary); font-weight: bold; white-space: nowrap; text-overflow: ellipsis; overflow: hidden;" title="${holEsc(data.file_name)}">${holEsc(data.file_name)}</span>
                    </div>
                    <button type="button" onclick="deleteAttachment(${data.id}, this)" style="background: none; border: none; color: var(--danger); cursor: pointer; font-size: 1rem;" title="Supprimer">🗑️</button>
                </div>
            `;
      listContainer.insertAdjacentHTML("beforeend", docHtml);
    } else {
      statusDiv.innerHTML = `<span style='color: var(--danger);'>❌ Erreur: ${data.error}</span>`;
    }
  } catch (err) {
    statusDiv.innerHTML =
      "<span style='color: var(--danger);'>❌ Erreur réseau.</span>";
  } finally {
    input.value = "";
    setTimeout(() => {
      window.isUploadingDocs = false;
    }, 500);
  }
}

async function deleteAttachment(fileId, btnElement) {
  if (!confirm("Voulez-vous vraiment supprimer ce document définitivement ?"))
    return;

  const holidayId = document.querySelector('input[name="holiday_id"]').value;
  const row = btnElement.closest('div[style*="border: 1px solid"]');
  row.style.opacity = "0.4";

  const fd = new FormData();
  fd.append("file_id", fileId);
  fd.append("holiday_id", holidayId);

  try {
    const data = await pachaFetch(
      "/modules/holidays/includes/api/delete_attachment.php",
      { method: "POST", body: fd },
    );
    if (data.success) {
      row.remove();
      const listContainer = document.getElementById("docsListContainer");
      if (listContainer.children.length === 0) {
        listContainer.innerHTML =
          '<p style="text-align: center; font-size: 0.85rem; color: var(--text-muted); font-style: italic;">Aucun document pour cette étape.</p>';
      }
    } else {
      showToast("Erreur : " + data.error, "error");
      row.style.opacity = "1";
    }
  } catch (err) {
    showToast(tr("hdl_js_network_error"), "error");
    row.style.opacity = "1";
  }
}

// ============================================================================
// GÉNÉRATION DU CARNET DE VOYAGE (PDF Côté Client)
// ============================================================================
window.generateTravelBook = function () {
  const element = document.getElementById("travelBookTemplate");
  const btn = document.querySelector('button[onclick="generateTravelBook()"]');

  if (!element) {
    showToast(tr("hdl_err_travel_book_missing"), "error");
    return;
  }

  const originalText = btn.innerHTML;
  btn.innerHTML = "⏳ Génération...";
  btn.disabled = true;

  const opt = {
    margin: 10,
    filename: "Carnet_de_Route.pdf",
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
    jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
  };

  const htmlString = `
        <div style="background-color: #ffffff; color: #000000; width: 100%;">
            ${element.outerHTML}
        </div>
    `;

  html2pdf()
    .set(opt)
    .from(htmlString)
    .save()
    .then(() => {
      btn.innerHTML = originalText;
      btn.disabled = false;
    })
    .catch((err) => {
      console.error("Erreur html2pdf:", err);
      btn.innerHTML = originalText;
      btn.disabled = false;
    });
};

// ============================================================================
// SAUVEGARDE DES NOTES GLOBALES DU VOYAGE (AJAX)
// ============================================================================
async function saveHolidayGlobalNote(holidayId) {
  const btn = document.getElementById("btnSaveHolidayNote");
  const textarea = document.getElementById("holidayGlobalNotes");
  if (!textarea || !btn) return;

  const originalText = btn.innerHTML;
  btn.innerHTML = "⏳...";
  btn.disabled = true;

  const fd = new FormData();
  fd.append("action", "update_holiday_note");
  fd.append("holiday_id", holidayId);
  fd.append("notes", textarea.value);

  try {
    const res = await pachaFetch(
      "/modules/holidays/includes/api/save_checkpoint.php",
      {
        method: "POST",
        body: fd,
      },
    );

    if (res.success) {
      if (typeof showToast === "function")
        showToast(
          window.I18N["bud_prev_saved"] || "Notes sauvegardées !",
          "success",
        );
    } else {
      if (typeof showToast === "function")
        showToast(res.error || "Erreur lors de la sauvegarde", "error");
    }
  } catch (e) {
    if (typeof showToast === "function") showToast("Erreur réseau.", "error");
  } finally {
    btn.innerHTML = originalText;
    btn.disabled = false;
  }
}

// ============================================================================
// SOUMISSION AJAX DU FORMULAIRE "MODIFIER LES BASES"
// ============================================================================
document.addEventListener("DOMContentLoaded", () => {
  const holidayForm = document.getElementById("holidayForm");
  if (holidayForm) {
    holidayForm.addEventListener("submit", async function (e) {
      if (this.querySelector('input[name="action_delete"]')) return;

      e.preventDefault();
      const submitBtn = this.querySelector('button[type="submit"]');
      const originalText = submitBtn.innerHTML;
      submitBtn.innerHTML = "⏳...";
      submitBtn.disabled = true;

      const fd = new FormData(this);
      const actionUrl =
        this.getAttribute("action") ||
        "/modules/holidays/includes/api/save_holiday.php";

      try {
        const response = await fetch(actionUrl, {
          method: "POST",
          body: fd,
          headers: { "X-Requested-With": "XMLHttpRequest" },
        });

        window.location.reload();
      } catch (err) {
        console.error(err);
        if (typeof showToast === "function")
          showToast("Erreur lors de la sauvegarde", "error");
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
      }
    });
  }
});

// ============================================================================
// DÉPENSES : « PAYÉ » EN UN CLIC + DÉPENSES GÉNÉRALES (HORS ÉTAPE)
// ============================================================================
const HOL_ITEM_API = "/modules/holidays/includes/api/save_item.php";

function holTripId() {
  const inp = document.querySelector('input[name="holiday_id"]');
  return inp ? inp.value : "";
}

// Recharge la page en revenant au même endroit (les totaux du bandeau sont recalculés côté serveur)
function holReloadKeepScroll() {
  try {
    sessionStorage.setItem("hol_scroll", JSON.stringify({ u: location.href, y: window.scrollY }));
  } catch (e) {}
  window.location.reload();
}
document.addEventListener("DOMContentLoaded", () => {
  try {
    const s = JSON.parse(sessionStorage.getItem("hol_scroll") || "null");
    sessionStorage.removeItem("hol_scroll");
    if (s && s.u === location.href) window.scrollTo(0, s.y);
  } catch (e) {}
});

async function holItemPost(fields) {
  const fd = new FormData();
  fd.append("holiday_id", holTripId());
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  try {
    const res = await pachaFetch(HOL_ITEM_API, { method: "POST", body: fd });
    if (res && res.success) return res;
    showToast((res && res.error) || tr("error_occured"), "error");
  } catch (e) {
    showToast(tr("error_occured"), "error");
  }
  return null;
}

async function toggleItemPaid(itemId, btn) {
  if (btn.disabled) return;
  btn.disabled = true;
  const res = await holItemPost({ action: "toggle_paid", item_id: itemId });
  if (res) holReloadKeepScroll();
  else btn.disabled = false;
}

function openGeneralItemModal(item = null) {
  const el = (id) => document.getElementById(id);
  el("gi_id").value = item ? item.id : "";
  el("gi_name").value = item ? item.name : "";
  el("gi_category").value = item && ["transport", "accommodation", "activity"].includes(item.category) ? item.category : item ? "other" : "transport";
  el("gi_amount").value = item && parseFloat(item.amount) > 0 ? item.amount : "";
  el("gi_notes").value = item ? item.notes || "" : "";
  el("gi_paid").checked = !!(item && item.is_paid == 1);
  el("gi_delete").style.display = item ? "" : "none";
  el("generalItemModal").style.display = "flex";
  document.body.classList.add("no-scroll");
  setTimeout(() => el("gi_name").focus(), 50);
}

function closeGeneralItemModal() {
  document.getElementById("generalItemModal").style.display = "none";
  document.body.classList.remove("no-scroll");
}

async function saveGeneralItem(e) {
  e.preventDefault();
  const el = (id) => document.getElementById(id);
  const btn = el("gi_submit");
  btn.disabled = true;
  const res = await holItemPost({
    action: "save_general",
    item_id: el("gi_id").value || 0,
    name: el("gi_name").value.trim(),
    category: el("gi_category").value,
    amount: el("gi_amount").value || 0,
    notes: el("gi_notes").value.trim(),
    is_paid: el("gi_paid").checked ? 1 : 0,
  });
  btn.disabled = false;
  if (res) holReloadKeepScroll();
}

async function deleteGeneralItem() {
  const id = document.getElementById("gi_id").value;
  if (!id || !confirm(tr("hol_general_confirm_del"))) return;
  const res = await holItemPost({ action: "delete_general", item_id: id });
  if (res) holReloadKeepScroll();
}

// ============================================================================
// DUPLIQUER UN VOYAGE
// ============================================================================
function duplicateHoliday() {
  if (!confirm(tr("hol_duplicate_confirm"))) return;
  const form = document.getElementById("holidayForm");
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "action_duplicate";
  input.value = "1";
  form.appendChild(input);
  HTMLFormElement.prototype.submit.call(form); // envoi classique : le serveur redirige vers la copie
}

// ============================================================================
// CHECKLIST DU VOYAGE (À FAIRE AVANT LE DÉPART / BAGAGES)
// ============================================================================
const HOL_CHECK_API = "/modules/holidays/includes/api/checklist.php";

async function holCheckPost(fields) {
  const fd = new FormData();
  fd.append("holiday_id", holTripId());
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  try {
    const res = await pachaFetch(HOL_CHECK_API, { method: "POST", body: fd });
    if (res && res.success) return res;
    showToast((res && res.error) || tr("error_occured"), "error");
  } catch (e) {
    showToast(tr("error_occured"), "error");
  }
  return null;
}

function holCheckRefresh(col) {
  const items = col.querySelectorAll(".hol-check-item");
  col.querySelector(".js-total").textContent = items.length;
  col.querySelector(".js-done").textContent = col.querySelectorAll(".hol-check-item.is-done").length;
  col.querySelector(".hol-check-suggest").classList.toggle("hol-hidden", items.length > 0);
}

function holCheckRender(col, item) {
  const li = document.createElement("li");
  li.className = "hol-check-item";
  li.dataset.id = item.id;
  li.innerHTML = `<label><input type="checkbox" onchange="holCheckToggle(this)"> <span>${holEsc(item.label)}</span></label>
    <button type="button" class="hol-check-del" onclick="holCheckDelete(this)" title="${holEsc(tr("btn_delete"))}" aria-label="${holEsc(tr("btn_delete"))}">×</button>`;
  col.querySelector(".hol-check-list").appendChild(li);
}

async function holCheckAdd(e, kind) {
  e.preventDefault();
  const col = e.target.closest(".hol-check-col");
  const input = e.target.querySelector("input");
  const label = input.value.trim();
  if (!label) return;
  const res = await holCheckPost({ action: "add", kind, label });
  if (!res) return;
  res.items.forEach((it) => holCheckRender(col, it));
  input.value = "";
  input.focus();
  holCheckRefresh(col);
}

async function holCheckSuggest(kind, btn) {
  btn.disabled = true;
  const col = btn.closest(".hol-check-col");
  const res = await holCheckPost({ action: "add", kind, label: tr(kind === "pack" ? "hol_check_sugg_pack" : "hol_check_sugg_todo").split("|").join("\n") });
  btn.disabled = false;
  if (!res) return;
  res.items.forEach((it) => holCheckRender(col, it));
  holCheckRefresh(col);
}

async function holCheckToggle(box) {
  const li = box.closest(".hol-check-item");
  const res = await holCheckPost({ action: "toggle", id: li.dataset.id });
  if (!res) {
    box.checked = !box.checked;
    return;
  }
  li.classList.toggle("is-done", box.checked);
  holCheckRefresh(li.closest(".hol-check-col"));
}

async function holCheckDelete(btn) {
  const li = btn.closest(".hol-check-item");
  const col = li.closest(".hol-check-col");
  const res = await holCheckPost({ action: "delete", id: li.dataset.id });
  if (!res) return;
  li.remove();
  holCheckRefresh(col);
}

// ============================================================================
// PHOTO DE COUVERTURE : repli si l'image ne charge pas + récupération d'une copie locale
// ============================================================================
document.addEventListener("DOMContentLoaded", () => {
  const img = document.querySelector(".hol-hero-bg-img");
  if (!img) return;
  const fallback = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'%3E%3Crect width='4' height='3' fill='%231e293b'/%3E%3C/svg%3E"; // fond uni (plus d'image par défaut)
  const useFallback = () => {
    if (img.src !== fallback) img.src = fallback;
  };
  img.addEventListener("error", useFallback);
  if (img.complete && img.naturalWidth === 0) useFallback();

  // Photo encore hébergée ailleurs (lien qui expire) ou absente : le serveur en enregistre une copie
  if (img.dataset.remote === "1") {
    // Une seule tentative par session et par voyage, pour ne pas solliciter le service à chaque visite
    const tryKey = "hol_cover_try_" + holTripId();
    try {
      if (sessionStorage.getItem(tryKey)) return;
      sessionStorage.setItem(tryKey, "1");
    } catch (e) {}
    const fd = new FormData();
    fd.append("action", "refresh_cover");
    fd.append("id", holTripId());
    fetch("/modules/holidays/includes/api/save_holiday.php", { method: "POST", body: fd, credentials: "same-origin" })
      .then((r) => r.json())
      .then((res) => {
        if (res && res.success && res.url) img.src = res.url;
      })
      .catch(() => {});
  }
});
