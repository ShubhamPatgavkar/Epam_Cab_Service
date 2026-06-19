"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { getCurrentBookings, cancelBooking as apiCancelBooking } from '@/lib/bookings-api';
import { useBookingSettings } from '@/hooks/use-booking-settings';
import { Booking } from '@/lib/dummy-data';
import type { BookingSettings } from '@/lib/dummy-data';
import { Calendar, Car, Clock, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

function isBookingExpiredWithSettings(booking: Booking, s: BookingSettings): boolean {
  if (!s.bookingExpirationMinutes || s.bookingExpirationMinutes <= 0) return false;
  const expirationTime =
    new Date(booking.timeslotStartTime).getTime() + s.bookingExpirationMinutes * 60 * 1000;
  return Date.now() > expirationTime;
}

function canCancelBookingWithSettings(booking: Booking, s: BookingSettings): boolean {
  if (booking.status !== 'CONFIRMED') return false;
  const minutesUntilSlot =
    (new Date(booking.timeslotStartTime).getTime() - Date.now()) / (60 * 1000);
  return minutesUntilSlot > s.cancellationWindowMinutes;
}

export default function MyBookingsPage() {
  const { user, token } = useAuth();
  const { settings: bookingSettings } = useBookingSettings();
  const [rawBookings, setRawBookings] = useState<Booking[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const loadIdRef = useRef(0);

  const loadBookings = useCallback(async (forceUpdate = false) => {
    if (!user) return;
    if (!token) return;
    const loadId = ++loadIdRef.current;
    try {
      const list = await getCurrentBookings(token, user.name);
      if (loadId !== loadIdRef.current) return;
      // Don't replace a non-empty list with [] to avoid flicker on reload
      setRawBookings((prev) => {
        if (forceUpdate || list.length > 0) return list;
        if (prev.length === 0) return list;
        return prev;
      });
      setIsLoadingBookings(false);
    } catch (e) {
      if (loadId !== loadIdRef.current) return;
      if (forceUpdate) setRawBookings([]);
      setIsLoadingBookings(false);
    }
  }, [user, token]);

  useEffect(() => {
    loadBookings();
    const interval = setInterval(loadBookings, 30000);
    return () => clearInterval(interval);
  }, [loadBookings]);

  // Show all bookings in list; expiration is used only for styling/cancel, not to hide (so active bookings are always visible)
  const bookings = useMemo(() => rawBookings, [rawBookings]);

  const handleCancelClick = (booking: Booking) => {
    setSelectedBooking(booking);
    setShowCancelDialog(true);
  };

  const handleConfirmCancel = async () => {
    if (!selectedBooking) return;

    setCancellingId(selectedBooking.id);
    setShowCancelDialog(false);

    if (!token) return;
    const result = await apiCancelBooking(token, selectedBooking.id);
    if (result.success) {
      toast.success('Booking cancelled', { description: 'Your booking has been cancelled successfully.' });
      loadBookings(true);
    } else {
      toast.error('Cancellation failed', { description: result.error || 'Unable to cancel booking.' });
    }
    setCancellingId(null);
    setSelectedBooking(null);
  };

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const confirmedBookings = bookings.filter(b => b.status === 'CONFIRMED');
  const cancelledBookings = bookings.filter(b => b.status === 'CANCELLED');

  function renderActiveBookingsContent() {
    if (isLoadingBookings) {
      return (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <div className="h-12 w-12 rounded-full border-2 border-muted border-t-chart-2 animate-spin mb-4" />
            <p className="text-muted-foreground">Loading bookings…</p>
          </CardContent>
        </Card>
      );
    }
    if (confirmedBookings.length === 0) {
      return (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Calendar className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-muted-foreground">No active bookings</p>
            <Button variant="link" className="mt-2" onClick={() => (globalThis.location.href = '/employee/book')}>
              Book a cab now
            </Button>
          </CardContent>
        </Card>
      );
    }
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {confirmedBookings.map((booking) => {
          const canCancel = canCancelBookingWithSettings(booking, bookingSettings);
          const isCancelling = cancellingId === booking.id;
          return (
            <Card key={booking.id} className="relative">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="bg-chart-2 text-chart-2-foreground">
                      Confirmed
                    </Badge>
                    {isBookingExpiredWithSettings(booking, bookingSettings) && (
                      <Badge variant="secondary">Past</Badge>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canCancel || isCancelling}
                    onClick={() => handleCancelClick(booking)}
                  >
                    {isCancelling ? 'Cancelling...' : 'Cancel Booking'}
                  </Button>
                </div>
                <CardTitle className="text-lg flex items-center gap-2 mt-2">
                  <Car className="h-5 w-5" />
                  {booking.ticket_number || 'Cab assigned'}
                </CardTitle>
                <CardDescription>
                  Booking ID: {booking.id.slice(0, 8)}...
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span>{formatDate(booking.timeslotStartTime)}</span>
                  <span className="font-medium">{formatTime(booking.timeslotStartTime)}</span>
                </div>
                {!canCancel && (
                  <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>Cancellation window has passed ({bookingSettings.cancellationWindowMinutes} min before departure)</span>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <AppShell requiredRoles={['employee']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            My Bookings
            <InfoTooltip content="View all your cab bookings for today. You can cancel confirmed bookings before the cancellation window closes." iconClassName="h-4 w-4" />
          </h1>
          <p className="text-muted-foreground mt-1">
            View and manage your cab bookings.
          </p>
        </div>

        {/* Active Bookings */}
        <div className="space-y-4 rounded-lg border p-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-chart-2" />
            Active Bookings ({isLoadingBookings ? '…' : confirmedBookings.length})
            <InfoTooltip content="Your confirmed cab bookings. Each card shows the assigned cab, departure time, and cancellation status." />
          </h2>
          
          {renderActiveBookingsContent()}
        </div>

        {/* Cancelled Bookings */}
        {cancelledBookings.length > 0 && (
          <div className="space-y-4 rounded-lg border p-4">
            <h2 className="text-lg font-semibold flex items-center gap-2 text-muted-foreground">
              <X className="h-5 w-5" />
              Cancelled Bookings ({cancelledBookings.length})
              <InfoTooltip content="Bookings you've previously cancelled. These are shown for your reference and cannot be re-activated." />
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cancelledBookings.map((booking) => (
                <Card key={booking.id} className="opacity-60">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary">Cancelled</Badge>
                    </div>
                    <CardTitle className="text-base flex items-center gap-2 mt-2">
                      <Car className="h-4 w-4" />
                      {booking.assignedCabNumber}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {formatDate(booking.timeslotStartTime)} at {formatTime(booking.timeslotStartTime)}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Cancel Confirmation Dialog */}
      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Booking?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel this booking? This action cannot be undone.
              {selectedBooking && (
                <span className="block mt-2 font-medium text-foreground">
                  Cab {selectedBooking.assignedCabNumber} at {formatTime(selectedBooking.timeslotStartTime)}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Booking</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmCancel}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Cancel Booking
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
