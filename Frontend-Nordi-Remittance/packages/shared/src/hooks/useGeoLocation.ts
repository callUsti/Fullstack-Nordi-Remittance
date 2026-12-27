import { useState, useEffect, useCallback } from 'react';
import Countries from '../core/data/Countries';

interface GeoIpWhoResponse {
  success: boolean;
  country?: string;
  country_code?: string;
}

interface GeoJsResponse {
  country?: string;
  name?: string;
}

export interface DetectedCountry {
  name: string;
  code: string;
  flag: string;
}

export const useGeoLocation = () => {
  const [detectedCountry, setDetectedCountry] = useState<DetectedCountry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLocation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let countryCode: string | undefined;
      let countryName: string | undefined;

      // Primary: ipwho.is (free, HTTPS, CORS-enabled, no API key)
      try {
        const res = await fetch('https://ipwho.is/');
        if (res.ok) {
          const data: GeoIpWhoResponse = await res.json();
          if (data.success && data.country_code) {
            countryCode = data.country_code;
            countryName = data.country;
          }
        }
      } catch {
        // fall through to secondary provider
      }

      // Secondary fallback: geojs.io (free, HTTPS, CORS-enabled, no API key)
      if (!countryCode) {
        const res = await fetch('https://get.geojs.io/v1/ip/country.json');
        if (res.ok) {
          const data: GeoJsResponse = await res.json();
          if (data.country) {
            countryCode = data.country;
            countryName = data.name;
          }
        }
      }

      if (countryCode) {
        const matched = Countries.find((c) => c.code === countryCode);
        setDetectedCountry({
          name: matched?.name || countryName || countryCode,
          code: countryCode,
          flag: matched?.flag || '🌍',
        });
      } else {
        throw new Error('Failed to detect location');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      // Fallback to US if detection fails
      const matched = Countries.find((c) => c.code === 'US');
      if (matched) {
          setDetectedCountry({
              name: matched.name,
              code: matched.code,
              flag: matched.flag,
          });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLocation();
  }, [fetchLocation]);

  return { detectedCountry, loading, error, refetch: fetchLocation };
};
