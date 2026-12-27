const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Icy fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  80: 'Rain showers',
  81: 'Moderate showers',
  82: 'Heavy showers',
  95: 'Thunderstorm',
};

export interface WeatherLookupResult {
  location: string;
  tempF: number;
  tempC: number;
  condition: string;
  windMph: number;
  summary: string;
}

/**
 * Free, zero-API-key, client-side weather lookup powered directly by Open-Meteo.
 * Works on static GitHub Pages with no backend server required.
 */
export async function fetchFreeWeatherByCity(city: string): Promise<WeatherLookupResult> {
  const trimmed = city.trim();
  if (!trimmed) {
    throw new Error('Enter a city name first.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You are currently offline. Type the weather manually if desired.');
  }

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=1&language=en&format=json`;
  const geoResp = await fetch(geoUrl);
  if (!geoResp.ok) {
    throw new Error('Could not look up that city right now.');
  }
  const geoData = (await geoResp.json()) as {
    results?: Array<{ name: string; country_code?: string; latitude: number; longitude: number }>;
  };
  if (!geoData.results || geoData.results.length === 0) {
    throw new Error(`City "${trimmed}" was not found. Try a larger nearby city.`);
  }

  const place = geoData.results[0];
  const locationName = [place.name, place.country_code].filter(Boolean).join(', ');

  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph`;
  const wxResp = await fetch(wxUrl);
  if (!wxResp.ok) {
    throw new Error('Could not fetch live weather right now.');
  }
  const wxData = (await wxResp.json()) as {
    current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number };
  };
  const curr = wxData.current;
  if (!curr) {
    throw new Error('Weather data was unavailable.');
  }

  const condition = WMO_WEATHER_LABELS[curr.weather_code] || 'Mild conditions';
  const tempF = Math.round(curr.temperature_2m);
  const tempC = Math.round(((curr.temperature_2m - 32) * 5) / 9);
  const windMph = Math.round(curr.wind_speed_10m);
  const summary = `${locationName}: ${tempF}°F (${tempC}°C), ${condition}${windMph >= 12 ? `, breezy (${windMph} mph)` : ''}`;

  return { location: locationName, tempF, tempC, condition, windMph, summary };
}
