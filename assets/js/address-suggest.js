/**
 * Address suggestions for the booking form.
 *
 * Every input with data-places gets a dropdown of matching places (from
 * Google, through /api/places in src/worker.js), limited to New England and
 * New York. Picking one fills in the full address and stores Google's place
 * ID in a hidden "<name>_place" field, so the price uses that exact place.
 */
export function addressSuggestions(form) {
  let on = true;
  form.querySelectorAll("input[data-places]").forEach((input, n) => setUp(input, n));

  function setUp(input, n) {
    const wrap = input.parentElement;
    wrap.classList.add("places-wrap");

    const placeId = document.createElement("input");
    placeId.type = "hidden";
    placeId.name = input.name + "_place";
    wrap.append(placeId);

    const list = document.createElement("ul");
    list.className = "places-list";
    list.id = `places-${n}`;
    list.setAttribute("role", "listbox");
    list.hidden = true;
    wrap.append(list);

    const check = document.createElement("i");
    check.className = "bi bi-check-circle-fill places-check";
    check.title = "Address confirmed";
    wrap.append(check);

    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");

    let session = newSession();
    let items = [];
    let active = -1;
    let timer;
    let asked = 0;

    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    }

    function highlight(i) {
      active = i;
      list.querySelectorAll("[role=option]").forEach((li, j) => {
        li.classList.toggle("active", j === i);
        li.setAttribute("aria-selected", String(j === i));
      });
      if (i >= 0) input.setAttribute("aria-activedescendant", `${list.id}-${i}`);
      else input.removeAttribute("aria-activedescendant");
    }

    function choose(i) {
      const place = items[i];
      if (!place) return;
      input.value = place.text.replace(/, USA$/, "");
      placeId.value = place.id;
      wrap.classList.add("is-confirmed");
      input.setCustomValidity("");
      session = newSession(); // a pick ends Google's typing session
      close();
    }

    function show(suggestions) {
      items = suggestions;
      if (!items.length || document.activeElement !== input) return close();
      list.replaceChildren(
        ...items.map((place, i) => {
          const li = document.createElement("li");
          li.id = `${list.id}-${i}`;
          li.setAttribute("role", "option");
          li.setAttribute("aria-selected", "false");
          const main = document.createElement("strong");
          main.textContent = place.main;
          const more = document.createElement("small");
          more.textContent = place.secondary;
          li.append(main, more);
          // mousedown, not click, so the input does not lose focus first
          li.addEventListener("mousedown", (e) => {
            e.preventDefault();
            choose(i);
          });
          return li;
        }),
        googleCredit()
      );
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      highlight(-1);
    }

    async function ask() {
      const text = input.value.trim();
      if (!on || text.length < 3) return close();
      const mine = ++asked;
      try {
        const res = await fetch("/api/places", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ input: text, session }),
        });
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        if (mine === asked) show(data.suggestions || []);
      } catch {
        on = false; // suggestions unavailable: the form still works without them
        close();
      }
    }

    input.addEventListener("input", () => {
      placeId.value = "";
      wrap.classList.remove("is-confirmed");
      clearTimeout(timer);
      timer = setTimeout(ask, 250);
    });

    input.addEventListener("keydown", (e) => {
      if (list.hidden) return;
      const count = items.length;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        highlight((active + 1) % count);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        highlight(active <= 0 ? count - 1 : active - 1);
      } else if (e.key === "Enter" && active >= 0) {
        e.preventDefault(); // pick the place instead of sending the form
        choose(active);
      } else if (e.key === "Escape") {
        close();
      }
    });

    input.addEventListener("blur", () => setTimeout(close, 100));
  }
}

function googleCredit() {
  const li = document.createElement("li");
  li.className = "places-credit";
  li.setAttribute("aria-hidden", "true");
  li.textContent = "Suggestions powered by Google";
  return li;
}

function newSession() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
}
