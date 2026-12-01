// Google Places Autocomplete (New) for street addresses, using the same restricted
// browser key as the quote form (it only works on scoopyavl.com pages).
const GOOGLE_PLACES_API_KEY =
  import.meta.env.VITE_GOOGLE_PLACES_API_KEY || 'process.env.VITE_GOOGLE_PLACES_API_KEY';

// Box around the Asheville service area (Weaverville down to Hendersonville,
// Candler over to Black Mountain). Suggestions outside it are dropped.
const SERVICE_BOX = {
  low: { latitude: 35.2, longitude: -82.85 },
  high: { latitude: 35.85, longitude: -82.2 },
};

export async function suggestAddresses(input, signal) {
  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat',
    },
    body: JSON.stringify({
      input,
      includedRegionCodes: ['us'],
      locationRestriction: { rectangle: SERVICE_BOX },
    }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.suggestions || [])
    .map(s => s.placePrediction)
    .filter(Boolean)
    .map(p => ({
      placeId: p.placeId,
      mainText: p.structuredFormat?.mainText?.text || '',
      secondaryText: p.structuredFormat?.secondaryText?.text || '',
    }))
    .filter(p => p.mainText);
}

// Street, city, state and ZIP for a picked suggestion. Empty strings when unknown.
export async function addressDetails(placeId) {
  const res = await fetch('https://places.googleapis.com/v1/places/' + encodeURIComponent(placeId), {
    headers: { 'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': 'addressComponents' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const parts = data.addressComponents || [];
  const get = (type, short = false) => {
    const c = parts.find(x => (x.types || []).includes(type));
    return c ? (short ? c.shortText : c.longText) || '' : '';
  };
  const number = get('street_number');
  const route = get('route', true);
  return {
    street: [number, route].filter(Boolean).join(' '),
    city: get('locality') || get('sublocality') || get('postal_town'),
    state: get('administrative_area_level_1', true),
    zip: get('postal_code'),
  };
}
