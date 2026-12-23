/**
 * Ride request form.
 * Sends answers to the "Magableh Transportation – Ride Request" Google Form.
 * The entry numbers and option texts must match that Google Form: if a question
 * is replaced or an option is reworded there, update it here and in index.html.
 */
(function () {
  "use strict";

  const FORM_URL =
    "https://docs.google.com/forms/d/e/1FAIpQLSdDfvepFXKKc2KBPg6l9vyUmAcKDWZB5Eao8sIrb5hki4qqow/formResponse";

  const form = document.querySelector("#ride-form");
  if (!form) return;

  const field = (name) => form.elements[name];
  const value = (name) => field(name).value.trim();
  const button = form.querySelector(".submit-btn");
  const buttonText = button.querySelector("span");
  const error = form.querySelector(".booking-error");
  const success = document.querySelector("#ride-success");

  function toggle(selector, show) {
    const group = form.querySelector(selector);
    group.hidden = !show;
    // Disabled fields are skipped by the browser's required-field checks.
    group.querySelectorAll("input, select").forEach((el) => {
      el.disabled = !show;
    });
  }

  function refresh() {
    const equipment = value("equipment");
    toggle("#return-trip", value("trip") === "Round Trip");
    toggle("#bike-count", equipment === "Bicycle Rack");
    toggle("#ski-count", equipment === "Ski & Snowboard Rack");
    toggle("#other-request", equipment === "other");
    field("return_date").min = value("pickup_date") || field("pickup_date").min;
  }

  function checkTimes() {
    const pickup = new Date(value("pickup_date") + "T" + value("pickup_time"));
    field("pickup_time").setCustomValidity(
      pickup < new Date() ? "Please choose a pickup time in the future." : ""
    );

    const back = new Date(value("return_date") + "T" + value("return_time"));
    field("return_time").setCustomValidity(
      value("trip") === "Round Trip" && back <= pickup
        ? "Please choose a return time after your pickup time."
        : ""
    );
  }

  function buildAnswers() {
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

    // Google Forms only keeps answers from the pages listed in pageHistory.
    const pages = [0];

    add("627098971", value("name"));
    add("436956643", value("phone"));
    add("1373029526", value("email"));
    add("507164029", value("pickup_location"));
    add("608917184", value("dropoff_location"));
    add("1879706732", value("trip"));

    if (value("trip") === "Round Trip") {
      pages.push(1);
      addDate("1369051106", value("return_date"));
      addTime("1063675679", value("return_time"));
      add("1342354058", value("return_pickup") || value("dropoff_location"));
      add("1104115918", value("return_dropoff") || value("pickup_location"));
    }

    pages.push(2);
    addDate("376249933", value("pickup_date"));
    addTime("2066375753", value("pickup_time"));
    add("1145011044", value("passengers"));
    add("1599227782", value("service_type"));

    const equipment = value("equipment");
    if (equipment === "other") {
      add("586203970", "__other_option__");
      add("586203970.other_option_response", value("other_request"));
    } else {
      add("586203970", equipment);
    }

    if (equipment === "Ski & Snowboard Rack") {
      add("2048537163", value("ski_count"));
    } else {
      pages.push(3);
      if (equipment === "Bicycle Rack") add("2026733506", value("bike_count"));
    }
    pages.push(4);

    data.append("fvv", "1");
    data.append("pageHistory", pages.join(","));
    return data;
  }

  const now = new Date();
  field("pickup_date").min = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  function checkPhone() {
    const digits = value("phone").replace(/\D/g, "");
    field("phone").setCustomValidity(
      value("phone") && digits.length < 10
        ? "Please enter a full phone number, including area code."
        : ""
    );
  }

  form.addEventListener("input", () => {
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
    if (!form.reportValidity()) return;

    error.hidden = true;
    button.disabled = true;
    buttonText.textContent = "Sending…";

    try {
      // Google does not let other sites read its reply, so only a failed
      // connection can be detected here.
      await fetch(FORM_URL, {
        method: "POST",
        mode: "no-cors",
        credentials: "omit",
        body: buildAnswers(),
      });
      form.hidden = true;
      document.querySelector("#contact .form-header p").hidden = true;
      success.hidden = false;
      success.focus();
    } catch (e) {
      error.hidden = false;
      button.disabled = false;
      buttonText.textContent = "Request Ride";
    }
  });
})();
