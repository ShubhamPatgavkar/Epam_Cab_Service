"use client";

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getBookingSettings as getBookingSettingsFromApi, adminUpdateBookingSettings } from '@/lib/admin-api';
import { BookingSettings } from '@/lib/dummy-data';
import { Settings, Clock, XCircle, Save, Info } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

const defaultSettings: BookingSettings = {
  bookingWindowOpenMinutes: 1440,
  bookingWindowCloseMinutes: 30,
  cancellationWindowMinutes: 20,
  bookingExpirationMinutes: 15,
  emailNotificationMinutes: 5,
  smsNotificationMinutes: 15,
};

export default function AdminSettingsPage() {
  const { token, logout } = useAuth();
  const [settings, setSettings] = useState<BookingSettings>(defaultSettings);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    if (!token) {
      setIsLoading(false);
      return;
    }
    try {
      const data = await getBookingSettingsFromApi(token);
      setSettings(data);
    } catch {
      toast.error('Failed to load booking settings');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleApiError = (err: unknown, fallback: string) => {
    const e = err as Error & { status?: number };
    if (e.status === 401 || e.status === 403) {
      toast.error('Session expired. Please log in again.');
      logout();
      return;
    }
    toast.error(e.message || fallback);
  };

  const handleSave = async () => {
    if (!token) return;
    setIsSaving(true);
    try {
      const updated = await adminUpdateBookingSettings(token, settings);
      setSettings(updated);
      toast.success('Settings saved successfully');
    } catch (err) {
      handleApiError(err, 'Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const formatDisplayTime = (minutes: number) => {
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      if (mins === 0) {
        return `${hours} hour${hours > 1 ? 's' : ''}`;
      }
      return `${hours} hour${hours > 1 ? 's' : ''} ${mins} minutes`;
    }
    return `${minutes} minutes`;
  };

  if (isLoading) {
    return (
      <AppShell requiredRoles={['admin']}>
        <div className="flex items-center justify-center min-h-[200px]">
          <p className="text-muted-foreground">Loading settings...</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell requiredRoles={['admin']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Booking Settings</h1>
          <p className="text-muted-foreground mt-1">
            Configure booking windows and cancellation policies for employees.
          </p>
        </div>

        {/* Info Card */}
        <Card className="bg-muted/50 border-dashed">
          <CardContent className="pt-4">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="text-sm text-muted-foreground">
                <p>These settings control when employees can book and cancel cabs:</p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li><strong>Booking Window Open:</strong> How early before a timeslot employees can start booking</li>
                  <li><strong>Booking Window Close:</strong> How close to the timeslot booking is still allowed</li>
                  <li><strong>Cancellation Window:</strong> How close to the timeslot cancellation is blocked</li>
                  <li><strong>Email Notification Window:</strong> How early to send pre-departure booking details</li>
                  <li><strong>Driver SMS Notification:</strong> How early to send SMS to driver with passenger names</li>
                  <li><strong>Booking Expiration:</strong> When tickets disappear after departure</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Time Window Configuration
              <InfoTooltip content="Configure when employees can book/cancel cabs relative to the departure time. Changes apply immediately to all future bookings." />
            </CardTitle>
            <CardDescription>
              Set the booking and cancellation time windows
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {/* Booking Window Open */}
            <div className="space-y-3 py-5 first:pt-0">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="booking-open">Booking Window Opens (minutes before timeslot)</Label>
              </div>
              <Input
                id="booking-open"
                type="number"
                min={60}
                max={2880}
                value={settings.bookingWindowOpenMinutes}
                onChange={(e) => setSettings({ ...settings, bookingWindowOpenMinutes: Number.parseInt(e.target.value) || 0 })}
              />
              <p className="text-xs text-muted-foreground">
                Currently: {formatDisplayTime(settings.bookingWindowOpenMinutes)} before the timeslot
              </p>
            </div>

            {/* Booking Window Close */}
            <div className="space-y-3 py-5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="booking-close">Booking Window Closes (minutes before timeslot)</Label>
              </div>
              <Input
                id="booking-close"
                type="number"
                min={5}
                max={180}
                value={settings.bookingWindowCloseMinutes}
                onChange={(e) => setSettings({ ...settings, bookingWindowCloseMinutes: Number.parseInt(e.target.value) || 0 })}
              />
              <p className="text-xs text-muted-foreground">
                Currently: {formatDisplayTime(settings.bookingWindowCloseMinutes)} before the timeslot
              </p>
            </div>

            {/* Cancellation Window */}
            <div className="space-y-3 py-5">
              <div className="flex items-center gap-2">
                <XCircle className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="cancel-window">Cancellation Window (minutes before timeslot)</Label>
              </div>
              <Input
                id="cancel-window"
                type="number"
                min={5}
                max={120}
                value={settings.cancellationWindowMinutes}
                onChange={(e) => setSettings({ ...settings, cancellationWindowMinutes: Number.parseInt(e.target.value) || 0 })}
              />
              <p className="text-xs text-muted-foreground">
                Employees cannot cancel within {formatDisplayTime(settings.cancellationWindowMinutes)} of the timeslot
              </p>
            </div>

            {/* Booking Expiration */}
            <div className="space-y-3 py-5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="expiration-window">Booking Expiration (minutes after timeslot)</Label>
              </div>
              <Input
                id="expiration-window"
                type="number"
                min={0}
                max={180}
                value={settings.bookingExpirationMinutes}
                onChange={(e) => setSettings({ ...settings, bookingExpirationMinutes: Number.parseInt(e.target.value) || 0 })}
              />
              <p className="text-xs text-muted-foreground">
                Bookings disappear {formatDisplayTime(settings.bookingExpirationMinutes)} after departure
              </p>
            </div>

            {/* Email Notification Window */}
            <div className="space-y-3 py-5">
              <div className="flex items-center gap-2">
                <XCircle className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="email-notify">Email Notification Window (minutes before timeslot)</Label>
              </div>
              <Input
                id="email-notify"
                type="number"
                min={0}
                max={120}
                value={settings.emailNotificationMinutes}
                onChange={(e) => setSettings({ ...settings, emailNotificationMinutes: Number.parseInt(e.target.value) || 0 })}
              />
              <p className="text-xs text-muted-foreground">
                Send the booking details email {formatDisplayTime(settings.emailNotificationMinutes)} before departure
              </p>
            </div>

            {/* Driver SMS Notification */}
            <div className="space-y-3 py-5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="sms-notify">Driver SMS notification (minutes before trip)</Label>
              </div>
              <Input
                id="sms-notify"
                type="number"
                min={0}
                max={120}
                value={settings.smsNotificationMinutes}
                onChange={(e) => setSettings({ ...settings, smsNotificationMinutes: Number.parseInt(e.target.value) || 0 })}
              />
              <p className="text-xs text-muted-foreground">
                Send SMS to driver {formatDisplayTime(settings.smsNotificationMinutes)} before scheduled trip with passenger names.
              </p>
            </div>

            <div className="pt-4 border-t">
              <Button onClick={handleSave} disabled={isSaving}>
                <Save className="mr-2 h-4 w-4" />
                {isSaving ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Preview Card */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              Current Policy Preview
              <InfoTooltip content="See how your time window settings translate into actual booking/cancellation times for a sample 9:00 AM slot." />
            </CardTitle>
            <CardDescription>
              How these settings will appear to employees
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="bg-muted/50 rounded-lg p-4 text-sm space-y-2">
              <p><strong>For a 9:00 AM timeslot:</strong></p>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li>Booking opens at {formatBookingTime(9 * 60, settings.bookingWindowOpenMinutes)}</li>
                <li>Booking closes at {formatBookingTime(9 * 60, settings.bookingWindowCloseMinutes)}</li>
                <li>Cancellation blocked after {formatBookingTime(9 * 60, settings.cancellationWindowMinutes)}</li>
                <li>Tickets expire at {formatBookingTime(9 * 60, -settings.bookingExpirationMinutes)}</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function formatBookingTime(slotMinutes: number, beforeMinutes: number): string {
  const resultMinutes = slotMinutes - beforeMinutes;
  let hours = Math.floor(resultMinutes / 60);
  const mins = resultMinutes % 60;
  
  // Handle negative or next day times
  if (hours < 0) {
    hours += 24;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')} (previous day)`;
  }
  
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${mins.toString().padStart(2, '0')} ${period}`;
}
