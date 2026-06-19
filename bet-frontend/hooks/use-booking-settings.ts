import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getBookingSettings } from '@/lib/admin-api';
import type { BookingSettings } from '@/lib/dummy-data';

const DEFAULTS: BookingSettings = {
  bookingWindowOpenMinutes: 1440,
  bookingWindowCloseMinutes: 30,
  cancellationWindowMinutes: 20,
  bookingExpirationMinutes: 15,
  emailNotificationMinutes: 5,
  smsNotificationMinutes: 15,
};

export function useBookingSettings() {
  const { token } = useAuth();
  const [settings, setSettings] = useState<BookingSettings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!token) return;
    getBookingSettings(token)
      .then((s) => {
        setSettings(s);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [token]);

  return { settings, loaded };
}
