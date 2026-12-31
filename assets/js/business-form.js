/**
 * "Request a Business Account" form: sends the answers to the business
 * account Google Form (created by createBusinessForm in the Apps Script),
 * which emails each request to the owner.
 *
 * The entry numbers must match that Google Form's questions.
 */
const FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSd2nY97bHlLrQvhrtoF0jPYR3yKAU07G9C6uRYTwBl2vwTnsg/formResponse";
const ENTRIES = {
  company: "952141777",
  name: "818320490",
  email: "1870796155",
  phone: "133979185",
  type: "460429006",
  rides: "625616517",
  invoice: "361346304",
  message: "327064523",
};

const form = document.getElementById("business-form");
if (form) {
  const error = document.getElementById("business-error");
  const success = document.getElementById("business-success");
  const button = form.querySelector("button[type=submit]");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    error.hidden = true;
    button.disabled = true;
    button.querySelector("span").textContent = "Sending…";

    const answers = new FormData(form);
    // The Google Form has no question for this, so it goes with the message.
    const vehicles = String(answers.get("vehicles") || "").trim();
    if (vehicles) {
      const message = String(answers.get("message") || "").trim();
      answers.set("message", "SUVs needed at the same time: " + vehicles + (message ? "\n\n" + message : ""));
    }
    const data = new URLSearchParams();
    for (const [field, entry] of Object.entries(ENTRIES)) {
      const value = String(answers.get(field) || "").trim();
      if (value) data.append("entry." + entry, value);
    }
    try {
      // Google does not let other sites read its reply, so only a failed
      // connection can be detected here.
      await fetch(FORM_URL, { method: "POST", mode: "no-cors", credentials: "omit", body: data });
      form.hidden = true;
      success.hidden = false;
      success.focus();
    } catch {
      error.hidden = false;
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "Send Request";
    }
  });
}
