import { RoundError } from "../dist/round.js";

const nearbyFilters = {
  any: { types: ["restaurant", "cafe", "bar"] },
  coffee: { types: ["cafe", "coffee_shop"], flag: "servesCoffee", specific: "coffee_shop" },
  brunch: { types: ["brunch_restaurant", "cafe", "restaurant"], flag: "servesBrunch", specific: "brunch_restaurant" },
  lunch: { types: ["restaurant", "cafe"], flag: "servesLunch" },
  dinner: { types: ["restaurant"], flag: "servesDinner" },
  drinks: { types: ["bar", "cocktail_bar", "pub", "wine_bar"] },
};

async function googleRequest(connection, path, fields, body) {
  const demo = typeof connection === "object" ? connection : null;
  demo?.reserve();
  const key = demo ? demo.key : connection;
  const headers = { "X-Goog-Api-Key": key };
  if (fields) headers["X-Goog-FieldMask"] = fields;
  const options = { headers, signal: AbortSignal.timeout(9000), redirect: "error" };
  if (body) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(body);
  }
  try {
    const response = await fetch("https://places.googleapis.com/v1/" + path, options);
    if (response.status === 429 && demo) {
      demo.pause();
      throw new RoundError("Google’s demo limit has been reached.", 429);
    }
    if (!response.ok) throw Error();
    return await response.json();
  } catch (error) {
    if (error instanceof RoundError) throw error;
    throw new RoundError("Google Maps couldn’t load places. Try again shortly.", 503);
  }
}

// Only Place IDs persist. The host chooses one search circle for the whole room.
export async function nearbyIds(key, geometry, outing) {
  const filter = nearbyFilters[outing];
  const fields = ["id", "types", "businessStatus", filter.flag].filter(Boolean).map(field => "places." + field);
  const { places = [] } = await googleRequest(key, "places:searchNearby", fields.join(","), {
    includedTypes: filter.types,
    maxResultCount: 20,
    locationRestriction: { circle: {
      center: { latitude: geometry.lat, longitude: geometry.lon },
      radius: Math.round(geometry.radiusKm * 1000),
    } },
  });
  const ids = new Set();
  for (const place of places) {
    if (!place.id || place.businessStatus !== "OPERATIONAL") continue;
    if (filter.flag && place[filter.flag] !== true) {
      if (place[filter.flag] === false || !filter.specific || !place.types?.includes(filter.specific)) continue;
    }
    ids.add("google:" + place.id);
  }
  if (!ids.size) throw new RoundError("No matching places here. Widen the radius or change the outing.", 422);
  return [...ids].slice(0, 12);
}

export async function googleCard(key, id) {
  const demo = typeof key === "object";
  const placeId = id.slice("google:".length);
  // Use the existing unbilled details request. Keep the production field mask unchanged.
  const extra = demo
    ? "rating,userRatingCount,priceLevel,currentOpeningHours.openNow,currentOpeningHours.weekdayDescriptions,websiteUri,internationalPhoneNumber"
    : "photos";
  const place = await googleRequest(key, "places/" + encodeURIComponent(placeId),
    "displayName,formattedAddress,primaryTypeDisplayName,googleMapsUri,attributions," + extra);
  const name = place.displayName?.text;
  if (!name) throw new RoundError("This place is unavailable.", 503);
  const address = place.formattedAddress || "";
  const directions = new URLSearchParams({ api: "1", destination: name + ", " + address, destination_place_id: placeId });
  const result = {
    id, name, address, dish: place.primaryTypeDisplayName?.text || "",
    maps: place.googleMapsUri, directions: "https://www.google.com/maps/dir/?" + directions,
    credits: (place.attributions ?? []).map(item => ({ name: item.provider, url: item.providerUri })),
  };
  if (demo) return {
    ...result, illustrative: true,
    rating: place.rating, ratingCount: place.userRatingCount,
    price: { PRICE_LEVEL_FREE:"Free", PRICE_LEVEL_INEXPENSIVE:"Inexpensive",
      PRICE_LEVEL_MODERATE:"Moderate", PRICE_LEVEL_EXPENSIVE:"Expensive",
      PRICE_LEVEL_VERY_EXPENSIVE:"Very expensive" }[place.priceLevel],
    open: place.currentOpeningHours?.openNow, hours: place.currentOpeningHours?.weekdayDescriptions,
    website: /^https?:\/\//i.test(place.websiteUri) ? place.websiteUri : undefined,
    phone: place.internationalPhoneNumber,
  };
  const photo = place.photos?.[0];
  if (photo?.name) {
    try {
      const media = await googleRequest(key, photo.name + "/media?maxWidthPx=900&skipHttpRedirect=true");
      result.image = media.photoUri;
      for (const author of photo.authorAttributions ?? []) {
        result.credits.push({ name: author.displayName, url: author.uri });
      }
    } catch {
      // The name and address remain usable if this photo has expired.
    }
  }
  return result;
}
