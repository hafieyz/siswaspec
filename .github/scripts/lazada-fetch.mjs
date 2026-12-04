// Refresh the Lazada rows in data/models.json from the Lazada Affiliate API.
// Shopee rows are kept as they are. Spec: docs/specs/lazada-listings.md
//   node .github/scripts/lazada-fetch.mjs [--models data/models.json]
// Needs LAZADA_APP_KEY, LAZADA_APP_SECRET, LAZADA_USER_TOKEN. Exits 1, leaving
// the file untouched, when the fetch fails or the guard stops the run.

const isLazada = (m) => m && m.shop === 'lazada';

// previous: the current models.json. lazadaRows: the new ModelRows (all linked).
export function mergeModels(previous, lazadaRows, now) {
    const stamp = now.toISOString();
    const shopee = (previous.models || []).filter(m => !isLazada(m));
    return {
        ...previous,
        generated_at: stamp,
        lazada_generated_at: stamp,
        counts: { ...(previous.counts || {}), lazada: lazadaRows.length },
        models: [...shopee, ...lazadaRows],
    };
}

// The reason to stop, or null. A previous count of 0 never blocks.
export function guard(previousLazadaCount, newLazadaCount) {
    if (previousLazadaCount > 0 && newLazadaCount < previousLazadaCount / 2) {
        return `only ${newLazadaCount} Lazada listings, under half of the previous ${previousLazadaCount}`;
    }
    return null;
}

export const lazadaCount = (doc) => (doc.models || []).filter(isLazada).length;
