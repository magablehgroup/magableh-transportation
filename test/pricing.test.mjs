import { test } from "node:test";
import assert from "node:assert/strict";
import { priceRide as priceWith, holidayName, isNight, PRICES } from "../src/pricing.js";

// The math tests run with a fee and gratuity switched on, so both stay tested.
const TEST_PRICES = { ...PRICES, startingFee: 85, perMile: 4.5, perMinute: 0, minimumFare: 120, airportFee: 15, gratuityRate: 0.2, nightRate: 0.2 };
const priceRide = (legs, booking) => priceWith(legs, booking, TEST_PRICES);

const leg = (o) => ({ label: "Ride", from: "A", to: "B", date: "2027-03-10", time: "12:00", miles: 10, minutes: 20, airport: false, ...o });
const dollars = (q) => q.total / 100;

test("starting fee plus miles, with 20% gratuity", () => {
  const q = priceRide([leg({ miles: 20 })], { trip: "One-Way Trip", equipment: "" });
  // 85 + 4.5*20 = 175; gratuity 35
  assert.equal(dollars(q), 210);
  assert.deepEqual(q.lines.map((l) => l.amount), [17500, 3500]);
});

test("minimum fare for short rides", () => {
  const q = priceRide([leg({ miles: 3 })], { trip: "One-Way Trip", equipment: "" });
  assert.equal(q.lines[0].amount, 12000); // 85 + 13.5 = 98.5 -> 120
  assert.equal(dollars(q), 144);
});

test("airport fee and extras are not tipped", () => {
  const q = priceRide([leg({ miles: 20, airport: true })], { trip: "One-Way Trip", equipment: "Child Car Seat" });
  assert.equal(dollars(q), 175 + 15 + 15 + 35);
});

test("night and holiday surcharges are tipped", () => {
  const q = priceRide([leg({ miles: 20, time: "23:30", date: "2027-12-25" })], { trip: "One-Way Trip", equipment: "" });
  // 175 + 35 night + 43.75 holiday = 253.75; gratuity 50.75
  assert.equal(dollars(q), 253.75 + 50.75);
});

test("round trip prices each leg", () => {
  const q = priceRide([leg({ miles: 20 }), leg({ label: "Return ride", miles: 20, time: "05:00" })], { trip: "Round Trip", equipment: "Ski & Snowboard Rack" });
  // 175 + 175 + 35 night = 385; rack 25; gratuity 77
  assert.equal(dollars(q), 385 + 25 + 77);
});

test("hourly with 3-hour minimum", () => {
  const q = priceRide([leg({ miles: undefined })], { trip: "Hourly", hours: "2", equipment: "" });
  assert.equal(dollars(q), 375 + 75);
  const q5 = priceRide([leg({})], { trip: "Hourly", hours: "5", equipment: "" });
  assert.equal(dollars(q5), 625 + 125);
});

test("step stool is free and listed", () => {
  const q = priceRide([leg({ miles: 20 })], { trip: "One-Way Trip", equipment: "Portable Step Stool (For Easier Vehicle Entry & Exit)" });
  assert.ok(q.lines.some((l) => l.label === "Step stool" && l.amount === 0));
});

test("holidays and night window", () => {
  assert.equal(holidayName("2026-11-26"), "Thanksgiving");
  assert.equal(holidayName("2027-05-31"), "Memorial Day");
  assert.equal(holidayName("2027-09-06"), "Labor Day");
  assert.equal(holidayName("2027-03-10"), "");
  assert.ok(isNight("22:00") && isNight("05:59") && !isNight("06:00") && !isNight("21:59"));
});

test("live prices: no gratuity and no airport fee", () => {
  const q = priceWith([leg({ miles: 40, airport: true, states: ["MA", "MA"] })], { trip: "One-Way Trip", equipment: "" });
  assert.deepEqual(q.lines.map((l) => l.label), ["Ride: A to B (40.0 mi, about 20 min)"]);
  const fare = Math.max(PRICES.startingFee + PRICES.perMile * 40 + PRICES.perMinute * 20, PRICES.minimumFare);
  assert.equal(q.total, Math.round(fare * 100));
});

test("rides that leave Massachusetts use the out-of-state prices", () => {
  const o = PRICES.outOfState;
  const q = priceWith([leg({ miles: 210, states: ["MA", "NY"] })], { trip: "One-Way Trip", equipment: "" });
  assert.equal(q.total, Math.round((o.startingFee + o.perMile * 210 + o.perMinute * 20) * 100));
  assert.match(q.lines[0].label, /out of state/);
  const viaStop = priceWith([leg({ miles: 1, minutes: 2, states: ["MA", "MA", "NH"] })], { trip: "One-Way Trip", equipment: "" });
  assert.equal(viaStop.total, o.minimumFare * 100);
  const home = priceWith([leg({ miles: 1, minutes: 2, states: ["MA", "MA"] })], { trip: "One-Way Trip", equipment: "" });
  assert.equal(home.total, PRICES.minimumFare * 100);
});

test("drive time is charged per minute, so traffic costs more", () => {
  const p = { ...TEST_PRICES, startingFee: 50, perMile: 2, perMinute: 1, minimumFare: 0, gratuityRate: 0 };
  const night = priceWith([leg({ miles: 30, minutes: 40 })], { trip: "One-Way Trip", equipment: "" }, p);
  const rush = priceWith([leg({ miles: 30, minutes: 70 })], { trip: "One-Way Trip", equipment: "" }, p);
  assert.equal(night.total, 15000);
  assert.equal(rush.total, 18000);
  assert.match(rush.lines[0].label, /about 1 hr 10 min/);
});

test("two SUVs cost twice the trip, with extras charged once", () => {
  const leg = { label: "Ride", from: "A", to: "B", miles: 20, minutes: 30, date: "2027-03-10", time: "12:00" };
  const one = priceWith([leg], { trip: "One-Way Trip", stops: "1", equipment: "Child Car Seat" });
  const two = priceWith([leg], { trip: "One-Way Trip", stops: "1", equipment: "Child Car Seat", vehicles: "2" });
  const seat = one.lines.find((l) => /seat/i.test(l.label)).amount;
  assert.equal(two.total - seat, 2 * (one.total - seat));
  assert.ok(two.lines.some((l) => l.label === "Second SUV, same trip"));
});
