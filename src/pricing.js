/**
 * Ride pricing.
 *
 * PRICES is the only place prices live. Change a number here, push, and the
 * website quotes the new price within a minute or two. Amounts are dollars.
 */
export const PRICES = {
  // Rides that stay inside homeState.
  // fare = startingFee + perMile x miles + perMinute x minutes of driving,
  // with the minutes Google predicts for that pickup time (traffic included).
  startingFee: 10, // every point-to-point ride
  perMile: 1,
  perMinute: 3.25,
  minimumFare: 100, // a point-to-point ride never costs less than this

  // Rides whose pickup, drop-off or a stop is in another state.
  homeState: "MA",
  outOfState: {
    startingFee: 95,
    perMile: 2.25,
    perMinute: 2,
    minimumFare: 120,
  },

  hourlyRate: 125, // "Hourly" trips: the chauffeur stays with the customer
  hourlyMinimum: 3, // hours

  airportFee: 0, // per ride that starts or ends at an airport; 0 means none
  extraStop: 15, // each extra stop on the way (up to 3)

  // Extras, charged once per booking. The names must match the option values
  // of "Special requests and travel equipment" in index.html.
  extras: {
    "Child Car Seat": 15,
    "Bicycle Rack": 25,
    "Ski & Snowboard Rack": 25,
    "Surfboard Rack": 25,
    "Portable Step Stool (For Easier Vehicle Entry & Exit)": 0,
  },

  gratuityRate: 0, // on the ride fares and surcharges, own line; 0 means none

  nightRate: 0.1, // pickups from nightStart until nightEnd
  nightStart: "22:00",
  nightEnd: "06:00",
  weekendRate: 0, // Saturday and Sunday pickups; 0 means no extra
  holidayRate: 0.25, // pickups on the holidays listed in holidayName()
};

export const NOTES = [
  "Tolls and parking, if any, are billed at cost after your ride.",
  "Waiting: 15 minutes free (30 minutes after your flight lands for airport pickups), then $1.50 per minute.",
];

/**
 * legs: [{ label, from, to, date, time, miles, minutes, airport }]
 *   label   "Ride" or "Return ride"
 *   airport true when the leg starts or ends at an airport
 *   states  the states of the leg's pickup, drop-off and stops, e.g. ["MA", "NY"]
 * booking: { trip, hours, stops, equipment, other_request }
 * Returns { lines: [{ label, amount }], total, notes } with amounts in cents.
 */
export function priceRide(legs, booking, prices = PRICES) {
  const lines = [];
  let gratuityBase = 0;
  const add = (label, dollars, tip) => {
    const cents = Math.round(dollars * 100);
    lines.push({ label, amount: cents }); // a 0 amount shows as "Free"
    if (tip) gratuityBase += cents;
  };

  for (const leg of legs) {
    let fare;
    if (booking.trip === "Hourly") {
      const hours = Math.max(Number(booking.hours) || 0, prices.hourlyMinimum);
      fare = hours * prices.hourlyRate;
      add(`${leg.label}: ${hours} hours with your chauffeur, from ${leg.from}`, fare, true);
    } else {
      const away = isOutOfState(leg, prices);
      const r = away ? { ...prices, ...prices.outOfState } : prices;
      const mins = Number(leg.minutes) || 0;
      fare = Math.max(r.startingFee + r.perMile * leg.miles + (r.perMinute || 0) * mins, r.minimumFare);
      const time = mins ? `, about ${duration(mins)}` : "";
      const where = away ? ", out of state" : "";
      add(`${leg.label}: ${leg.from} to ${leg.to} (${leg.miles.toFixed(1)} mi${time}${where})`, fare, true);
    }

    if (prices.nightRate && isNight(leg.time, prices))
      add(`Night rate, +${pct(prices.nightRate)}`, fare * prices.nightRate, true);
    const holiday = holidayName(leg.date);
    if (prices.holidayRate && holiday)
      add(`${holiday} rate, +${pct(prices.holidayRate)}`, fare * prices.holidayRate, true);
    if (prices.weekendRate && isWeekend(leg.date))
      add(`Weekend rate, +${pct(prices.weekendRate)}`, fare * prices.weekendRate, true);
    if (leg.airport && prices.airportFee) add("Airport fee", prices.airportFee, false);
  }

  const stops = Number(booking.stops) || 0;
  if (stops > 0)
    add(stops === 1 ? "Extra stop" : `Extra stops (${stops})`, stops * prices.extraStop, false);

  // A second SUV makes the same trip: same fare, stops and fees.
  if (String(booking.vehicles) === "2") {
    const base = lines.reduce((sum, l) => sum + l.amount, 0);
    lines.push({ label: "Second SUV, same trip", amount: base });
  }

  const extra = prices.extras[booking.equipment];
  if (extra !== undefined) add(extraLabel(booking.equipment), extra, false);

  if (prices.gratuityRate)
    add(`Gratuity, ${pct(prices.gratuityRate)}`, (gratuityBase / 100) * prices.gratuityRate, false);

  const notes = [...NOTES];
  if (booking.equipment === "other" && booking.other_request)
    notes.push(`We will confirm "${booking.other_request}" with you; any cost is added separately.`);

  return { lines, total: lines.reduce((sum, l) => sum + l.amount, 0), notes };
}

export function isOutOfState(leg, prices = PRICES) {
  return Boolean(prices.outOfState && leg.states?.some((st) => st && st !== prices.homeState));
}

function extraLabel(equipment) {
  if (equipment.startsWith("Portable Step Stool")) return "Step stool";
  return equipment.replace("Child Car Seat", "Child car seat");
}

function duration(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}

function pct(rate) {
  return Math.round(rate * 100) + "%";
}

function minutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function isNight(time, prices = PRICES) {
  const t = minutes(time);
  const start = minutes(prices.nightStart);
  const end = minutes(prices.nightEnd);
  return start > end ? t >= start || t < end : t >= start && t < end;
}

function weekday(date) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
}

export function isWeekend(date) {
  const day = weekday(date);
  return day === 0 || day === 6;
}

/** The holiday on a "YYYY-MM-DD" date, or "" if none. */
export function holidayName(date) {
  const [y, m, d] = date.split("-").map(Number);
  const nth = (month, dow, n) => {
    // nth weekday of a month; n = -1 means the last one
    if (n > 0) {
      const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay();
      return 1 + ((dow - first + 7) % 7) + (n - 1) * 7;
    }
    const last = new Date(Date.UTC(y, month, 0));
    return last.getUTCDate() - ((last.getUTCDay() - dow + 7) % 7);
  };
  const days = {
    "1-1": "New Year's Day",
    [`5-${nth(5, 1, -1)}`]: "Memorial Day",
    "7-4": "Independence Day",
    [`9-${nth(9, 1, 1)}`]: "Labor Day",
    [`11-${nth(11, 4, 4)}`]: "Thanksgiving",
    "12-24": "Christmas Eve",
    "12-25": "Christmas Day",
    "12-31": "New Year's Eve",
  };
  return days[`${m}-${d}`] || "";
}

/** Recognizes airports from their name when Google does not say so. */
export function looksLikeAirport(text) {
  return /\bairport\b|\blogan\b|\b(BOS|JFK|LGA|EWR|PVD|MHT|BDL|PWM|ORH|ALB|BTV)\b/i.test(text);
}
