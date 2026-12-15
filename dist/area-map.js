import { defaultArea, distanceKm, validPoint } from "./geography.js";

const localCities = [
  { label: "Athens, Greece", lat: 37.9838, lon: 23.7275 },
  { label: "Paris, France", lat: 48.8534, lon: 2.3488 },
  defaultArea,
];

function control(label, className, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

export function areaPicker(initial, onChange) {
  let saved = { ...defaultArea, ...initial };
  let draft = { ...saved };
  let anchor = { ...saved };
  let version = 0;
  let locating = false;
  let fitting = false;
  let map, circle;

  const panel = document.createElement("details");
  panel.className = "area-picker";
  const title = document.createElement("summary");
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search for a city";
  search.setAttribute("aria-label", "City");
  const results = document.createElement("div");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const canvas = document.createElement("div");
  canvas.className = "area-map";
  canvas.setAttribute("aria-label", "Map. Tap or drag to choose the centre of your outing.");
  const tiles = document.createElement("small");
  const label = document.createElement("label");
  const radiusLabel = document.createElement("span");
  const radius = document.createElement("input");
  radius.type = "range";
  radius.min = "0.1";
  radius.max = "10";
  radius.step = "0.1";
  label.append(radiusLabel, radius);

  const find = control("Find city", "secondary", findCity);
  const confirm = control("", "primary", () => {
    saved = { ...draft };
    onChange({ ...saved });
    status.textContent = "";
    panel.open = false;
    update();
    title.focus();
  });
  const cancel = control("Keep saved area", "text-button", () => {
    clearSearch();
    draft = { ...saved };
    anchor = { ...saved };
    panel.open = false;
    update();
    title.focus();
  });
  const nearby = control("Use my location", "text-button", () => {
    clearSearch();
    if (!navigator.geolocation) { status.textContent = "Location unavailable. Choose a city or move the map."; return; }
    const current = version;
    locating = true;
    update();
    status.textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition(position => {
      if (current !== version) return;
      choose({ lat: position.coords.latitude, lon: position.coords.longitude, label: "Near me" });
    }, () => {
      if (current !== version) return;
      locating = false;
      status.textContent = "Location unavailable. Choose a city or move the map.";
      update();
    }, { timeout: 10000 });
  });

  function clearSearch() {
    version++;
    locating = false;
    search.value = "";
    results.replaceChildren();
    status.textContent = "";
  }

  function update() {
    const query = search.value.trim();
    const changed = draft.lat !== saved.lat || draft.lon !== saved.lon || draft.label !== saved.label || draft.radiusKm !== saved.radiusKm;
    const pending = Boolean(query || changed || locating);
    const description = draft.label + " · " + draft.radiusKm + " km";
    title.textContent = query ? "Find " + query : description;
    if (!query && !locating && draft.label === "Near me") status.textContent = "Your group will see this map centre.";
    confirm.textContent = query ? "Choose a city to confirm" : locating ? "Finding your location…" : "Confirm " + description;
    confirm.disabled = Boolean(query || locating);
    cancel.hidden = !pending;
    radius.value = draft.radiusKm;
    radiusLabel.textContent = "Radius · " + draft.radiusKm + " km";
    circle?.setLatLng([draft.lat, draft.lon]).setRadius(draft.radiusKm * 1000);
    search.setCustomValidity(query ? "Choose a search result or clear the search." : pending ? "Confirm your area to continue." : "");
  }

  panel.requireConfirmed = () => {
    if (search.validity.valid) return true;
    panel.open = true;
    status.textContent = search.validationMessage;
    (confirm.disabled ? search : confirm).focus();
    return false;
  };
  search.addEventListener("invalid", event => { event.preventDefault(); panel.requireConfirmed(); });

  function showCircle() {
    if (!map || !panel.open) return;
    fitting = true;
    map.invalidateSize({ pan: false });
    const center = [draft.lat, draft.lon];
    const bounds = L.latLng(center).toBounds(draft.radiusKm * 2000);
    map.setView(center, map.getBoundsZoom(bounds, false, [20, 20]), { animate: false });
    fitting = false;
  }

  function choose(point) {
    if (!validPoint(point)) return;
    clearSearch();
    anchor = point;
    draft = { ...draft, ...point };
    update();
    showCircle();
  }

  function usePoint(p) {
    if (fitting) return;
    const point = { lat: Math.max(-85, Math.min(85, p.lat)), lon: p.wrap().lng };
    if (distanceKm(draft, point) < 0.003) return;
    clearSearch();
    draft = { ...draft, ...point, label: distanceKm(anchor, point) < 12 ? anchor.label : "Map pin (" + point.lat.toFixed(3) + ", " + point.lon.toFixed(3) + ")" };
    update();
  }

  function showResults(cities) {
    results.replaceChildren(...cities.map(city => control(city.label, "secondary", () => choose(city))));
  }

  async function findCity() {
    const query = search.value.trim();
    if (query.length < 2) { status.textContent = "Enter at least two characters."; return; }
    const current = ++version;
    const local = localCities.filter(city => city.label.toLowerCase().startsWith(query.toLowerCase()));
    showResults(local);
    status.textContent = local.length ? "Choose a city." : "Searching…";
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.search = new URLSearchParams({ name: query, count: 4, language: "en" });
    try {
      const response = await fetch(url);
      if (!response.ok) throw Error();
      const data = await response.json();
      if (current !== version) return;
      const cities = [...local];
      for (const match of data.results ?? []) {
        const city = { lat: match.latitude, lon: match.longitude, label: [match.name, match.admin1, match.country].filter(Boolean).join(", ").slice(0,100) };
        if (validPoint(city) && !cities.some(existing => distanceKm(existing,city) < 1)) cities.push(city);
      }
      showResults(cities);
      status.textContent = cities.length ? "Choose a city. Search by Open-Meteo / GeoNames." : "No matching cities. Try another name.";
    } catch {
      if (current === version) status.textContent = local.length ? "Choose a saved city result." : "City search unavailable. Move the map to choose an area.";
    }
  }

  search.addEventListener("input", () => {
    version++;
    locating = false;
    results.replaceChildren();
    status.textContent = "";
    update();
  });
  search.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); findCity(); }
  });
  radius.addEventListener("input", () => { draft.radiusKm = Number(radius.value); update(); showCircle(); });
  panel.append(title, search, find, results, status, canvas, tiles, nearby, label, confirm, cancel);
  panel.addEventListener("toggle", () => {
    if (!panel.open) return;
    if (!map) {
      map = L.map(canvas, { maxBounds: [[-85,-180],[85,180]], scrollWheelZoom:false }).setView([draft.lat, draft.lon], 14);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom:19, referrerPolicy:"origin",
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map)
        .on("tileerror", () => { tiles.textContent = "Street tiles unavailable."; });

      circle = L.circle([draft.lat,draft.lon],{radius:draft.radiusKm*1000,color:"#803653",fillOpacity:.09,interactive:false}).addTo(map);
      map.on("click", event => { map.panTo(event.latlng, { animate: false }); usePoint(event.latlng); });
      map.on("moveend", () => usePoint(map.getCenter()));
    }
    showCircle();
  });
  update();
  onChange({ ...saved });
  return panel;
}
