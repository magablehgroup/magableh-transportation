/**
 * Ride request form.
 *
 * With online prices switched on (see src/worker.js), "See My Price" shows the
 * price, then "Book & Pay" opens Square's payment page. After payment Square
 * sends the customer back here and the server sends the ride to the Google Form.
 * Without online payment the ride is sent straight to the Google Form, as before.
 */
import { FORM_URL, googleFormAnswers } from "./ride-answers.js";
import { addressSuggestions } from "./address-suggest.js";

const form = document.querySelector("#ride-form");
if (form) start();

function start() {
  const field = (name) => form.elements[name];
  const value = (name) => field(name).value.trim();
  const button = form.querySelector(".final-btn");
  const buttonText = button.querySelector("span");
  const error = form.querySelector(".booking-error");
  const intro = document.querySelector("#contact .form-header p");
  const success = document.querySelector("#ride-success");
  const paid = document.querySelector("#ride-paid");
  const panel = document.querySelector("#ride-quote");
  const bookButton = panel.querySelector(".quote-book");
  const bookText = bookButton.querySelector("span");
  const quoteError = panel.querySelector(".quote-error");
  const ORDER_KEY = "magableh-order";
  const stepOne = form.querySelector("#step-one");
  const stepTwo = form.querySelector("#step-two");
  const nextButton = form.querySelector(".next-btn");
  const early = form.querySelector("#early-price");

  // Logan, JFK, LaGuardia, Newark, T.F. Green, Manchester, Hanscom and private jet terminals.
  const AIRPORT =
    /airport|terminal|\blogan\b|\b(BOS|JFK|LGA|EWR|PVD|MHT|BED|BVY|ORH|FBO)\b|la ?guardia|newark liberty|t\.? ?f\.? green|hanscom|jet ?(center|port)|signature (flight|aviation)|aviation/i;
  const isAirport = (text) => AIRPORT.test(text || "");

  let features = { quotes: false, payments: false };
  let submitLabel = "Request Ride";
  let nextLabel = "Continue";

  const money = (cents) =>
    cents === 0
      ? "Free"
      : "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function show(el) {
    el.hidden = false;
    el.focus();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggle(selector, on) {
    const group = form.querySelector(selector);
    group.hidden = !on;
    // Disabled fields are skipped by the browser's required-field checks.
    group.querySelectorAll("input, select").forEach((el) => {
      el.disabled = !on;
    });
  }

  function refresh() {
    const equipment = value("equipment");
    const roundTrip = value("trip") === "Round Trip";
    // Flight number only for airport pickups (and the flight home on a round trip).
    const flight =
      isAirport(value("pickup_location")) ||
      (roundTrip && isAirport(value("return_pickup") || value("dropoff_location")));
    toggle("#flight-field", flight);
    // Each SUV seats 6.
    const two = value("vehicles") === "2";
    form.querySelector(".vehicles-note").hidden = !two;
    // Passengers and bags: up to 6 with one SUV, up to 12 with two.
    const max = two ? 12 : 6;
    const limit = (select, first) => {
      const count = max - first + 1;
      if (select.options.length - 1 === count) return;
      const chosen = select.value;
      while (select.options.length > 1) select.remove(1);
      for (let n = first; n <= max; n++) select.add(new Option(String(n), String(n)));
      select.value = chosen !== "" && Number(chosen) <= max ? chosen : "";
    };
    limit(field("passengers"), 1);
    limit(field("bags"), 0);
    toggle("#return-trip", value("trip") === "Round Trip");
    toggle("#hourly-hours", value("trip") === "Hourly");
    toggle("#bike-count", equipment === "Bicycle Rack");
    toggle("#ski-count", equipment === "Ski & Snowboard Rack");
    toggle("#other-request", equipment === "other");
    const stops = Number(value("stops")) || 0;
    toggle("#stop-fields", stops > 0);
    form.querySelectorAll(".stop-field").forEach((el) => {
      const on = Number(el.dataset.stop) <= stops;
      el.hidden = !on;
      el.querySelectorAll("input").forEach((i) => (i.disabled = !on));
    });
    field("return_date").min = value("pickup_date") || field("pickup_date").min;
    form.querySelector('label[for="rf-dropoff_location"]').textContent =
      value("trip") === "Hourly" ? "Final drop-off location" : "Drop-off location";
  }

  // Step 1 (where and when) is checked on its own. With online prices on,
  // the price shows first; the rest of the form opens with "Book This Ride".
  async function finishStepOne() {
    for (const el of stepOne.querySelectorAll("input, select")) {
      if (!el.reportValidity()) return;
    }
    if (!features.quotes) return openStepTwo();
    error.hidden = true;
    busy(nextButton, "Calculating…", true);
    try {
      showEarlyPrice(await api("/api/quote", ride()));
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
    }
    busy(nextButton, nextLabel, false);
  }

  function showEarlyPrice(q) {
    const trip = value("trip");
    let text = trip === "Hourly" ? value("hours") + " hours with your chauffeur"
      : trip === "Round Trip" ? "Round trip" : "One way";
    const m = trip === "One-Way Trip" && String(q.lines[0]?.label || "").match(/\(([^)]*)\)$/);
    if (m) text += " · " + m[1];
    if (value("vehicles") === "2") text += " · 2 SUVs";
    early.querySelector(".early-price-total").textContent = money(q.total);
    early.querySelector(".early-price-trip").textContent = text;
    early.querySelector(".early-price-book").hidden = !stepTwo.hidden;
    nextButton.parentElement.hidden = true;
    show(early);
  }

  function openStepTwo() {
    const airport = isAirport(value("pickup_location")) || isAirport(value("dropoff_location"));
    // Not asked: worked out from the trip, for our records.
    field("service_type").value = airport ? "Airport Transportation"
      : value("trip") === "Hourly" ? "Private Chauffeur" : "Luxury SUV Transportation";
    stepTwo.hidden = false;
    nextButton.parentElement.hidden = true;
    early.querySelector(".early-price-book").hidden = true;
    button.hidden = false;
    refresh();
    stepTwo.scrollIntoView({ behavior: "smooth", block: "start" });
    field("passengers").focus({ preventScroll: true });
  }

  early.querySelector(".early-price-book").addEventListener("click", openStepTwo);

  function checkTimes() {
    const pickup = new Date(value("pickup_date") + "T" + value("pickup_time"));
    // Matches NOTICE_HOURS in src/worker.js.
    const soon = new Date(Date.now() + 3 * 60 * 60 * 1000);
    field("pickup_time").setCustomValidity(
      pickup < new Date()
        ? "Please choose a pickup time in the future."
        : pickup < soon
          ? "Online booking needs at least 3 hours' notice. For a sooner ride, call or text (351) 201-2581."
          : ""
    );
    const back = new Date(value("return_date") + "T" + value("return_time"));
    field("return_time").setCustomValidity(
      value("trip") === "Round Trip" && back <= pickup
        ? "Please choose a return time after your pickup time."
        : ""
    );
  }

  function checkPhone() {
    const digits = value("phone").replace(/\D/g, "");
    field("phone").setCustomValidity(
      value("phone") && digits.length < 10
        ? "Please enter a full phone number, including area code."
        : ""
    );
  }

  const now = new Date();
  field("pickup_date").min = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  function ride() {
    // Disabled (hidden) fields are left out, as the form would.
    const data = {};
    for (const [k, v] of new FormData(form)) data[k] = String(v).trim();
    return data;
  }

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : {},
      body: body && JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  function busy(btn, label, on) {
    btn.disabled = on;
    btn.querySelector("span").textContent = label;
  }

  // ---- send to the Google Form (rides booked without online payment)
  async function sendRequest() {
    // Google does not let other sites read its reply, so only a failed
    // connection can be detected here.
    await fetch(FORM_URL, {
      method: "POST",
      mode: "no-cors",
      credentials: "omit",
      body: googleFormAnswers(ride()),
    });
    form.hidden = true;
    panel.hidden = true;
    intro.hidden = true;
    show(success);
  }

  // ---- price
  function renderQuote(q) {
    const list = panel.querySelector(".quote-lines");
    list.replaceChildren(
      ...q.lines.map((line) => {
        const li = document.createElement("li");
        const label = document.createElement("span");
        const amount = document.createElement("span");
        label.textContent = line.label;
        amount.textContent = money(line.amount);
        li.append(label, amount);
        return li;
      })
    );
    panel.querySelector(".quote-total strong").textContent = money(q.total);
    panel.querySelector(".quote-notes").replaceChildren(
      ...q.notes.map((note) => {
        const li = document.createElement("li");
        li.textContent = note;
        return li;
      })
    );
    quoteError.hidden = true;
    bookText.textContent = features.payments ? `Book & Pay ${money(q.total)}` : "Request This Ride";
    bookButton.querySelector("i").className = features.payments ? "bi bi-lock-fill" : "bi bi-send-fill";
    panel.querySelector(".quote-secure").hidden = !features.payments;
    form.hidden = true;
    show(panel);
  }

  form.addEventListener("input", (event) => {
    // A changed trip makes the price shown above out of date.
    if (!early.hidden && (stepOne.contains(event.target) || ["trip", "vehicles"].includes(event.target.name))) {
      early.hidden = true;
      if (stepTwo.hidden) nextButton.parentElement.hidden = false;
    }
    refresh();
    checkPhone();
    checkTimes();
  });
  refresh();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    checkPhone();
    checkTimes();
    if (stepTwo.hidden) return finishStepOne();
    if (!form.reportValidity()) return;

    error.hidden = true;
    busy(button, features.quotes ? "Calculating…" : "Sending…", true);
    try {
      if (features.quotes) renderQuote(await api("/api/quote", ride()));
      else await sendRequest();
    } catch (e) {
      error.textContent = features.quotes
        ? e.message
        : "Your request could not be sent. Check your internet connection and try again, or call (351) 201-2581.";
      error.hidden = false;
    }
    busy(button, submitLabel, false);
  });

  panel.querySelector(".quote-edit").addEventListener("click", () => {
    panel.hidden = true;
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  bookButton.addEventListener("click", async () => {
    if (bookButton.disabled) return;
    const label = bookText.textContent;
    quoteError.hidden = true;
    busy(bookButton, features.payments ? "Opening secure payment…" : "Sending…", true);
    try {
      if (features.payments) {
        const { url, orderId } = await api("/api/checkout", ride());
        localStorage.setItem(ORDER_KEY, orderId);
        window.location.href = url;
        return;
      }
      await sendRequest();
    } catch (e) {
      quoteError.textContent = e.message;
      quoteError.hidden = false;
    }
    busy(bookButton, label, false);
  });

  // ---- back from Square's payment page
  async function finishPayment() {
    const params = new URLSearchParams(location.search);
    if (params.get("booking") === "thanks") {
      // Paid from the link in our email: the ride is already booked.
      history.replaceState(null, "", location.pathname + "#contact");
      form.hidden = true;
      intro.hidden = true;
      paid.querySelector("p").firstChild.textContent =
        "Your ride is booked and paid. Square has emailed your receipt. Questions? Call ";
      show(paid);
      return;
    }
    if (params.get("booking") !== "paid") return;
    history.replaceState(null, "", location.pathname + "#contact");
    const orderId = localStorage.getItem(ORDER_KEY);
    if (!orderId) return;
    form.hidden = true;
    intro.hidden = true;
    try {
      const result = await api("/api/confirm", { orderId });
      if (result.paid) {
        localStorage.removeItem(ORDER_KEY);
        show(paid);
        return;
      }
    } catch (e) {
      /* shown below */
    }
    paid.querySelector("h4").textContent = "Thank you!";
    paid.querySelector("p").firstChild.textContent =
      "We couldn't confirm your payment automatically. If you paid, your Square receipt is in your email and we will confirm your ride shortly. ";
    show(paid);
  }

  // ---- which features are on
  api("/api/config")
    .then((f) => {
      features = f;
      if (f.quotes) {
        addressSuggestions(form);
        refresh(); // hide the new place fields of hidden questions
        submitLabel = f.payments ? "Review & Pay" : "Review & Book";
        buttonText.textContent = submitLabel;
        nextLabel = "See Prices";
        nextButton.querySelector("span").textContent = nextLabel;
        intro.textContent = "Enter your trip to see your price instantly. No account needed.";
      }
    })
    .catch(() => {})
    .finally(finishPayment);
}
