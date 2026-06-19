"use client";

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { makeBooking as apiMakeBooking, getCurrentBookings, routeToDirection, todaySlotDate } from '@/lib/bookings-api';
import { useBookingSettings } from '@/hooks/use-booking-settings';
import { getTimeslotsAndAvailability, getAvailableSlots, type BackendAvailableSlot } from '@/lib/timeslots-api';
import { hasBookingForRouteToday } from '@/lib/booking-utils';
import { Timeslot, Booking } from '@/lib/dummy-data';
import { Clock, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

const INITIAL_TIMESLOTS: Timeslot[] = [];

export default function BookingPage() {
  const { user, token } = useAuth();
  const { settings: bookingSettings } = useBookingSettings();
  const [timeslots, setTimeslots] = useState<Timeslot[]>(INITIAL_TIMESLOTS);
  const [isBooking, setIsBooking] = useState<string | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [hasExistingBooking, setHasExistingBooking] = useState(false);
  const [currentTimeslot, setCurrentTimeslot] = useState<Timeslot | null>(null);
  const [availableSlotsApi, setAvailableSlotsApi] = useState<BackendAvailableSlot[]>([]);

  const loadBookingData = useCallback(async () => {
    if (!token || !user) return;
    const direction = new Date().getHours() < 12 ? 'metro_to_office' : 'office_to_metro';
    try {
      const { timeslots: filtered, availableSlots } = await getTimeslotsAndAvailability(token, direction);
      setTimeslots(filtered);
      setAvailableSlotsApi(availableSlots);
      const now = new Date();
      const availableIds = new Set(
        availableSlots
          .filter((s) => s.can_book && s.available_cabs > 0)
          .map((s) => String(s.time_slot_id))
      );
      const sorted = [...filtered].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      );
      const upcoming = sorted.find(
        (slot) => new Date(slot.startTime).getTime() >= now.getTime()
      );
      const selectedSlot =
        sorted.find((slot) => availableIds.has(slot.id)) ??
        upcoming ??
        (sorted.length > 0 ? sorted[0] : null);
      setCurrentTimeslot(selectedSlot);
      const list = await getCurrentBookings(token, user.name);
      const today = todaySlotDate();
      const has = hasBookingForRouteToday(list, direction === 'metro_to_office' ? 'To Office' : 'From Office', today);
      setHasExistingBooking(has);
    } catch {
      setHasExistingBooking(false);
    }
  }, [token, user]);

  useEffect(() => {
    loadBookingData();
    const interval = setInterval(loadBookingData, 60000); // 60 sec polling
    return () => clearInterval(interval);
  }, [loadBookingData]);

  useEffect(() => {
    if (!token || !currentTimeslot) return;
    const slot_date = todaySlotDate();
    const direction = routeToDirection(currentTimeslot.route);
    getAvailableSlots(token, slot_date, direction)
      .then(setAvailableSlotsApi)
      .catch(() => setAvailableSlotsApi([]));
  }, [token, currentTimeslot]);

  const handleBook = async (timeslotId: string) => {
    if (!user) return;

    if (currentTimeslot && hasExistingBooking) {
      toast.error('Booking limit reached', {
        description: `You already booked a ${currentTimeslot.route} slot today.`,
      });
      return;
    }

    setIsBooking(timeslotId);

    if (!token || !currentTimeslot) {
      setIsBooking(null);
      return;
    }

    const slot_date = todaySlotDate();
    const direction = routeToDirection(currentTimeslot.route);
    const result = await apiMakeBooking(token, {
      time_slot_id: Number(timeslotId),
      slot_date,
      direction,
    });

    if (result.success && result.booking) {
      const list = await getCurrentBookings(token, user.name).catch(() => []);
      const full = list.find(b => b.id === result.booking!.id) ?? result.booking;
      setConfirmedBooking(full);
      setShowConfirmation(true);
      setHasExistingBooking(true);
      toast.success('Booking confirmed!', {
        description: 'Your booking has been confirmed.',
      });
    } else {
      toast.error('Booking failed', {
        description: `due to internal error.`,
      });
    }
    setIsBooking(null);
  };

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  };

  // Determine direction label based on current timeslot
  const getDirectionLabel = () => {
    if (!currentTimeslot) return '';
    return currentTimeslot.route;
  };

  const getCurrentSlotInfo = () => {
    if (!currentTimeslot) return null;
    const entry = availableSlotsApi.find((s) => String(s.time_slot_id) === currentTimeslot.id);
    if (!entry) return { bookableStatus: { bookable: false, reason: 'Loading...' }, cabs: [], totalSeats: 0 };
    return {
      bookableStatus: { bookable: entry.can_book, reason: entry.can_book ? undefined : 'Not available' },
      cabs: entry.available_cabs > 0 ? [{ availableSeats: entry.available_cabs }] : [],
      totalSeats: entry.available_cabs,
    };
  };

  const slotInfo = getCurrentSlotInfo();
  const hasAvailableSeat = Boolean(slotInfo?.bookableStatus.bookable && slotInfo.totalSeats > 0);
  const isDisabled = !hasAvailableSeat || hasExistingBooking;

  return (
    <AppShell requiredRoles={['employee']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            Book a Cab
            <InfoTooltip content="Book a cab ride for today. Before noon you'll see 'To Office' slots, and after noon you'll see 'From Office' slots. You can book one slot per direction per day." iconClassName="h-4 w-4" />
          </h1>
          <p className="text-muted-foreground mt-1">
            Book your cab for today.
          </p>
        </div>

        {/* Booking Policy Info */}
        <Card className="bg-muted/50 border-dashed border">
          <CardContent className="pt-4">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="text-sm text-muted-foreground space-y-1">
                <p><strong>Booking Policy:</strong></p>
                <ul className="list-disc list-inside space-y-1">
                  <li>You can book two slots per day: one To Office and one From Office</li>
                  <li>Bookings open {bookingSettings.bookingWindowOpenMinutes / 60} hours before the timeslot</li>
                  <li>Bookings close {bookingSettings.bookingWindowCloseMinutes} minutes before the timeslot</li>
                  <li>Cancellations are not allowed within {bookingSettings.cancellationWindowMinutes} minutes of the timeslot</li>
                  <li>Tickets disappear {bookingSettings.bookingExpirationMinutes} minutes after departure</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {hasExistingBooking && (
          <Card className="border-chart-2 border bg-chart-2/10">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-chart-2" />
                <p className="text-sm font-medium">You already have a booking for this route today. View your bookings in "My Bookings".</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Single Booking Card */}
        {!hasExistingBooking && (
          <div className="space-y-4">
            {currentTimeslot && slotInfo ? (
              <Card
                className={`transition-all ${
                  !slotInfo.bookableStatus.bookable || slotInfo.cabs.length === 0
                    ? 'opacity-60'
                    : 'hover:shadow-md'
                }`}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      {getDirectionLabel()}
                      <InfoTooltip content="This is the next available time slot for your route. Click 'Book' to reserve your seat." />
                    </CardTitle>
                    {!slotInfo.bookableStatus.bookable && (
                      <Badge variant="secondary">{slotInfo.bookableStatus.reason}</Badge>
                    )}
                  </div>
                  <CardDescription>
                    Departure at {formatTime(currentTimeslot.startTime)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-2" />
                <CardFooter>
                  {hasAvailableSeat && (
                    <Button
                      className="w-full"
                      disabled={isDisabled || isBooking === currentTimeslot.id}
                      onClick={() => handleBook(currentTimeslot.id)}
                    >
                      {isBooking === currentTimeslot.id ? 'Booking...' : 'Book'}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            ) : (
              <Card className="border-dashed">
                <CardContent className="pt-6 pb-6">
                  <div className="flex flex-col items-center justify-center gap-2 text-center">
                    <AlertCircle className="h-8 w-8 text-muted-foreground" />
                    <p className="text-sm font-medium text-muted-foreground">
                      No booking available
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date().getHours() < 12 
                        ? 'To office' 
                        : 'From office'} - Please check back later
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={showConfirmation} onOpenChange={setShowConfirmation}>
        <DialogContent>
          <DialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-chart-2/20 mb-4">
              <CheckCircle2 className="h-6 w-6 text-chart-2" />
            </div>
            <DialogTitle className="text-center">Booking Confirmed!</DialogTitle>
            <DialogDescription className="text-center">
              Your cab has been successfully booked.
            </DialogDescription>
          </DialogHeader>
          {confirmedBooking && (
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Booking ID</p>
                  <p className="font-medium">{confirmedBooking.id.slice(0, 12)}...</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <Badge variant="default" className="bg-chart-2">
                    {confirmedBooking.status}
                  </Badge>
                </div>
                <div>
                  <p className="text-muted-foreground">Time</p>
                  <p className="font-medium">
                    {formatTime(confirmedBooking.timeslotStartTime)}
                  </p>
                </div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-sm text-muted-foreground">
                <p>Remember: You can cancel up to {bookingSettings.cancellationWindowMinutes} minutes before the scheduled time.</p>
              </div>
            </div>
          )}
          <Button onClick={() => setShowConfirmation(false)}>
            Done
          </Button>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
