# Spike: can fare sites be scraped? (10 Dec 2026)

**Question (founder):** which flight sites could we collect fares from with our own nightly job?

**Method:** Read each site's `robots.txt`, the file where a site tells automated visitors what they may fetch, using an identified research user agent. Checked whether the site answers automated clients at all. Searched for each site's terms on automated access. **No fare or search pages were fetched**, because the project rule forbids scraping price providers.

## Results

| Site | Answers automated clients from a cloud server? | robots.txt on fare/search pages | Terms found |
|---|---|---|---|
| Google Flights | yes | Disallows `/travel/flights/search`, `/travel/flights/s/`, `/travel/flights/booking` | Terms (30 Jul 2026) ban automated access that breaks robots.txt. Google is suing a scraper (SerpApi) |
| MakeMyTrip | **no**: Akamai drops the connection, even for a real browser | could not read | not found in search |
| Goibibo | **no**, same | could not read | — |
| Yatra | **no**, same | could not read | — |
| IndiGo | **no**: error page | could not read | Use must follow IndiGo's published instructions. No explicit bot clause found |
| Air India | **no**: times out | could not read | Any use not authorised is prohibited |
| SpiceJet | **no**: secure connection fails | could not read | — |
| Cleartrip | yes | Disallows `/flights/search*`, `/flights/results/…`, `/api/` | — |
| EaseMyTrip | yes | Disallows `/flight-search/listing*`, `/cheap-flights/` | — |
| ixigo | yes | Disallows `/flights/search`, `/api/` | — |
| Skyscanner | yes | Disallows `/transport/*` (results), `/g/*`, `/*/cheapest-flights-*` | partner API needs approval |
| Kayak | yes | Allows only the `/flights/` landing page; route data widgets disallowed | partner Price Insights API |
| Air India Express | yes | Disallows `/flight-availability` | — |
| Akasa Air | yes | No disallow rules on akasaair.com. The booking site (book.akasaair.com) did not answer | none found |
| HappyFares | blocked by Cloudflare for plain clients; browser OK | Disallows `/flights/origin=` (results), `/api/` | — |

## Finding

- **No site checked permits automated access to its fare results.** Every site whose robots.txt we could read disallows its search or results pages.
- The biggest Indian sellers (MakeMyTrip, Goibibo, Yatra, IndiGo, Air India, SpiceJet) block automated clients from cloud servers before any page loads.
- India has no specific scraping law, so sites rely on their terms plus robots.txt ([law.asia](https://law.asia/?p=603912)). Google is suing scrapers in 2026.

**Decision suggested:** keep the no-scraping rule. Get fares from a licensed feed (Travelpayouts data API first, Duffel later). Airline and travel-site deal newsletters, read from our own inbox, are a legitimate second source.

Raw robots.txt copies were kept only in the session scratchpad, not in the repo.
