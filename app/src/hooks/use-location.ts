import { useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { clearLocation, getLocation, saveLocation } from '@/constants/api';
import { DEFAULT_LOCATION } from '@/constants/locations';

export function useLocation() {
  const [savedLocation, setSavedLocation] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const loadLocation = async () => {
        try {
          const saved = await getLocation();
          if (!cancelled) {
            const trimmed = saved?.trim() || null;
            setSavedLocation(trimmed);
          }
        } catch (error) {
          console.error('Failed to load location:', error);
        }
      };
      loadLocation();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const setLocation = useCallback(async (loc: string) => {
    const trimmed = loc.trim();
    setSavedLocation(trimmed || null);
    try {
      if (trimmed) {
        await saveLocation(trimmed);
      } else {
        await clearLocation();
      }
    } catch (error) {
      console.error('Failed to save location:', error);
    }
  }, []);

  const location = savedLocation || DEFAULT_LOCATION;

  return { location, savedLocation, setLocation };
}
