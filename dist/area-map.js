import { defaultArea, venueCoordinates } from "./geography.js";

export function areaPicker(initial, onChange) {
  let area = { ...defaultArea, ...initial };
  const panel = document.createElement("details");
  const title = document.createElement("summary");
  const canvas = document.createElement("div");
  canvas.className = "area-map";
  canvas.setAttribute("aria-label", "Map. Tap to move the centre or pan and choose Use map centre.");
  const radius = document.createElement("input");
  radius.type = "range"; radius.min = "0.1"; radius.max = "10"; radius.step = "0.1"; radius.value = area.radiusKm;
  const label = document.createElement("label");
  const value = document.createElement("span");
  label.append(value, radius);
  const controls = document.createElement("div");
  const action = (name, fn) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "text-button";
    b.textContent = name; b.onclick = fn; controls.append(b);
  };
  let map, circle;
  const notify = () => {
    title.textContent = area.label + " · " + area.radiusKm + " km";
    value.textContent = "Radius · " + area.radiusKm + " km";
    if (circle) circle.setLatLng([area.lat, area.lon]).setRadius(area.radiusKm * 1000);
    onChange({ ...area });
  };
  const move = (lat, lon, name) => {
    area = { ...area, lat, lon, label: name }; map.panTo([lat, lon]); notify();
  };
  const output = document.createElement("p");
  output.setAttribute("role","status");
  action("Use map centre", () => { const p = map.getCenter(); move(p.lat, p.wrap().lng, "Selected area"); });
  action("Montmartre", () => move(defaultArea.lat, defaultArea.lon, defaultArea.label));
  action("Near me", () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(
    p => move(p.coords.latitude, p.coords.longitude, "Near me"), () => { output.textContent = "Location unavailable. Move the map to choose an area."; }) : output.textContent = "Location unavailable.");
  const search=document.createElement("input"); search.placeholder="Search for a city";search.setAttribute("aria-label","City");
  const find=document.createElement("button");find.type="button";find.className="secondary";find.textContent="Find city";
  const results=document.createElement("div");
  find.onclick=async()=>{
    if(search.value.trim().length<2) return;
    find.disabled=true; results.replaceChildren();output.textContent="Searching…";
    try {
      const url=new URL("https://geocoding-api.open-meteo.com/v1/search");url.search=new URLSearchParams({name:search.value.trim(),count:4,language:"en"});
      const response=await fetch(url);if(!response.ok) throw Error();
      const {results:matches=[]}=await response.json();output.textContent=matches.length?"City results from Open-Meteo / GeoNames.":"No matching cities.";
      for(const match of matches){ const b=document.createElement("button");b.type="button";b.className="text-button";
        b.textContent=[match.name,match.admin1,match.country].filter(Boolean).join(", ");
        b.onclick=()=>{move(match.latitude,match.longitude,b.textContent.slice(0,100));map.setZoom(13);results.replaceChildren();};results.append(b);}
    }catch{output.textContent="City search unavailable. Move the map to choose an area.";}finally{find.disabled=false;}
  };
  search.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();find.click();}};
  panel.append(title,search,find,results,canvas,label,controls,output);
  radius.oninput = () => { area.radiusKm = Number(radius.value); notify(); };
  panel.addEventListener("toggle", () => {
    if (!panel.open) return;
    if (!map) {
      map = L.map(canvas, { maxBounds: [[-85,-180],[85,180]], scrollWheelZoom:false }).setView([area.lat, area.lon], 14);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom:19, referrerPolicy:"origin",
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map)
        .on("tileerror", () => { output.textContent = "Street tiles unavailable. The radius and venue dots still work."; });
      for (const point of Object.values(venueCoordinates)) L.circleMarker([point.lat,point.lon],{radius:3,color:"#652946"}).addTo(map);
      circle = L.circle([area.lat,area.lon],{radius:area.radiusKm*1000,color:"#803653",fillOpacity:.09,interactive:false}).addTo(map);
      map.on("click", e => move(e.latlng.lat,e.latlng.wrap().lng,"Selected area"));
    }
    map.invalidateSize();
  });
  notify();
  return panel;
}
