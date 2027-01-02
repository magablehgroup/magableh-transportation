/**
 * Turns a ride into answers for the "Magableh Transportation – Ride Request"
 * Google Form. Used by the website (rides booked without paying) and by the
 * server (rides paid online), so both send the same answers.
 *
 * The entry numbers and option texts must match that Google Form: if a
 * question is replaced or an option is reworded there, update it here.
 */
export const FORM_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSdDfvepFXKKc2KBPg6l9vyUmAcKDWZB5Eao8sIrb5hki4qqow/formResponse";

/** ride: the booking form's fields by name, as strings. */
export function googleFormAnswers(ride) {
  const data = new URLSearchParams();
  const add = (id, answer) => {
    if (answer) data.append("entry." + id, answer);
  };
  const addDate = (id, answer) => {
    const [year, month, day] = answer.split("-");
    add(id + "_year", year);
    add(id + "_month", String(Number(month)));
    add(id + "_day", String(Number(day)));
  };
  const addTime = (id, answer) => {
    const [hour, minute] = answer.split(":");
    add(id + "_hour", hour);
    add(id + "_minute", minute);
  };

  const hourly = ride.trip === "Hourly";
  const stops = [ride.stop_1, ride.stop_2, ride.stop_3].filter(Boolean);
  // The Google Form has no questions for these, so they go with the drop-off.
  let dropoff = ride.dropoff_location;
  if (stops.length) dropoff += ` (Stops on the way: ${stops.join("; ")})`;
  // Two SUVs: the form's passenger question only goes up to 6.
  const twoSuvs = String(ride.vehicles) === "2";
  if (twoSuvs) dropoff += ` (2 SUVs, ${ride.passengers || "?"} passengers, ${ride.bags || "0"} bags)`;
  // Paid on the website: tells the Google Form automation not to ask for payment.
  if (ride.booking) dropoff += ` (Paid online, booking ${ride.booking})`;

  // Google Forms only keeps answers from the pages listed in pageHistory.
  // Pages: 0 main, 1 return trip, 2 hourly, 3 airport pickup, 4 trip details,
  // 5 service type (no longer shown on the form), 6 bikes, 7 skis.
  const pages = [0];

  add("627098971", ride.name);
  add("436956643", ride.phone);
  add("1373029526", ride.email);
  add("507164029", ride.pickup_location);
  add("608917184", dropoff);
  // Pickup date and time are on the first page, before the trip type.
  addDate("376249933", ride.pickup_date);
  addTime("2066375753", ride.pickup_time);
  add("1879706732", hourly ? "Hourly (chauffeur stays with you)" : ride.trip);

  if (ride.trip === "Round Trip") {
    pages.push(1);
    addDate("1369051106", ride.return_date);
    addTime("1063675679", ride.return_time);
    add("1342354058", ride.return_pickup || ride.dropoff_location);
    add("1104115918", ride.return_dropoff || ride.pickup_location);
  }

  if (hourly) {
    pages.push(2);
    add("417450197", ride.hours);
  }

  if (ride.flight) {
    pages.push(3);
    add("1169044446", ride.flight);
  }

  pages.push(4);
  add("1145011044", twoSuvs && Number(ride.passengers) > 6 ? "6" : ride.passengers);
  // The form lists 0 to 6 bags; more come with two SUVs, in the drop-off.
  add("1995468962", twoSuvs && Number(ride.bags) > 6 ? "6" : ride.bags);

  const equipment = ride.equipment;
  if (equipment === "other") {
    add("586203970", "__other_option__");
    add("586203970.other_option_response", ride.other_request);
  } else {
    add("586203970", equipment);
  }

  if (ride.service_type) {
    pages.push(5);
    add("1599227782", ride.service_type);
  }
  if (equipment === "Bicycle Rack") {
    pages.push(6);
    add("2026733506", ride.bike_count);
  }
  if (equipment === "Ski & Snowboard Rack") {
    pages.push(7);
    add("2048537163", ride.ski_count);
  }

  data.append("fvv", "1");
  data.append("pageHistory", pages.join(","));
  return data;
}
