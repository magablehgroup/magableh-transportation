/**
 * Google reviews.
 * Shows the business's live Google rating and latest reviews in the #reviews
 * section, from /api/reviews (src/worker.js), which asks Google with the
 * server's key and caches the answer for 6 hours. New reviews are written on
 * Google (the "Write a Review" button), so every review lives in one place.
 * Google returns at most 5 reviews; "See All Reviews on Google" shows the rest.
 * If nothing comes back, the section keeps its rating and buttons.
 */
(function () {
  "use strict";

  const section = document.querySelector("#reviews");
  if (!section) return;

  const grid = section.querySelector(".reviews-grid");
  const score = section.querySelector(".reviews-score");
  const allLink = section.querySelector(".reviews-all");

  function stars(rating) {
    const full = Math.round(rating);
    return "★★★★★".slice(0, full) + "☆☆☆☆☆".slice(0, 5 - full);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function card(review) {
    const item = el("article", "review-card");
    const head = el("div", "review-head");
    if (/^https:\/\//.test(review.photo)) {
      const img = el("img", "review-photo");
      img.src = review.photo;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      head.append(img);
    }
    const who = el("div");
    const linked = /^https:\/\//.test(review.authorUrl);
    const name = el(linked ? "a" : "span", "review-name", review.author);
    if (linked) {
      name.href = review.authorUrl;
      name.target = "_blank";
      name.rel = "noopener";
    }
    who.append(name, el("div", "review-time", review.when));
    head.append(who);

    const rating = el("div", "review-stars", stars(review.rating));
    rating.setAttribute("aria-label", review.rating + " out of 5 stars");

    item.append(head, rating, el("p", "review-text", review.text));
    return item;
  }

  async function load() {
    const res = await fetch("/api/reviews");
    if (!res.ok) return;
    const data = await res.json();

    if (data.rating) {
      const value = data.rating.toFixed(1);
      score.querySelector(".reviews-average").textContent = value;
      score.querySelector(".reviews-stars").textContent = stars(data.rating);
      score.querySelector(".reviews-count").textContent =
        data.count + " Google review" + (data.count === 1 ? "" : "s");
      document.querySelectorAll(".hero-rating-value").forEach((n) => (n.textContent = value));
      document.querySelectorAll(".hero-rating-stars").forEach((n) => (n.textContent = stars(data.rating)));
    }
    if (/^https:\/\//.test(data.url || "")) allLink.href = data.url;

    const list = (data.reviews || []).filter((r) => r.text);
    list.forEach((r) => grid.append(card(r)));
    section.querySelector(".reviews-attribution").hidden = list.length === 0;
  }

  // Ask only when the section is about to scroll into view.
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        load().catch((e) => console.warn("Google reviews:", e));
      }
    },
    { rootMargin: "600px" }
  );
  observer.observe(section);
})();
