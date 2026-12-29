import { test } from "node:test";
import assert from "node:assert/strict";
import { priceRide as priceWith, holidayName, isNight, PRICES } from "../src/pricing.js";

// The math tests run with a fee and gratuity switched on, so both stay tested.
const TEST_PRICES = { ...PRICES, airportFee: 15, gratuityRate: 0.2 };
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
  const q = priceWith([leg({ miles: 20, airport: true })], { trip: "One-Way Trip", equipment: "" });
  assert.deepEqual(q.lines.map((l) => l.label), ["Ride: A to B (20.0 mi)"]);
  assert.equal(q.total, Math.round((PRICES.startingFee + PRICES.perMile * 20) * 100));
});
