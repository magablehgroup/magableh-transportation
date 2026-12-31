/**
 * Magableh Transportation website server (Cloudflare Worker).
 *
 * Serves the website files, plus:
 *   GET  /api/config    which features are switched on
 *   POST /api/quote     the price of a ride, from Google Maps distances
 *   POST /api/checkout  a Square payment page for that price (also used by the
 *                       Google Form automation, with source "form", to email
 *                       a payment link to customers who used the form)
 *   POST /api/confirm   after payment: checks Square, sends the Google Form
 *   POST /api/places    address suggestions while the customer types
 *   GET  /api/reviews   the Google rating and latest reviews, for the home page
 *
 * Secrets, in Cloudflare > Workers > magableh-transportation > Settings >
 * Variables and Secrets (add each as type "Secret"). The Square location is
 * in wrangler.jsonc.
 *   GOOGLE_MAPS_API_KEY   Geocoding API, Routes API and Places API (New) turned on
 *   SQUARE_ACCESS_TOKEN   from developer.squareup.com > your app > Credentials
 * Without the Google key the form works as before, with no price shown.
 * Without the Square settings customers see their price and book without paying.
 */
import { priceRide, looksLikeAirport } from "./pricing.js";
import { FORM_URL, googleFormAnswers } from "../assets/js/ride-answers.js";

const SQUARE_VERSION = "2024-10-17";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      const route = `${request.method} ${url.pathname}`;
      if (route === "GET /api/config") return json(config(env));
      if (route === "POST /api/quote") return json(await quote(await readRide(request, false), env));
      if (route === "POST /api/checkout") return json(await checkout(await readRide(request), env, url));
      if (route === "POST /api/places") return json(await places(request, env));
      if (route === "POST /api/confirm") return json(await confirm(await request.json(), env));
      if (route === "GET /api/reviews") return await reviews(env);
      return json({ error: "Not found" }, 404);
    } catch (e) {
      if (e instanceof Problem) return json({ error: e.message }, e.status);
      console.error(e);
      const code = e.code ? ` (${e.code})` : "";
      return json({ error: `Something went wrong${code}. Please try again or call (351) 201-2581.` }, 500);
    }
  },
};

class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function config(env) {
  return {
    quotes: Boolean(env.GOOGLE_MAPS_API_KEY),
    payments: Boolean(env.GOOGLE_MAPS_API_KEY && env.SQUARE_ACCESS_TOKEN && env.SQUARE_LOCATION_ID),
  };
}

// ---------------------------------------------------------------- the ride

const ADDRESSES = [
  "pickup_location", "dropoff_location", "return_pickup", "return_dropoff",
  "stop_1", "stop_2", "stop_3",
];
const FIELDS = [
  "name", "phone", "email", "pickup_location", "dropoff_location", "trip", "hours",
  "pickup_date", "pickup_time", "return_date", "return_time", "return_pickup",
  "return_dropoff", "passengers", "service_type", "equipment", "other_request",
  "ski_count", "bike_count", "source", "stops", "stop_1", "stop_2", "stop_3",
  "bags", "flight", "vehicles",
  // Google place IDs of the addresses picked from the suggestions.
  ...ADDRESSES.map((f) => f + "_place"),
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Online bookings need this much notice; sooner rides are arranged by phone.
const NOTICE_HOURS = 3;
const TIME = /^\d{2}:\d{2}$/;

/** contact: false for a price only; booking and payment need name, phone and email. */
async function readRide(request, contact = true) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw new Problem("Please fill in the form again.");
  }
  const ride = {};
  for (const f of FIELDS) ride[f] = String(body[f] ?? "").trim().slice(0, 200);

  const need = (ok, message) => {
    if (!ok) throw new Problem(message);
  };
  if (contact) need(ride.name && ride.phone && ride.email, "Please fill in your name, phone and email.");
  need(ride.pickup_location && ride.dropoff_location, "Please fill in the pickup and drop-off locations.");
  need(["One-Way Trip", "Round Trip", "Hourly"].includes(ride.trip), "Please choose a trip type.");
  need(DATE.test(ride.pickup_date) && TIME.test(ride.pickup_time), "Please choose a pickup date and time.");
  if (ride.trip === "Round Trip")
    need(DATE.test(ride.return_date) && TIME.test(ride.return_time), "Please choose a return date and time.");
  // "form": a Google Form booking that gets its payment link by email.
  need(["", "form"].includes(ride.source), "Unknown booking source.");
  const stops = Number(ride.stops || 0);
  need(Number.isInteger(stops) && stops >= 0 && stops <= 3, "Please choose up to 3 extra stops.");
  ride.stops = String(stops);
  for (let i = 1; i <= 3; i++) {
    if (i > stops) ride["stop_" + i] = ride["stop_" + i + "_place"] = "";
    else need(ride["stop_" + i], `Please fill in the address of stop ${i}.`);
  }
  if (ride.trip === "Hourly") {
    const h = Number(ride.hours);
    need(Number.isInteger(h) && h >= 1 && h <= 24, "Please choose how many hours you need.");
  }
  need(["", "1", "2"].includes(ride.vehicles),
    "Online booking is for up to 2 SUVs. For more, call or text (351) 201-2581 or email bookings@magablehgroup.com.");
  ride.vehicles = ride.vehicles || "1";
  if (ride.bags) {
    const b = Number(ride.bags);
    need(Number.isInteger(b) && b >= 0 && b <= 12, "Please choose how many bags you have.");
  }
  ride.flight = ride.flight.toUpperCase().replace(/\s+/g, " ");
  need(/^[A-Z0-9 -]{0,12}$/.test(ride.flight), "Please check the flight number (for example AA 1234).");
  // Google Form requests are checked against the calendar by the owner's
  // automation instead, so the notice rule is for the website only.
  if (ride.source !== "form")
    need(bostonTime(ride.pickup_date, ride.pickup_time) >= Date.now() + NOTICE_HOURS * 3600_000,
      `Online booking needs at least ${NOTICE_HOURS} hours' notice. For a sooner ride, call or text (351) 201-2581.`);
  return ride;
}

// ---------------------------------------------------------------- prices

async function quote(ride, env) {
  if (!env.GOOGLE_MAPS_API_KEY) throw new Problem("Online prices are not available yet.", 503);

  const legs = [];
  const find = (field, what) => findPlace(ride[field], what, env, ride[field + "_place"]);
  const pickup = await find("pickup_location", "pickup location");
  const dropoff = await find("dropoff_location", "drop-off location");
  const stops = [];
  for (let i = 1; i <= Number(ride.stops); i++) stops.push(await find("stop_" + i, `address of stop ${i}`));

  if (ride.trip === "Hourly") {
    legs.push({
      label: "Ride", from: short(ride.pickup_location), date: ride.pickup_date,
      time: ride.pickup_time, airport: pickup.airport || dropoff.airport,
    });
  } else {
    legs.push(await leg("Ride", ride.pickup_location, ride.dropoff_location, pickup, dropoff,
      ride.pickup_date, ride.pickup_time, env, stops));
    if (ride.trip === "Round Trip") {
      const fromText = ride.return_pickup || ride.dropoff_location;
      const toText = ride.return_dropoff || ride.pickup_location;
      const from = ride.return_pickup ? await find("return_pickup", "return pickup location") : dropoff;
      const to = ride.return_dropoff ? await find("return_dropoff", "return drop-off location") : pickup;
      legs.push(await leg("Return ride", fromText, toText, from, to, ride.return_date, ride.return_time, env));
    }
  }
  return priceRide(legs, ride);
}

async function leg(label, fromText, toText, from, to, date, time, env, stops = []) {
  const { miles, minutes } = await drive(from, to, env, stops, departure(date, time));
  return {
    label, from: short(fromText), to: short(toText), date, time, miles, minutes,
    airport: from.airport || to.airport || stops.some((s) => s.airport),
    states: [from.state, to.state, ...stops.map((s) => s.state)],
  };
}

function short(text) {
  return text.length > 45 ? text.slice(0, 44).trimEnd() + "…" : text;
}

// Online prices only inside the service area; anything else is quoted by phone.
const SERVICE_STATES = ["MA", "NH", "VT", "ME", "RI", "CT", "NY"];

async function findPlace(text, what, env, placeId) {
  // A place picked from the suggestions is looked up exactly by its ID.
  const where = /^[\w-]{10,300}$/.test(placeId || "")
    ? "place_id=" + placeId
    : "components=country:US&address=" + encodeURIComponent(text);
  const url = "https://maps.googleapis.com/maps/api/geocode/json?" + where + "&key=" + env.GOOGLE_MAPS_API_KEY;
  const data = await (await fetch(url)).json();
  if (data.status === "ZERO_RESULTS" || !data.results?.length)
    throw new Problem(`We couldn't find the ${what}. Please check the address.`, 422);
  if (data.status !== "OK") throw new Error("Geocoding: " + data.status + " " + (data.error_message || ""));
  const place = data.results[0];
  const state = place.address_components?.find((c) =>
    c.types.includes("administrative_area_level_1"))?.short_name;
  if (!SERVICE_STATES.includes(state))
    throw new Problem(
      `The ${what} looks to be outside our service area (New England and New York), or we couldn't find it. ` +
      "Please check the address, or call (351) 201-2581 for a custom quote.", 422);
  return {
    address: place.formatted_address,
    placeId: place.place_id,
    state,
    airport: place.types.includes("airport") || looksLikeAirport(text) || looksLikeAirport(place.formatted_address),
  };
}

const waypoint = (p) => (p.placeId ? { placeId: p.placeId } : { address: p.address });

// The pickup as an RFC 3339 time, read as Boston time; "" if it is not in the
// future, since Google only predicts traffic for times to come.
export function departure(date, time, now = Date.now()) {
  const when = bostonTime(date, time);
  return when > now + 60_000 ? new Date(when).toISOString() : "";
}

/** A "YYYY-MM-DD" date and "HH:MM" time in Boston, as milliseconds (NaN if invalid). */
export function bostonTime(date, time) {
  if (!DATE.test(date || "") || !TIME.test(time || "")) return NaN;
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, h, mi);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "numeric",
    day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(asUtc).map((p) => [p.type, p.value]));
  const shown = Date.UTC(+parts.year, parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return asUtc + (asUtc - shown); // shift by Boston's offset from UTC that day
}

// Driving distance and time. With a departure time, the time is Google's
// traffic prediction for then (rush hour is slower than night).
async function drive(from, to, env, stops = [], departureTime = "") {
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
    },
    body: JSON.stringify({
      origin: waypoint(from),
      destination: waypoint(to),
      ...(stops.length && { intermediates: stops.map(waypoint) }),
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_AWARE_OPTIMAL",
      // BEST_GUESS ran far above what drivers see (Gloucester to Logan at
      // 6:45 AM: 1 hr 15 min, Apple Maps 42 min); OPTIMISTIC is closer.
      trafficModel: "OPTIMISTIC",
      ...(departureTime && { departureTime }),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error("Routes: " + JSON.stringify(data.error || data));
  const route = data.routes?.[0];
  if (!route) throw new Problem("We couldn't find a driving route between these places.", 422);
  return {
    miles: (route.distanceMeters || 0) / 1609.344,
    minutes: Math.round(parseInt(route.duration, 10) / 60),
  };
}

// ---------------------------------------------------------------- address suggestions

// New England and New York, so suggestions stay inside the service area.
const SERVICE_AREA = { low: { latitude: 40.4, longitude: -80.0 }, high: { latitude: 47.5, longitude: -66.9 } };

async function places(request, env) {
  if (!env.GOOGLE_MAPS_API_KEY) throw new Problem("Address suggestions are not available.", 503);
  // Only the website itself may ask, so others can't use up the Google quota.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new Problem("Not allowed.", 403);
  let body;
  try {
    body = await request.json();
  } catch {
    throw new Problem("Bad request.");
  }
  const input = String(body.input || "").trim().slice(0, 120);
  if (input.length < 3) return { suggestions: [] };
  const session = /^[\w-]{8,64}$/.test(body.session || "") ? body.session : undefined;

  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask":
        "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text," +
        "suggestions.placePrediction.structuredFormat",
    },
    body: JSON.stringify({
      input,
      sessionToken: session,
      includedRegionCodes: ["us"],
      locationRestriction: { rectangle: SERVICE_AREA },
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    const e = new Error("Places: " + JSON.stringify(data.error || data));
    e.code = "Google " + (data.error?.details?.[0]?.reason || data.error?.status || res.status);
    throw e;
  }
  return {
    suggestions: (data.suggestions || [])
      .map((s) => s.placePrediction)
      .filter(Boolean)
      .slice(0, 5)
      .map((p) => ({
        id: p.placeId,
        text: p.text?.text || "",
        main: p.structuredFormat?.mainText?.text || p.text?.text || "",
        secondary: p.structuredFormat?.secondaryText?.text || "",
      })),
  };
}

// ---------------------------------------------------------------- reviews

// The Google Business Profile. The place ID encodes the same listing as its
// Maps link (maps.google.com/?cid=9003031547898028765).
const GOOGLE_PLACE_ID = "ChIJB17IMAG47WQR3eIYIn4x8Xw";
const REVIEWS_CACHE_SECONDS = 6 * 60 * 60;

/** Rating and up to 5 latest Google reviews, cached for 6 hours. */
async function reviews(env) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request("https://magablehtransportation.com/api/reviews?v=2");
  const hit = cache && (await cache.match(key));
  if (hit) return hit;

  let body = { reviews: [] };
  if (env.GOOGLE_MAPS_API_KEY) {
    const res = await fetch("https://places.googleapis.com/v1/places/" + GOOGLE_PLACE_ID, {
      headers: {
        "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": "googleMapsUri,rating,userRatingCount,reviews",
      },
    });
    const place = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("Reviews: " + JSON.stringify(place.error || place));
      body.problem = place.error?.status || String(res.status);
    }
    if (res.ok && place.rating) {
      body = {
        rating: place.rating || null,
        count: place.userRatingCount || 0,
        url: place.googleMapsUri,
        reviews: (place.reviews || [])
          .filter((r) => r.text?.text)
          .map((r) => ({
            author: r.authorAttribution?.displayName || "Google user",
            authorUrl: r.authorAttribution?.uri || "",
            photo: r.authorAttribution?.photoUri || "",
            rating: r.rating || 0,
            when: r.relativePublishTimeDescription || "",
            text: r.text.text,
          })),
      };
    }
  }
  const response = new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${REVIEWS_CACHE_SECONDS}` },
  });
  // Cache only a real answer, so a Google hiccup is retried on the next visit.
  if (cache && body.rating) await cache.put(key, response.clone());
  return response;
}

// ---------------------------------------------------------------- payment

function squareBase(env) {
  return env.SQUARE_ENV === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";
}

async function square(env, path, body) {
  const res = await fetch(squareBase(env) + path, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: "Bearer " + env.SQUARE_ACCESS_TOKEN,
      "Square-Version": SQUARE_VERSION,
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    const e = new Error("Square " + path + ": " + JSON.stringify(data.errors || data));
    // Square's error code (e.g. UNAUTHORIZED) is shown to the customer, to help support.
    e.code = "Square " + (data.errors?.[0]?.code || res.status);
    throw e;
  }
  return data;
}

async function checkout(ride, env, url) {
  if (!config(env).payments) throw new Problem("Online payment is not available yet.", 503);
  const price = await quote(ride, env);

  // Square keeps the ride in the order's metadata (at most 10 values of 255
  // characters), so /api/confirm can send it to the Google Form after payment.
  const packed = JSON.stringify(ride);
  const metadata = {};
  for (let i = 0; i * 255 < packed.length; i++) metadata["ride" + i] = packed.slice(i * 255, (i + 1) * 255);
  if (Object.keys(metadata).length > 9) throw new Problem("Some answers are too long. Please shorten them.");
  const reference = "MT-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  metadata.booking = reference;

  const when = `${ride.pickup_date} ${ride.pickup_time}`;
  const link = (extra) => square(env, "/v2/online-checkout/payment-links", {
    idempotency_key: crypto.randomUUID(),
    order: {
      location_id: env.SQUARE_LOCATION_ID,
      reference_id: reference,
      metadata,
      line_items: price.lines.map((line) => ({
        name: line.label,
        quantity: "1",
        base_price_money: { amount: line.amount, currency: "USD" },
      })),
    },
    checkout_options: {
      redirect_url: `${url.origin}/?booking=${ride.source === "form" ? "thanks" : "paid"}#contact`,
      ask_for_shipping_address: false,
      allow_tipping: false,
    },
    payment_note: `${reference} ${ride.name}, ${ride.phone}: ${when}, ${ride.pickup_location} to ${ride.dropoff_location}`.slice(0, 500),
    ...extra,
  });
  // Fill in the customer's email on Square's page, unless Square won't accept it.
  let data;
  try {
    data = await link({ pre_populated_data: { buyer_email: ride.email } });
  } catch (e) {
    if (!String(e.code).includes("EMAIL")) throw e;
    data = await link({});
  }
  return { url: data.payment_link.url, orderId: data.payment_link.order_id, total: price.total, lines: price.lines };
}

async function confirm(body, env) {
  const orderId = String(body.orderId || "");
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(orderId)) throw new Problem("Unknown booking.");
  const { order } = await square(env, "/v2/orders/" + orderId);
  const paid = (order.tenders || []).length > 0 && order.net_amount_due_money?.amount === 0;
  if (!paid) return { paid: false };

  // Send the Google Form once per order, even if the customer reloads the page.
  const done = new Request("https://confirmed.invalid/" + orderId);
  const cache = caches.default;
  if (!(await cache.match(done))) {
    const meta = order.metadata || {};
    let packed = "";
    for (let i = 0; meta["ride" + i] !== undefined; i++) packed += meta["ride" + i];
    const ride = JSON.parse(packed);
    // A Google Form booking is already in the form; a website one is sent now.
    if (ride.source !== "form") {
      ride.booking = order.reference_id;
      const res = await fetch(FORM_URL, { method: "POST", body: googleFormAnswers(ride) });
      if (!res.ok) throw new Error("Google Form: " + res.status);
    }
    await cache.put(done, new Response("1", { headers: { "cache-control": "max-age=2592000" } }));
  }
  return { paid: true, booking: order.reference_id, total: order.total_money?.amount };
}
