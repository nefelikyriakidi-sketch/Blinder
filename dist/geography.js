// Address coordinates from France's Base Adresse Nationale, queried via
// https://data.geopf.fr/geocodage/search using the nine addresses in venues.js.
export const venueCoordinates = {
  30: { lat: 48.887338, lon: 2.337054 },
  31: { lat: 48.887229, lon: 2.337080 },
  32: { lat: 48.885692, lon: 2.335524 },
  33: { lat: 48.884972, lon: 2.335585 },
  34: { lat: 48.884312, lon: 2.339667 },
  35: { lat: 48.885266, lon: 2.336287 },
  36: { lat: 48.882949, lon: 2.339781 },
  37: { lat: 48.884911, lon: 2.333699 },
  38: { lat: 48.884943, lon: 2.337073 },
  // Approximate central Athens demo pins.
  39: { lat: 37.9774, lon: 23.7301 },
  40: { lat: 37.9778, lon: 23.7362 },
  41: { lat: 37.9779, lon: 23.7280 },
  42: { lat: 37.9774, lon: 23.7278 },

};

export const athensArea = Object.freeze({ lat: 37.9838, lon: 23.7275, radiusKm: 2, label: "Athens, Greece" });
export const defaultArea = Object.freeze({ lat: 48.8854, lon: 2.3374, radiusKm: 1, label: "Montmartre, Paris" });

export function validPoint(point) {
  return Number.isFinite(point?.lat) && Math.abs(point.lat) <= 85
    && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

export function validArea(area) {
  return validPoint(area) && Number.isFinite(area.radiusKm) && area.radiusKm >= 0.1 && area.radiusKm <= 10
    && typeof area.label === "string" && area.label.trim().length > 0 && area.label.length <= 100;
}

export function distanceKm(a, b) {
  const radians = Math.PI / 180;
  const halfLat = Math.sin((b.lat - a.lat) * radians / 2);
  const halfLon = Math.sin((b.lon - a.lon) * radians / 2);
  const h = halfLat ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * halfLon ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function inArea(area, point) {
  return validArea(area) && validPoint(point) && distanceKm(area, point) <= area.radiusKm;
}
