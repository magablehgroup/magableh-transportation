#!/usr/bin/env python3
"""Builds the service pages (logan-airport-car-service.html and others) and sitemap.xml.

Edit the PAGES list below, then run:  python3 tools/build-pages.py
Each page gets its own title, description, text, questions and answers, and a
booking button, so Google can match it to what people search for.
"""
import html
import json
import os

SITE = "https://magablehtransportation.com"
PHONE = "(351) 201-2581"
TEL = "+13512012581"
UPDATED = "2026-12-30"
ROOT = os.path.join(os.path.dirname(__file__), "..")

# Shown at the bottom of every page, so each page links to the others.
NAV = [
    ("logan-airport-car-service", "Logan Airport Car Service"),
    ("jfk-airport-car-service", "Boston to JFK, LaGuardia & Newark"),
    ("private-jet-car-service", "Private Jet & FBO Transfers"),
    ("boston-chauffeur-service", "Luxury Chauffeur Service"),
    ("executive-car-service", "Executive & Corporate Car Service"),
    ("hourly-chauffeur-service", "Hourly Chauffeur Service"),
]

PAGES = [
    {
        "slug": "logan-airport-car-service",
        "title": "Logan Airport Car Service | Luxury SUV to & from BOS | Magableh Transportation",
        "description": "Private luxury SUV car service to and from Boston Logan Airport. Flight tracking, 30 minutes free waiting after landing, up to 6 passengers. See your price instantly and book online.",
        "h1": "Logan Airport Car Service",
        "lead": "Private, on-time rides to and from Boston Logan International Airport (BOS) in a black Chevrolet Suburban RST, with your price shown instantly before you book.",
        "sections": [
            ("Airport rides without the stress", [
                "Whether you are catching an early flight or landing late at night, your chauffeur plans the trip around your flight, not the other way around. We track your flight, so if you land early or late, your pickup moves with it.",
                "Every ride is private: no shared vans, no surge pricing and no waiting at a taxi line. Just you, your group and your luggage in a clean, quiet SUV.",
            ]),
            ("What's included", [
                ["Flight tracking on every airport pickup",
                 "30 minutes of free waiting after your flight lands",
                 "Room for up to 6 passengers and their luggage",
                 "Child car seats available ($15 each)",
                 "Upfront price shown before you book, with no hidden fees (tolls and parking are billed at cost)"],
            ]),
            ("Where we pick up", [
                "We drive to and from Logan from Boston, Cambridge, the North Shore, the South Shore, MetroWest, Cape Cod, New Hampshire, Rhode Island and the rest of New England. A ride from downtown Boston to Logan starts at $100.",
            ]),
        ],
        "faq": [
            ("How much is a car service from Boston to Logan Airport?",
             "Rides from downtown Boston to Logan start at $100. For any other address, enter your pickup and drop-off on our website and you will see your exact price instantly, based on distance and predicted traffic for your pickup time."),
            ("What happens if my flight is delayed?",
             "We track your flight and adjust your pickup time automatically. Airport pickups include 30 minutes of free waiting after your flight lands."),
            ("How many passengers and bags fit?",
             "Our Chevrolet Suburban RST seats up to 6 passengers and has room for their luggage. Tell us how many bags you have when you book."),
            ("How far ahead should I book?",
             "Online booking needs at least 3 hours' notice. For a sooner ride, call or text " + PHONE + "."),
        ],
        "service": "Airport transfer",
    },
    {
        "slug": "jfk-airport-car-service",
        "title": "Boston to JFK Car Service | LaGuardia & Newark | Magableh Transportation",
        "description": "Private luxury SUV car service from Boston and New England to JFK, LaGuardia (LGA) and Newark (EWR) airports and New York City. Door to door, nonstop. See your price instantly.",
        "h1": "Boston to JFK, LaGuardia & Newark Car Service",
        "lead": "Travel door to door from Boston and anywhere in New England to JFK, LaGuardia, Newark or Manhattan in one private SUV. No trains, no transfers, no rushing through stations with luggage.",
        "sections": [
            ("Nonstop, door to door", [
                "Leave from your front door and get dropped off right at your terminal. It's ideal for international flights from JFK, for families with luggage, and for anyone who would rather work or rest than drive four hours on I-95.",
                "We plan the drive with predicted traffic for your exact departure time, so you arrive with time to spare.",
            ]),
            ("Airports and places we drive to", [
                ["John F. Kennedy International Airport (JFK)",
                 "LaGuardia Airport (LGA)",
                 "Newark Liberty International Airport (EWR)",
                 "Westchester County Airport (HPN) and Teterboro (TEB)",
                 "Manhattan, Brooklyn, Long Island and the rest of New York and New Jersey"],
            ]),
            ("Coming home to Boston", [
                "We also pick you up at JFK, LaGuardia or Newark and drive you home to Boston or anywhere in New England. We track your flight and wait 30 minutes after landing at no charge.",
            ]),
        ],
        "faq": [
            ("How much is a car service from Boston to JFK?",
             "A one-way ride from downtown Boston to JFK is usually about $1,000 to $1,100 for the whole SUV, for up to 6 passengers. Your exact price depends on your pickup address and the predicted traffic for your departure time, and you can see it instantly on our website."),
            ("How long is the drive from Boston to JFK?",
             "Usually about 4 to 5 hours, longer at rush hour. We plan your departure so you reach the airport with plenty of time before your flight."),
            ("Do you also go to LaGuardia and Newark?",
             "Yes. We drive to and from JFK, LaGuardia, Newark, Westchester, Teterboro and anywhere in New York City."),
        ],
        "service": "Long-distance airport transfer",
    },
    {
        "slug": "private-jet-car-service",
        "title": "Private Jet Car Service | Hanscom, Beverly, Norwood & Logan FBOs | Magableh Transportation",
        "description": "Luxury SUV chauffeur service for private jet flights at Hanscom Field, Beverly Regional, Norwood, Logan FBOs, Manchester, Teterboro and other private airports. Discreet, on time.",
        "h1": "Private Jet & FBO Car Service",
        "lead": "Discreet, on-time luxury SUV service to and from private aviation terminals (FBOs) and private airports around Boston, New England and New York.",
        "sections": [
            ("Built around your flight", [
                "Private flights move fast and schedules change. Share your flight details when you book, and we keep in touch by text so we are ready when your aircraft is. Your chauffeur handles your luggage while you step straight from the plane to a warm, quiet SUV.",
            ]),
            ("Private airports we serve", [
                ["Laurence G. Hanscom Field (BED), Bedford, MA",
                 "Beverly Regional Airport (BVY), Beverly, MA",
                 "Norwood Memorial Airport (OWD), Norwood, MA",
                 "Boston Logan (BOS) private aviation terminals",
                 "Lawrence Municipal (LWM), Plymouth Municipal (PYM) and Worcester Regional (ORH)",
                 "Cape Cod Gateway Airport (HYA), Hyannis",
                 "Manchester-Boston Regional (MHT) and Portsmouth International at Pease (PSM), NH",
                 "Rhode Island T.F. Green (PVD)",
                 "Teterboro (TEB) and Westchester County (HPN) for New York"],
            ]),
            ("Why travelers choose us", [
                ["Privacy: one client per ride, no shared vehicles",
                 "A clean black Chevrolet Suburban RST with room for 6 passengers and luggage",
                 "Owner-led service: you can always reach us directly",
                 "Upfront pricing, with monthly invoicing available for companies and flight departments"],
            ]),
        ],
        "faq": [
            ("Can you meet us at the FBO?",
             "Yes. Tell us the airport and the FBO when you book, and add your flight or tail number. We coordinate the pickup by text and adjust if your arrival time changes."),
            ("Do you offer accounts for flight departments and companies?",
             "Yes. We offer business accounts with monthly invoicing for frequent travelers, companies and flight departments. Contact us to set one up."),
            ("Which private airports do you cover?",
             "Hanscom Field, Beverly, Norwood, Logan's private terminals, Lawrence, Plymouth, Worcester, Hyannis, Manchester, Portsmouth, Providence, Teterboro and Westchester, plus any other airport you can drive to in New England or New York."),
        ],
        "service": "Private aviation ground transportation",
    },
    {
        "slug": "boston-chauffeur-service",
        "title": "Luxury Chauffeur Service Boston | Private & Premium SUV | Magableh Transportation",
        "description": "Premium private chauffeur service in Boston and the North Shore. Luxury black Suburban SUV for airport rides, nights out, weddings, appointments and long-distance trips. Book online.",
        "h1": "Luxury Private Chauffeur Service in Boston",
        "lead": "A premium, private chauffeur experience in Boston, the North Shore and across New England, in a clean black Chevrolet Suburban RST, with a professional chauffeur and an upfront price.",
        "sections": [
            ("Private, premium, personal", [
                "Our business is built on one idea: the ride should feel as good as the destination. Every trip is private, planned with time to spare, and handled by a courteous professional chauffeur. We are a locally owned, owner-led company, not a call center, so you can always reach us directly.",
            ]),
            ("Popular rides", [
                ["Airport transfers to Logan, JFK and private airports",
                 "Dinners, nights out and concerts in Boston",
                 "Weddings, anniversaries and special occasions",
                 "Medical appointments and hospital visits, with the chauffeur waiting if you need",
                 "Day trips to Cape Cod, New Hampshire, Maine and New York"],
            ]),
            ("Clear, honest pricing", [
                "See your full price instantly before you book: no surge pricing and no hidden fees. Only tolls, parking and extra waiting are added after your ride, at cost.",
            ]),
        ],
        "faq": [
            ("What vehicle will pick me up?",
             "A black Chevrolet Suburban RST, seating up to 6 passengers with room for luggage."),
            ("Do you serve the North Shore?",
             "Yes. We are based on the North Shore and drive throughout Boston, the North and South Shores, MetroWest, Cape Cod and all of New England."),
            ("Can I book a chauffeur for several hours?",
             "Yes. Hourly service keeps your chauffeur with you for appointments, events or a day out. See our hourly chauffeur service."),
        ],
        "service": "Private chauffeur service",
    },
    {
        "slug": "executive-car-service",
        "title": "Executive Car Service Boston | Corporate Transportation | Magableh Transportation",
        "description": "Executive and corporate car service in Boston and New England. Punctual, discreet luxury SUV rides for executives, clients and teams, with business accounts and monthly invoicing.",
        "h1": "Executive & Corporate Car Service",
        "lead": "Punctual, discreet transportation for executives, clients and teams in Boston and across New England, with business accounts and monthly invoicing.",
        "sections": [
            ("Reliable for business", [
                "When the meeting matters, the ride has to be right. Every pickup is planned with time to spare, using predicted traffic for the exact time of your trip. Your chauffeur is professional, quiet when you need to work, and ready when you are.",
            ]),
            ("Corporate travel we handle", [
                ["Airport transfers for executives and visiting clients",
                 "Roadshows and multi-stop meeting days",
                 "Conferences, hotels and client dinners",
                 "Trips between Boston, Providence, Hartford and New York"],
            ]),
            ("Business accounts", [
                "Companies, assistants and travel agencies can open a business account for priority booking and monthly invoicing. We arrange rates for regular service directly with you.",
            ]),
        ],
        "faq": [
            ("Do you offer monthly invoicing?",
             "Yes. Business accounts can be invoiced monthly. Request an account on our website and we will contact you."),
            ("Can one account book rides for several people?",
             "Yes. Assistants and travel managers can book rides for executives, guests and teams under one account."),
        ],
        "service": "Executive car service",
    },
    {
        "slug": "hourly-chauffeur-service",
        "title": "Hourly Chauffeur Service Boston | As-Directed SUV | Magableh Transportation",
        "description": "Hire a private chauffeur by the hour in Boston and New England. Your luxury SUV and chauffeur stay with you for meetings, appointments, events and day trips. 3-hour minimum.",
        "h1": "Hourly Chauffeur Service",
        "lead": "Keep a private chauffeur and luxury SUV with you for as long as you need: for a day of meetings, a medical appointment, a wedding or a day trip.",
        "sections": [
            ("Your chauffeur, on your schedule", [
                "With hourly (as-directed) service, your chauffeur waits for you and drives you wherever you need to go, with as many stops as you like. No rebooking, no waiting for a car to arrive.",
                "Hourly service is $125 per hour, with a 3-hour minimum, for the whole SUV and up to 6 passengers.",
            ]),
            ("Great for", [
                ["Multi-stop business days and roadshows",
                 "Medical appointments where you would like the car to wait",
                 "Weddings, proms and special events",
                 "Shopping trips, tours and day trips around New England"],
            ]),
        ],
        "faq": [
            ("How much does an hourly chauffeur cost?",
             "$125 per hour with a 3-hour minimum, for up to 6 passengers. Tolls and parking are billed at cost."),
            ("Can I add stops?",
             "Yes. During hourly service you can stop as often as you like."),
        ],
        "service": "Hourly chauffeur service",
    },
]


def esc(text):
    return html.escape(text, quote=True)


def block(item):
    if isinstance(item, list):
        return "<ul>" + "".join("<li>" + esc(li) + "</li>" for li in item) + "</ul>"
    return "<p>" + esc(item) + "</p>"


def build(page):
    url = SITE + "/" + page["slug"]
    sections = "".join(
        "<h2>" + esc(head) + "</h2>" + "".join(block(i) for i in items)
        for head, items in page["sections"]
    )
    faq = "".join(
        '<details class="seo-faq"><summary>' + esc(q) + "</summary><p>" + esc(a) + "</p></details>"
        for q, a in page["faq"]
    )
    others = " · ".join(
        '<a href="/' + slug + '">' + esc(name) + "</a>" for slug, name in NAV if slug != page["slug"]
    )
    data = [
        {
            "@context": "https://schema.org",
            "@type": "Service",
            "name": page["h1"],
            "serviceType": page["service"],
            "description": page["description"],
            "url": url,
            "provider": {"@id": SITE + "/#business"},
            "areaServed": ["Massachusetts", "New Hampshire", "Rhode Island", "Connecticut",
                           "Maine", "Vermont", "New York", "New Jersey"],
        },
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
                for q, a in page["faq"]
            ],
        },
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
                {"@type": "ListItem", "position": 2, "name": page["h1"], "item": url},
            ],
        },
    ]
    return f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta content="width=device-width, initial-scale=1.0" name="viewport" />
    <title>{esc(page["title"])}</title>
    <meta name="description" content="{esc(page["description"])}" />
    <link rel="canonical" href="{url}" />
    <meta name="theme-color" content="#0b0d24" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="{esc(page["title"])}" />
    <meta property="og:description" content="{esc(page["description"])}" />
    <meta property="og:url" content="{url}" />
    <meta property="og:image" content="{SITE}/assets/img/fleet/suburban-front.png" />
    <link href="assets/img/logo/favicon.svg" rel="icon" type="image/svg+xml" />
    <link href="assets/img/favicon.png" rel="icon" type="image/png" />
    <link href="assets/img/apple-touch-icon.png" rel="apple-touch-icon" />
    <link href="https://fonts.googleapis.com" rel="preconnect" />
    <link href="https://fonts.gstatic.com" rel="preconnect" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,300;0,400;0,500;0,700;1,400&family=Poppins:wght@400;500;600;700&family=Quicksand:wght@500;600;700&display=swap" rel="stylesheet" />
    <link href="assets/vendor/bootstrap/css/bootstrap.min.css" rel="stylesheet" />
    <link href="assets/vendor/bootstrap-icons/bootstrap-icons.css" rel="stylesheet" />
    <link href="assets/css/main.css" rel="stylesheet" />
    <script type="application/ld+json">{json.dumps(data, ensure_ascii=False)}</script>
  </head>

  <body class="legal-page seo-page">
    <header class="header d-flex align-items-center sticky-top">
      <div class="header-container container-fluid container-xl position-relative d-flex align-items-center justify-content-between">
        <a href="/" class="logo d-flex align-items-center">
          <img src="assets/img/logo/magableh-logo-horizontal-gold.svg" alt="Magableh Transportation" />
        </a>
        <a href="/#contact" class="btn-getstarted legal-book">Book Your Ride</a>
      </div>
    </header>

    <main class="main">
      <section class="section legal">
        <div class="container">
          <article class="legal-body">
            <h1>{esc(page["h1"])}</h1>
            <p class="seo-lead">{esc(page["lead"])}</p>
            <div class="seo-cta">
              <a href="/#contact" class="seo-btn">See My Price &amp; Book</a>
              <a href="tel:{TEL}" class="seo-btn seo-btn-outline"><i class="bi bi-telephone"></i> Call or Text {PHONE}</a>
            </div>
            {sections}
            <h2>Questions</h2>
            {faq}
            <div class="seo-cta seo-cta-end">
              <p>See your exact price in seconds, with no account needed.</p>
              <a href="/#contact" class="seo-btn">Get My Instant Price</a>
            </div>
            <p class="seo-more"><strong>More services:</strong> {others}</p>
          </article>
        </div>
      </section>
    </main>

    <footer class="footer position-relative dark-background">
      <div class="container copyright text-center py-4">
        <p>© <span class="copyright-year">2026</span> <strong class="px-1 sitename">Magableh Group LLC</strong> <span>All rights reserved.</span></p>
        <p class="legal-links">
          <a href="/">Home</a> · <a href="/privacy">Privacy Policy</a> ·
          <a href="/terms">Terms of Service</a> ·
          <a href="tel:{TEL}">{PHONE}</a>
        </p>
      </div>
    </footer>
    <script>document.querySelectorAll(".copyright-year").forEach(function(e){{e.textContent=new Date().getFullYear()}})</script>
  </body>
</html>
"""


def main():
    for page in PAGES:
        with open(os.path.join(ROOT, page["slug"] + ".html"), "w") as f:
            f.write(build(page))
    urls = [""] + [p["slug"] for p in PAGES] + ["privacy", "terms"]
    with open(os.path.join(ROOT, "sitemap.xml"), "w") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in urls:
            f.write(f"  <url><loc>{SITE}/{u}</loc><lastmod>{UPDATED}</lastmod></url>\n")
        f.write("</urlset>\n")
    print("Built", len(PAGES), "pages and sitemap.xml")


if __name__ == "__main__":
    main()
