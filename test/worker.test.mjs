import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const calls = [];
const cacheStore = new Map();
globalThis.caches = { default: {
  match: async (r) => cacheStore.get(r.url),
  put: async (r, res) => cacheStore.set(r.url, res),
} };

let squareOrder;
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push({ url, init });
  if (url.includes("/v1/places/ChIJB17IMAG47WQR3eIYIn4x8Xw")) return Response.json(
    { googleMapsUri: "https://maps.google.com/?cid=9003031547898028765", rating: 5, userRatingCount: 7, reviews: [
      { rating: 5, relativePublishTimeDescription: "a week ago", text: { text: "Great ride!" },
        authorAttribution: { displayName: "Jane D.", uri: "https://maps.google.com/u/1", photoUri: "https://lh3.example/p.png" } },
      { rating: 5, relativePublishTimeDescription: "a month ago", authorAttribution: { displayName: "No Text" } }] });
  if (url.includes("places:autocomplete")) return Response.json({ suggestions: [
    { placePrediction: { placeId: "ChIJLogan000", text: { text: "Logan International Airport, Boston, MA, USA" },
      structuredFormat: { mainText: { text: "Logan International Airport" }, secondaryText: { text: "Boston, MA, USA" } } } }] });
  if (url.includes("geocode") && url.includes("place_id=")) {
    const id = url.split("place_id=")[1].split("&")[0];
    return Response.json({ status: "OK", results: [{ formatted_address: "Logan International Airport, Boston, MA, USA", place_id: id, types: ["airport"],
      address_components: [{ short_name: "MA", types: ["administrative_area_level_1"] }] }] });
  }
  if (url.includes("geocode")) {
    const addr = decodeURIComponent(url.split("address=")[1].split("&")[0]);
    if (addr.includes("nowhere")) return Response.json({ status: "ZERO_RESULTS", results: [] });
    const state = addr.includes("Texas") ? "TX" : "MA";
    return Response.json({ status: "OK", results: [{ formatted_address: addr + ", " + state + ", USA", types: addr.includes("Logan") ? ["airport"] : ["street_address"],
      address_components: [{ short_name: state, types: ["administrative_area_level_1", "political"] }] }] });
  }
  if (url.includes("computeRoutes")) return Response.json({ routes: [{ distanceMeters: 32186.88, duration: "1500s" }] }); // 20 mi
  if (url.includes("payment-links") && init.body.includes(`"buyer_email":"bad@email"`))
    return Response.json({ errors: [{ code: "INVALID_EMAIL_ADDRESS" }] }, { status: 400 });
  if (url.includes("payment-links")) return Response.json({ payment_link: { url: "https://square.link/u/abc", order_id: "ORDER1234567" } });
  if (url.includes("/v2/orders/")) return Response.json({ order: squareOrder });
  if (url.includes("docs.google.com")) return new Response("ok");
  throw new Error("unexpected fetch " + url);
};

const env = { GOOGLE_MAPS_API_KEY: "g", SQUARE_ACCESS_TOKEN: "s", SQUARE_LOCATION_ID: "L1", ASSETS: { fetch: async () => new Response("asset") } };
const ride = { name: "Test Rider", phone: "617-555-0100", email: "t@example.com", pickup_location: "1 Main St Boston", dropoff_location: "Logan Airport", trip: "One-Way Trip", pickup_date: "2027-03-10", pickup_time: "12:00", passengers: "2", service_type: "Airport Transportation", equipment: "Child Car Seat" };
const post = (path, body) => worker.fetch(new Request("https://magablehtransportation.com" + path, { method: "POST", body: JSON.stringify(body) }), env);

beforeEach(() => { calls.length = 0; });

test("pickup time is sent to Google as Boston time, for traffic", async () => {
  const { departure } = await import("../src/worker.js");
  const now = Date.UTC(2027, 0, 1);
  assert.equal(departure("2027-03-10", "08:00", now), "2027-03-10T13:00:00.000Z"); // winter, UTC-5
  assert.equal(departure("2027-07-10", "08:00", now), "2027-07-10T12:00:00.000Z"); // summer, UTC-4
  assert.equal(departure("2026-03-10", "08:00", now), ""); // past
  await post("/api/quote", { ...ride, pickup_date: "2099-02-10", pickup_time: "08:00" });
  const body = JSON.parse(calls.find((c) => c.url.includes("computeRoutes")).init.body);
  assert.equal(body.routingPreference, "TRAFFIC_AWARE_OPTIMAL");
  assert.equal(body.trafficModel, "OPTIMISTIC");
  assert.equal(body.departureTime, "2099-02-10T13:00:00.000Z");
});

test("online bookings need 3 hours' notice; Google Form requests don't", async () => {
  const soon = new Date(Date.now() + 60 * 60 * 1000);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(soon).map((p) => [p.type, p.value]));
  const inAnHour = { pickup_date: `${parts.year}-${parts.month}-${parts.day}`, pickup_time: `${parts.hour}:${parts.minute}` };
  const res = await post("/api/quote", { ...ride, ...inAnHour });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /3 hours' notice/);
  const form = await post("/api/quote", { ...ride, ...inAnHour, source: "form" });
  assert.equal(form.status, 200);
});

test("flight number and bags are checked", async () => {
  const bad = await post("/api/quote", { ...ride, flight: "AA123; drop table" });
  assert.equal(bad.status, 400);
  const tooMany = await post("/api/quote", { ...ride, bags: "40" });
  assert.equal(tooMany.status, 400);
  const ok = await post("/api/quote", { ...ride, flight: "b6 1234", bags: "3" });
  assert.equal(ok.status, 200);
});

test("non-api requests go to the website files", async () => {
  const res = await worker.fetch(new Request("https://x.com/index.html"), env);
  assert.equal(await res.text(), "asset");
});

test("config reports features", async () => {
  const res = await worker.fetch(new Request("https://x.com/api/config"), { ASSETS: env.ASSETS });
  assert.deepEqual(await res.json(), { quotes: false, payments: false });
});

test("quote: 20 miles to the airport with a car seat", async () => {
  const q = await (await post("/api/quote", ride)).json();
  assert.equal(q.total, 12625); // $10 + 20 mi x $1 + 25 min x $3.25 = $111.25, plus car seat
  assert.ok(q.lines[0].label.includes("20.0 mi"));
});

test("quote: unknown address gives a clear message", async () => {
  const res = await post("/api/quote", { ...ride, pickup_location: "nowhere land" });
  assert.equal(res.status, 422);
  assert.match((await res.json()).error, /pickup location/);
});

test("quote: address outside the service area gets no online price", async () => {
  const res = await post("/api/quote", { ...ride, dropoff_location: "Austin, Texas" });
  assert.equal(res.status, 422);
  assert.match((await res.json()).error, /outside our service area/);
});

test("quote: missing fields are rejected", async () => {
  const res = await post("/api/quote", { ...ride, trip: "" });
  assert.equal(res.status, 400);
});

test("checkout still works when Square rejects the email", async () => {
  const out = await (await post("/api/checkout", { ...ride, email: "bad@email" })).json();
  assert.equal(out.url, "https://square.link/u/abc");
  const tries = calls.filter((c) => c.url.includes("payment-links"));
  assert.equal(tries.length, 2);
  assert.ok(!JSON.parse(tries[1].init.body).pre_populated_data);
});

test("checkout creates a Square payment link with the ride in metadata", async () => {
  const out = await (await post("/api/checkout", ride)).json();
  assert.equal(out.url, "https://square.link/u/abc");
  const call = calls.find((c) => c.url.includes("payment-links"));
  const body = JSON.parse(call.init.body);
  assert.equal(body.order.location_id, "L1");
  assert.equal(body.order.line_items.reduce((s, l) => s + l.base_price_money.amount, 0), 12625);
  assert.equal(body.checkout_options.redirect_url, "https://magablehtransportation.com/?booking=paid#contact");
  let packed = ""; for (let i = 0; body.order.metadata["ride" + i]; i++) packed += body.order.metadata["ride" + i];
  assert.equal(JSON.parse(packed).name, "Test Rider");
  Object.values(body.order.metadata).forEach((v) => assert.ok(v.length <= 255));
  squareOrder = { reference_id: body.order.reference_id, metadata: body.order.metadata, tenders: [{}], net_amount_due_money: { amount: 0 }, total_money: { amount: 12625 } };
});

test("confirm sends the Google Form once, only when paid", async () => {
  squareOrder = { ...squareOrder, tenders: [] };
  let r = await (await post("/api/confirm", { orderId: "ORDER1234567" })).json();
  assert.equal(r.paid, false);
  assert.ok(!calls.some((c) => c.url.includes("docs.google.com")));

  squareOrder = { ...squareOrder, tenders: [{}] };
  r = await (await post("/api/confirm", { orderId: "ORDER1234567" })).json();
  assert.equal(r.paid, true);
  const form = calls.filter((c) => c.url.includes("docs.google.com"));
  assert.equal(form.length, 1);
  const sent = new URLSearchParams(form[0].init.body);
  assert.equal(sent.get("entry.627098971"), "Test Rider");
  assert.equal(sent.get("entry.586203970"), "Child Car Seat");

  calls.length = 0;
  await post("/api/confirm", { orderId: "ORDER1234567" });
  assert.equal(calls.filter((c) => c.url.includes("docs.google.com")).length, 0);
});

test("hourly, hours, bags and flight go to their own Google Form questions", async () => {
  const { googleFormAnswers } = await import("../assets/js/ride-answers.js");
  const a = googleFormAnswers({ ...ride, trip: "Hourly", hours: "4", bags: "3", flight: "B6 1234" });
  assert.equal(a.get("entry.1879706732"), "Hourly (chauffeur stays with you)");
  assert.equal(a.get("entry.417450197"), "4");
  assert.equal(a.get("entry.1995468962"), "3");
  assert.equal(a.get("entry.1169044446"), "B6 1234");
  assert.equal(a.get("entry.608917184"), ride.dropoff_location);
  assert.equal(a.get("entry.376249933_year"), "2027");
  const oneWay = googleFormAnswers({ ...ride, bags: "0" });
  assert.equal(oneWay.get("entry.1995468962"), "0");
  assert.equal(oneWay.get("entry.417450197"), null);
});

test("address suggestions come back short and simple", async () => {
  const r = await worker.fetch(new Request("https://magablehtransportation.com/api/places", {
    method: "POST", headers: { origin: "https://magablehtransportation.com" },
    body: JSON.stringify({ input: "logan", session: "abcdef12-3456" }) }), env);
  const { suggestions } = await r.json();
  assert.deepEqual(suggestions[0], { id: "ChIJLogan000", text: "Logan International Airport, Boston, MA, USA",
    main: "Logan International Airport", secondary: "Boston, MA, USA" });
  const sent = JSON.parse(calls.find((c) => c.url.includes("autocomplete")).init.body);
  assert.ok(sent.locationRestriction.rectangle);
});

test("address suggestions refuse other websites", async () => {
  const r = await worker.fetch(new Request("https://magablehtransportation.com/api/places", {
    method: "POST", headers: { origin: "https://example.com" }, body: JSON.stringify({ input: "logan" }) }), env);
  assert.equal(r.status, 403);
});

test("a picked place is looked up by its ID and routed by it", async () => {
  const q = await (await post("/api/quote", { ...ride, dropoff_location: "Logan International Airport, Boston, MA, USA",
    dropoff_location_place: "ChIJLogan000" })).json();
  assert.ok(calls.some((c) => c.url.includes("place_id=ChIJLogan000")));
  const route = JSON.parse(calls.find((c) => c.url.includes("computeRoutes")).init.body);
  assert.deepEqual(route.destination, { placeId: "ChIJLogan000" });
  assert.ok(!q.lines.some((l) => /Airport fee|Gratuity/.test(l.label)));
});

test("extra stops are routed, priced and sent to the Google Form", async () => {
  const q = await (await post("/api/quote", { ...ride, stops: "2", stop_1: "5 Elm St Boston", stop_2: "9 Oak St Boston", stop_3: "ignored" })).json();
  const route = JSON.parse(calls.find((c) => c.url.includes("computeRoutes")).init.body);
  assert.equal(route.intermediates.length, 2);
  assert.ok(q.lines.some((l) => l.label === "Extra stops (2)" && l.amount === 3000));
  const { googleFormAnswers } = await import("../assets/js/ride-answers.js");
  assert.match(googleFormAnswers({ ...ride, stop_1: "5 Elm St", stop_2: "9 Oak St" }).get("entry.608917184"),
    /Logan Airport \(Stops on the way: 5 Elm St; 9 Oak St\)/);
});

test("a missing stop address is rejected", async () => {
  const r = await post("/api/quote", { ...ride, stops: "1" });
  assert.equal(r.status, 400);
});

test("a Google Form booking gets a payment link and is not sent to the form again", async () => {
  const out = await (await post("/api/checkout", { ...ride, source: "form" })).json();
  assert.ok(out.lines.length > 0);
  const body = JSON.parse(calls.find((c) => c.url.includes("payment-links")).init.body);
  assert.equal(body.checkout_options.redirect_url, "https://magablehtransportation.com/?booking=thanks#contact");
  squareOrder = { reference_id: "MT-FORM", metadata: body.order.metadata, tenders: [{}], net_amount_due_money: { amount: 0 } };
  calls.length = 0;
  const r = await (await post("/api/confirm", { orderId: "ORDERFORM12345" })).json();
  assert.equal(r.paid, true);
  assert.ok(!calls.some((c) => c.url.includes("docs.google.com")));
});

test("website bookings are marked as paid in the Google Form", async () => {
  const { googleFormAnswers } = await import("../assets/js/ride-answers.js");
  assert.match(googleFormAnswers({ ...ride, booking: "MT-1234ABCD" }).get("entry.608917184"),
    /\(Paid online, booking MT-1234ABCD\)$/);
});

test("reviews come from our Google listing, and are cached", async () => {
  const get = () => worker.fetch(new Request("https://magablehtransportation.com/api/reviews"), env);
  const out = await (await get()).json();
  assert.equal(out.rating, 5);
  assert.equal(out.count, 7);
  assert.deepEqual(out.reviews.map((r) => r.author), ["Jane D."]);
  assert.equal(out.reviews[0].text, "Great ride!");
  calls.length = 0;
  await get();
  assert.equal(calls.length, 0);
});

test("a price needs only the trip, but booking still needs contact details", async () => {
  const trip = { ...ride, name: "", phone: "", email: "" };
  const q = await post("/api/quote", trip);
  assert.equal(q.status, 200);
  assert.ok((await q.json()).total > 0);
  const c = await post("/api/checkout", trip);
  assert.equal(c.status, 400);
  assert.match((await c.json()).error, /name, phone and email/);
});

test("more than 2 SUVs can't be booked online", async () => {
  const r = await post("/api/quote", { ...ride, vehicles: "3" });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /up to 2 SUVs/);
});

test("two SUVs reach the Google Form with the drop-off, passengers capped at the form's 6", async () => {
  const { googleFormAnswers } = await import("../assets/js/ride-answers.js");
  const a = googleFormAnswers({ ...ride, vehicles: "2", passengers: "9", bags: "8" });
  assert.match(a.get("entry.608917184"), /\(2 SUVs, 9 passengers, 8 bags\)$/);
  assert.equal(a.get("entry.1145011044"), "6");
  assert.equal(a.get("entry.1995468962"), "6");
});

test("form answers list only the Google Form pages that apply", async () => {
  const { googleFormAnswers } = await import("../assets/js/ride-answers.js");
  const pages = (r) => googleFormAnswers({ ...ride, ...r }).get("pageHistory");
  assert.equal(pages({ trip: "One-Way Trip", flight: "", equipment: "", service_type: "" }), "0,4");
  assert.equal(pages({ trip: "One-Way Trip", flight: "B6 1234", service_type: "Airport Transportation",
    equipment: "Bicycle Rack", bike_count: "2" }), "0,3,4,5,6");
  assert.equal(pages({ trip: "Round Trip", return_date: "2027-02-01", return_time: "10:00", flight: "", service_type: "" }), "0,1,4");
  assert.equal(pages({ trip: "Hourly", hours: "4", flight: "", service_type: "",
    equipment: "Ski & Snowboard Rack", ski_count: "2" }), "0,2,4,7");
});
