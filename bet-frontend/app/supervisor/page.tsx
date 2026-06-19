"use client";

import Link from 'next/link';
import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarClock, Car, Clock, Info, Truck, Users, ArrowRight } from 'lucide-react';
import { supervisorListCabs, supervisorListDrivers, supervisorListTimeslots, supervisorGetSeatStatus, type SeatStatusCabSlot } from '@/lib/supervisor-api';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { InfoTooltip } from '@/components/info-tooltip';

const supervisorFeatures = [
  {
    title: 'Manage Cab',
    description: 'View and manage cab assignments.',
    href: '/supervisor/cabs',
    icon: Car,
  },
  {
    title: 'Manage Cab Slot',
    description: 'Control cab slots for today’s time slots.',
    href: '/supervisor/cab-slots',
    icon: CalendarClock,
  },
  {
    title: 'Manage Drivers',
    description: 'Enable or disable drivers.',
    href: '/supervisor/drivers',
    icon: Truck,
  },
];

export default function SupervisorDashboardPage() {
  const { token } = useAuth();
  const [quickStats, setQuickStats] = useState({
    activeDrivers: 0,
    activeCabs: 0,
    nextDeparture: '-',
    seatsFilled: 0,
    totalSeats: 0,
    totalCabs: 0,
    totalDrivers: 0,
  });
  const [cabSlotBreakdown, setCabSlotBreakdown] = useState<(SeatStatusCabSlot & { cab_number: string })[]>([]);
  const [seatDialogOpen, setSeatDialogOpen] = useState(false);
  const refreshStats = useCallback(async () => {
    if (!token) return;
    try {
      const [slots, drivers, cabs] = await Promise.all([
        supervisorListTimeslots(token),
        supervisorListDrivers(token),
        supervisorListCabs(token),
      ]);
      const SLOT_BUFFER_MS = 30 * 60 * 1000;
      const now = Date.now();
      const upcomingSlots = slots
        .filter(slot => new Date(slot.startTime).getTime() + SLOT_BUFFER_MS > now)
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

      let seatsFilled = 0;
      let totalSeats = 0;
      const cabMap = new Map(cabs.map(c => [c.id, c.cabNumber]));
      if (upcomingSlots[0]) {
        const today = new Date().toISOString().slice(0, 10);
        try {
          const seatStatus = await supervisorGetSeatStatus(token, today, Number(upcomingSlots[0].id));
          seatsFilled = seatStatus.total_filled;
          totalSeats = seatStatus.total_seats;
          setCabSlotBreakdown(
            seatStatus.cab_slots.map(s => ({
              ...s,
              cab_number: cabMap.get(String(s.cab_id)) ?? `#${s.cab_id}`,
            }))
          );  
        } catch { /* seat status unavailable */ }
      }

      setQuickStats({
        activeDrivers: drivers.filter(d => d.active).length,
        totalDrivers: drivers.length,
        activeCabs: cabs.filter(c => c.active).length,
        nextDeparture: upcomingSlots[0]?.startTime
          ? new Date(upcomingSlots[0].startTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
          : '-',
        totalCabs: cabs.length,
        seatsFilled,
        totalSeats,
      });
    } catch {
      setQuickStats({ activeDrivers: 0, totalDrivers: 0, activeCabs: 0, nextDeparture: '-', seatsFilled: 0, totalSeats: 0, totalCabs: 0 });
    }
  }, [token]);

  useEffect(() => {
    refreshStats();
    const interval = setInterval(refreshStats, 15000);
    return () => clearInterval(interval);
  }, [refreshStats]);

  return (
    <AppShell requiredRoles={['supervisor']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Supervisor Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Manage cab assignments and cab slots for today.
          </p>
        </div>

      <div className="rounded-lg border bg-card p-4">
        <h2 className="text-sm font-semibold text-muted-foreground mb-3 uppercase tracking-wider">Quick Stats</h2>
        <div className="grid grid-flow-col auto-cols-fr gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-1">
              Active Drivers
              <InfoTooltip content="Number of drivers currently marked as active and available for cab assignments." />
            </CardTitle>
            <Truck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{quickStats.activeDrivers} / {quickStats.totalDrivers}</div>
            <p className="text-xs text-muted-foreground">Available drivers</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-1">
              Active Cabs
              <InfoTooltip content="Number of cabs currently operational and available for booking." />
            </CardTitle>
            <Car className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{quickStats.activeCabs} / {quickStats.totalCabs}</div>
            <p className="text-xs text-muted-foreground">Operational cabs</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-1">
              Next Departure
              <InfoTooltip content="The scheduled departure time of the next upcoming cab slot." />
            </CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{quickStats.nextDeparture}</div>
            <p className="text-xs text-muted-foreground">Upcoming cab slot</p>
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:border-primary/40 transition-colors" onClick={() => setSeatDialogOpen(true)}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-1">
              Seats Filled
              <InfoTooltip content="How many seats are booked vs total capacity for the next time slot. Click to see a per-cab breakdown." />
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {quickStats.seatsFilled} / {quickStats.totalSeats}
            </div>
            <p className="text-xs text-muted-foreground">Next slot occupancy — click for details</p>
          </CardContent>
        </Card>
        </div>
      </div>

        <div className="border-t pt-6">
          <h2 className="text-sm font-semibold text-muted-foreground mb-4 uppercase tracking-wider">Management</h2>
          <div className="grid gap-4 sm:grid-cols-3">
          {supervisorFeatures.map((feature) => (
            <Card key={feature.href} className="flex flex-col">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <feature.icon className="h-5 w-5" />
                  <span className="inline-flex items-center gap-2">
                    {feature.title}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`${feature.title} info`}
                          className="p-0.5 rounded hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Info className="h-4 w-4 text-muted-foreground" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{feature.description}</TooltipContent>
                    </Tooltip>
                  </span>
                </CardTitle>
                <CardDescription>{feature.description}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto flex justify-end">
                <Button asChild>
                  <Link href={feature.href}>Open <ArrowRight className="h-4 w-4" /></Link>
                </Button>
              </CardContent>
            </Card>
          ))}
          </div>
        </div>
      </div>

      <Dialog open={seatDialogOpen} onOpenChange={setSeatDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Seat Status by Cab</DialogTitle>
            <DialogDescription>
              Seats filled / total capacity for the next slot.
            </DialogDescription>
          </DialogHeader>
          {cabSlotBreakdown.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">No cab slots for this timeslot.</p>
          ) : (
            <div className="divide-y text-sm">
              {cabSlotBreakdown.map((cs) => (
                <div key={cs.cab_slot_id} className="flex items-center justify-between py-2">
                  <span className="font-medium">Cab {cs.cab_number}</span>
                  <span>{cs.current_capacity} / {cs.max_capacity}</span>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
