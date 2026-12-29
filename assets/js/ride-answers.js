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

  // The Google Form has no hourly option, so an hourly booking is sent as a
  // one-way trip with the hours written next to the drop-off location.
  const hourly = ride.trip === "Hourly";
  const stops = [ride.stop_1, ride.stop_2, ride.stop_3].filter(Boolean);
  // The Google Form has no questions for these, so they go with the drop-off.
  let dropoff = ride.dropoff_location;
  if (stops.length) dropoff += ` (Stops on the way: ${stops.join("; ")})`;
  if (hourly) dropoff += ` (Hourly service: ${ride.hours} hours)`;
  // Paid on the website: tells the Google Form automation not to ask for payment.
  if (ride.booking) dropoff += ` (Paid online, booking ${ride.booking})`;

  // Google Forms only keeps answers from the pages listed in pageHistory.
  const pages = [0];

  add("627098971", ride.name);
  add("436956643", ride.phone);
  add("1373029526", ride.email);
  add("507164029", ride.pickup_location);
  add("608917184", dropoff);
  add("1879706732", hourly ? "One-Way Trip" : ride.trip);

  if (ride.trip === "Round Trip") {
    pages.push(1);
    addDate("1369051106", ride.return_date);
    addTime("1063675679", ride.return_time);
    add("1342354058", ride.return_pickup || ride.dropoff_location);
    add("1104115918", ride.return_dropoff || ride.pickup_location);
  }

  pages.push(2);
  addDate("376249933", ride.pickup_date);
  addTime("2066375753", ride.pickup_time);
  add("1145011044", ride.passengers);
  add("1599227782", ride.service_type);

  const equipment = ride.equipment;
  if (equipment === "other") {
    add("586203970", "__other_option__");
    add("586203970.other_option_response", ride.other_request);
  } else {
    add("586203970", equipment);
  }

  if (equipment === "Ski & Snowboard Rack") {
    add("2048537163", ride.ski_count);
  } else {
    pages.push(3);
    if (equipment === "Bicycle Rack") add("2026733506", ride.bike_count);
  }
  pages.push(4);

  data.append("fvv", "1");
  data.append("pageHistory", pages.join(","));
  return data;
}
