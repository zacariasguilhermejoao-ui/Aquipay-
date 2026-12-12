const DAY = 24 * 60 * 60 * 1000;

function timestamp(value) {
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalize(value) {
  return String(value || "").trim().toLocaleLowerCase("pt");
}

/**
 * First-party @Pay feed ranking.
 * Uses only explicit, privacy-preserving signals already stored by the platform:
 * favorites and proposals sent by the current user. No sensitive profiling,
 * paid-plan boost, or hidden popularity score is used.
 */
export function rankSmartFeed(listings, {
  favoriteKinds = [],
  proposalKinds = [],
  userCountry = "",
  userCity = "",
  now = Date.now()
} = {}) {
  const favorites = new Set(favoriteKinds);
  const proposals = new Set(proposalKinds);
  const country = normalize(userCountry);
  const city = normalize(userCity);

  const scored = (Array.isArray(listings) ? listings : []).map((listing, index) => {
    const created = timestamp(listing.created_at);
    const ageHours = created ? Math.max(0, (now - created) / 3600000) : 24 * 30;
    const freshness = Math.max(0, 30 - ageHours / 4);
    let score = freshness;

    if (favorites.has(listing.kind)) score += 36;
    if (proposals.has(listing.kind)) score += 28;

    const listingCountry = normalize(listing.country);
    const listingCity = normalize(listing.city);
    if (country && listingCountry === country) score += 10;
    if (city && listingCity && listingCity === city) score += 12;

    // Give newly published posts a modest discovery window without making
    // recency more important than a clear user interest.
    if (ageHours <= 24) score += 8;

    return { listing, score, created, index };
  });

  scored.sort((a, b) => b.score - a.score || b.created - a.created || a.index - b.index);

  // Lightweight diversity: avoid long runs from one seller while preserving
  // the overall score order as much as possible.
  const result = [];
  const remaining = scored.slice();
  let previousOwner = null;
  let ownerRun = 0;
  while (remaining.length) {
    let pick = remaining.findIndex(item => {
      const owner = item.listing.owner_id || "";
      return owner !== previousOwner || ownerRun < 2;
    });
    if (pick < 0) pick = 0;
    const [item] = remaining.splice(pick, 1);
    const owner = item.listing.owner_id || "";
    ownerRun = owner === previousOwner ? ownerRun + 1 : 1;
    previousOwner = owner;
    result.push(item.listing);
  }
  return result;
}
