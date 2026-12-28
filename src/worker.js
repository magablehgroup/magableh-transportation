/**
 * Magableh Transportation website server (Cloudflare Worker).
 *
 * Serves the website files, plus:
 *   GET  /api/config    which features are switched on
 *   POST /api/quote     the price of a ride, from Google Maps distances
 *   POST /api/checkout  a Square payment page for that price
 *   POST /api/confirm   after payment: checks Square, sends the Google Form
 *
 * Secrets, in Cloudflare > Workers > magableh-transportation > Settings >
 * Variables and Secrets (add each as type "Secret"). The Square location is
 * in wrangler.jsonc.
 *   GOOGLE_MAPS_API_KEY   Geocoding API and Routes API turned on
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
      if (route === "POST /api/quote") return json(await quote(await readRide(request), env));
      if (route === "POST /api/checkout") return json(await checkout(await readRide(request), env, url));
      if (route === "POST /api/confirm") return json(await confirm(await request.json(), env));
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

const FIELDS = [
  "name", "phone", "email", "pickup_location", "dropoff_location", "trip", "hours",
  "pickup_date", "pickup_time", "return_date", "return_time", "return_pickup",
  "return_dropoff", "passengers", "service_type", "equipment", "other_request",
  "ski_count", "bike_count",
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

async function readRide(request) {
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
  need(ride.name && ride.phone && ride.email, "Please fill in your name, phone and email.");
  need(ride.pickup_location && ride.dropoff_location, "Please fill in the pickup and drop-off locations.");
  need(["One-Way Trip", "Round Trip", "Hourly"].includes(ride.trip), "Please choose a trip type.");
  need(DATE.test(ride.pickup_date) && TIME.test(ride.pickup_time), "Please choose a pickup date and time.");
  if (ride.trip === "Round Trip")
    need(DATE.test(ride.return_date) && TIME.test(ride.return_time), "Please choose a return date and time.");
  if (ride.trip === "Hourly") {
    const h = Number(ride.hours);
    need(Number.isInteger(h) && h >= 1 && h <= 24, "Please choose how many hours you need.");
  }
  return ride;
}

// ---------------------------------------------------------------- prices

async function quote(ride, env) {
  if (!env.GOOGLE_MAPS_API_KEY) throw new Problem("Online prices are not available yet.", 503);

  const legs = [];
  const pickup = await findPlace(ride.pickup_location, "pickup location", env);
  const dropoff = await findPlace(ride.dropoff_location, "drop-off location", env);

  if (ride.trip === "Hourly") {
    legs.push({
      label: "Ride", from: short(ride.pickup_location), date: ride.pickup_date,
      time: ride.pickup_time, airport: pickup.airport || dropoff.airport,
    });
  } else {
    legs.push(await leg("Ride", ride.pickup_location, ride.dropoff_location, pickup, dropoff,
      ride.pickup_date, ride.pickup_time, env));
    if (ride.trip === "Round Trip") {
      const fromText = ride.return_pickup || ride.dropoff_location;
      const toText = ride.return_dropoff || ride.pickup_location;
      const from = ride.return_pickup ? await findPlace(fromText, "return pickup location", env) : dropoff;
      const to = ride.return_dropoff ? await findPlace(toText, "return drop-off location", env) : pickup;
      legs.push(await leg("Return ride", fromText, toText, from, to, ride.return_date, ride.return_time, env));
    }
  }
  return priceRide(legs, ride);
}

async function leg(label, fromText, toText, from, to, date, time, env) {
  const { miles, minutes } = await drive(from.address, to.address, env);
  return {
    label, from: short(fromText), to: short(toText), date, time, miles, minutes,
    airport: from.airport || to.airport,
  };
}

function short(text) {
  return text.length > 45 ? text.slice(0, 44).trimEnd() + "…" : text;
}

// Online prices only inside the service area; anything else is quoted by phone.
const SERVICE_STATES = ["MA", "NH", "VT", "ME", "RI", "CT", "NY"];

async function findPlace(text, what, env) {
  const url =
    "https://maps.googleapis.com/maps/api/geocode/json?components=country:US&address=" +
    encodeURIComponent(text) + "&key=" + env.GOOGLE_MAPS_API_KEY;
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
    airport: place.types.includes("airport") || looksLikeAirport(text) || looksLikeAirport(place.formatted_address),
  };
}

async function drive(from, to, env) {
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
    },
    body: JSON.stringify({
      origin: { address: from },
      destination: { address: to },
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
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
      redirect_url: `${url.origin}/?booking=paid#contact`,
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
  return { url: data.payment_link.url, orderId: data.payment_link.order_id, total: price.total };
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
    const res = await fetch(FORM_URL, { method: "POST", body: googleFormAnswers(ride) });
    if (!res.ok) throw new Error("Google Form: " + res.status);
    await cache.put(done, new Response("1", { headers: { "cache-control": "max-age=2592000" } }));
  }
  return { paid: true, booking: order.reference_id, total: order.total_money?.amount };
}
