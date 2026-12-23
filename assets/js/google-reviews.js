/**
 * Google reviews.
 * Shows the business's rating and latest Google reviews in the #reviews section.
 * New reviews are written on Google (the "Write a Review" button), so every
 * review lives in one place and appears both on Google and on this page.
 *
 * Setup (once):
 *  1. GOOGLE_API_KEY: a Google Maps Platform key with "Maps JavaScript API"
 *     and "Places API (New)" turned on. Restrict it to this website's domain
 *     (HTTP referrers) in Google Cloud Console, since it is visible in the page.
 *  2. PLACE_ID: the business's Place ID (starts with "ChIJ"), found with
 *     https://developers.google.com/maps/documentation/places/web-service/place-id
 * Until both are filled in, the section still shows the review buttons.
 * Google returns at most 5 reviews; "See All Reviews on Google" shows the rest.
 */
(function () {
  "use strict";

  const GOOGLE_API_KEY = "";
  const PLACE_ID = "";

  const section = document.querySelector("#reviews");
  if (!section || !GOOGLE_API_KEY || !PLACE_ID) return;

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
    const author = review.authorAttribution || {};
    const item = el("article", "review-card");

    const head = el("div", "review-head");
    if (author.photoURI) {
      const img = el("img", "review-photo");
      img.src = author.photoURI;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      head.append(img);
    }
    const who = el("div");
    const name = author.uri ? el("a", "review-name") : el("span", "review-name");
    name.textContent = author.displayName || "Google user";
    if (author.uri) {
      name.href = author.uri;
      name.target = "_blank";
      name.rel = "noopener";
    }
    who.append(name, el("div", "review-time", review.relativePublishTimeDescription || ""));
    head.append(who);

    const rating = el("div", "review-stars", stars(review.rating || 0));
    rating.setAttribute("aria-label", (review.rating || 0) + " out of 5 stars");

    item.append(head, rating, el("p", "review-text", review.text || ""));
    return item;
  }

  async function load() {
    const { Place } = await google.maps.importLibrary("places");
    const place = new Place({ id: PLACE_ID });
    await place.fetchFields({
      fields: ["rating", "userRatingCount", "reviews", "googleMapsURI"],
    });

    if (place.rating) {
      score.querySelector(".reviews-average").textContent = place.rating.toFixed(1);
      score.querySelector(".reviews-stars").textContent = stars(place.rating);
      score.querySelector(".reviews-count").textContent =
        place.userRatingCount + " Google review" + (place.userRatingCount === 1 ? "" : "s");
      const heroValue = document.querySelector(".hero-rating-value");
      if (heroValue) heroValue.textContent = place.rating.toFixed(1);
      const heroStars = document.querySelector(".hero-rating-stars");
      if (heroStars) heroStars.textContent = stars(place.rating);
    }
    if (place.googleMapsURI) allLink.href = place.googleMapsURI;

    const reviews = (place.reviews || []).filter((r) => r.text);
    reviews.forEach((r) => grid.append(card(r)));
    section.querySelector(".reviews-attribution").hidden = reviews.length === 0;
  }

  // Load the Maps script only when the section is about to scroll into view.
  function start() {
    window.__initGoogleReviews = () => load().catch((e) => console.warn("Google reviews:", e));
    const script = document.createElement("script");
    script.src =
      "https://maps.googleapis.com/maps/api/js?key=" +
      encodeURIComponent(GOOGLE_API_KEY) +
      "&v=weekly&loading=async&callback=__initGoogleReviews";
    script.async = true;
    document.head.append(script);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        start();
      }
    },
    { rootMargin: "600px" }
  );
  observer.observe(section);
})();
