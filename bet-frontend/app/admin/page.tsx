"use client";

import Link from 'next/link';
import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarClock, Car, Clock, Info, Settings, Truck, UserCog, Users, ArrowRight, Award} from 'lucide-react';
import { adminListCabs, adminListDrivers, adminListTimeslots, adminGetCabSlots, adminBookClient, type CabSlotWithCapacity } from '@/lib/admin-api';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Timeslot, Cab } from '@/lib/dummy-data';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { InfoTooltip } from '@/components/info-tooltip';

const adminFeatures = [
  {
    title: 'Manage Cab',
    description: 'Add, edit, and manage your cab fleet.',
    href: '/admin/cabs',
    icon: Car,
  },
  {
    title: 'Manage Cab Slot',
    description: 'Configure cab slots and availability per time slot.',
    href: '/admin/cab-slots',
    icon: CalendarClock,
  },
  {
    title: 'Manage Driver',
    description: 'Manage drivers and their status.',
    href: '/admin/drivers',
    icon: Truck,
  },
  {
    title: 'Manage Supervisor',
    description: 'Create and update supervisors.',
    href: '/admin/supervisors',
    icon: UserCog,
  },
  {
    title: 'Booking Settings',
    description: 'Control booking and cancellation windows.',
    href: '/admin/settings',
    icon: Settings,
  },
];

export default function AdminDashboardPage() {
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
  const [cabSlotBreakdown, setCabSlotBreakdown] = useState<{ cabSlotId: string; cabNumber: string; currentCapacity: number; maxCapacity: number; lockedForClient?: string | null }[]>([]);
  const [seatDialogOpen, setSeatDialogOpen] = useState(false);
  const [timeslots, setTimeslots] = useState<Timeslot[]>([]);
  const [cabs, setCabs] = useState<Cab[]>([]);
  const [bookClientOpen, setBookClientOpen] = useState(false);
  const [bookClientForm, setBookClientForm] = useState({ slot_date: '', time_slot_id: '', cab_slot_id: '', client_name: '' });
  const [bookClientSlots, setBookClientSlots] = useState<CabSlotWithCapacity[]>([]);
  const [bookClientLoading, setBookClientLoading] = useState(false);
  const [bookClientMsg, setBookClientMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refreshStats = useCallback(async () => {
    if (!token) return;
    try {
      const [drivers, cabs, slots] = await Promise.all([
        adminListDrivers(token),
        adminListCabs(token),
        adminListTimeslots(token),
      ]);
      setTimeslots(slots);
      setCabs(cabs);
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
          const cabSlots = await adminGetCabSlots(token, today, Number(upcomingSlots[0].id));
          const breakdown = cabSlots.map(cs => {
            const cap = cs.currentCapacity ?? 0;
            const cab = cabs.find(c => c.id === cs.cabId);
            const maxCap = cab?.capacity ?? 0;
            return {
              cabSlotId: cs.id,
              cabNumber: cabMap.get(cs.cabId) ?? `#${cs.cabId}`,
              currentCapacity: cap,
              maxCapacity: maxCap,
              lockedForClient: cs.lockedForClient,
            };
          });
          seatsFilled = breakdown.reduce((sum, s) => sum + s.currentCapacity, 0);
          totalSeats = breakdown.reduce((sum, s) => sum + s.maxCapacity, 0);
          setCabSlotBreakdown(breakdown);
        } catch { /* cab slot data unavailable */ }
      }

      setQuickStats({
        activeDrivers: drivers.filter(d => d.active).length,
        totalDrivers: drivers.length,
        activeCabs: cabs.filter(c => c.active).length,
        totalCabs: cabs.length,
        nextDeparture: upcomingSlots[0]?.startTime
          ? new Date(upcomingSlots[0].startTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
          : '-',
        seatsFilled,
        totalSeats,
      });
    } catch {
      setQuickStats({ activeDrivers: 0, activeCabs: 0, nextDeparture: '-', totalDrivers: 0, totalCabs: 0, seatsFilled: 0, totalSeats: 0 });
    }
  }, [token]);

  useEffect(() => {
    refreshStats();
    const interval = setInterval(refreshStats, 15000);
    return () => clearInterval(interval);
  }, [refreshStats]);

  useEffect(() => {
    if (!token || !bookClientForm.slot_date || !bookClientForm.time_slot_id) {
      setBookClientSlots([]);
      return;
    }
    adminGetCabSlots(token, bookClientForm.slot_date, Number(bookClientForm.time_slot_id))
      .then(setBookClientSlots)
      .catch(() => setBookClientSlots([]));
  }, [token, bookClientForm.slot_date, bookClientForm.time_slot_id]);

  const handleBookClient = async () => {
    if (!token || !bookClientForm.cab_slot_id || !bookClientForm.client_name) return;
    setBookClientLoading(true);
    setBookClientMsg(null);
    try {
      await adminBookClient(token, {
        cab_slot_id: Number(bookClientForm.cab_slot_id),
        client_name: bookClientForm.client_name,
      });
      setBookClientMsg({ ok: true, text: `Cab locked for ${bookClientForm.client_name}.` });
      setBookClientForm(f => ({ ...f, cab_slot_id: '', client_name: '' }));
      adminGetCabSlots(token, bookClientForm.slot_date, Number(bookClientForm.time_slot_id))
        .then(setBookClientSlots).catch(() => {});
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to book client';
      setBookClientMsg({ ok: false, text: msg });
    } finally {
      setBookClientLoading(false);
    }
  };

  return (
    <AppShell requiredRoles={['admin']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Quick access to cab, slot, driver, and supervisor management.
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
                <InfoTooltip content="Number of cabs currently operational and available for booking by employees." />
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
          {adminFeatures.map((feature) => (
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

          <Card className="flex flex-col">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Award className="h-5 w-5" />
                <span className="inline-flex items-center gap-2">
                  Book client
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Book client info"
                        className="p-0.5 rounded hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Book a priority CAB for a client.</TooltipContent>
                  </Tooltip>
                </span>
              </CardTitle>
              <CardDescription>Book a priority CAB.</CardDescription>
            </CardHeader>
            <CardContent className="mt-auto flex justify-end">
              <Button onClick={() => { setBookClientOpen(true); setBookClientMsg(null); }}>
                Open <ArrowRight className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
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
                <div key={cs.cabSlotId} className="flex items-center justify-between py-2">
                  <span className="font-medium">Cab {cs.cabNumber}</span>
                  {cs.lockedForClient ? (
                    <span className="text-xs text-orange-600">Client: {cs.lockedForClient}</span>
                  ) : (
                    <span>{cs.currentCapacity} / {cs.maxCapacity}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={bookClientOpen} onOpenChange={setBookClientOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Book Priority Cab</DialogTitle>
            <DialogDescription>
              Select a date and timeslot, then pick a cab to lock for the client.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="bc-date">Date</Label>
              <Input
                id="bc-date"
                type="date"
                value={bookClientForm.slot_date}
                onChange={(e) => setBookClientForm(f => ({ ...f, slot_date: e.target.value, cab_slot_id: '' }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bc-timeslot">Timeslot</Label>
              <Select
                value={bookClientForm.time_slot_id}
                onValueChange={(v) => setBookClientForm(f => ({ ...f, time_slot_id: v, cab_slot_id: '' }))}
              >
                <SelectTrigger id="bc-timeslot">
                  <SelectValue placeholder="Select timeslot" />
                </SelectTrigger>
                <SelectContent>
                  {timeslots.filter(ts => ts.active).map(ts => (
                    <SelectItem key={ts.id} value={ts.id}>
                      {ts.label || ts.route} — {new Date(ts.startTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {bookClientForm.slot_date && bookClientForm.time_slot_id && (
              <div className="space-y-2">
                <Label>Cab</Label>
                {bookClientSlots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No cab slots for this selection.</p>
                ) : (
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {bookClientSlots.map(cs => {
                      const cab = cabs.find(c => c.id === cs.cabId);
                      const locked = !!cs.lockedForClient;
                      const selected = bookClientForm.cab_slot_id === cs.id;
                      return (
                        <button
                          key={cs.id}
                          type="button"
                          disabled={locked}
                          onClick={() => setBookClientForm(f => ({ ...f, cab_slot_id: cs.id }))}
                          className={`w-full text-left px-3 py-2 rounded-md border text-sm transition-colors ${
                            locked
                              ? 'opacity-50 cursor-not-allowed bg-muted'
                              : selected
                                ? 'border-primary bg-primary/10'
                                : 'hover:bg-muted/50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium">{cab?.cabNumber ?? `#${cs.cabId}`}</span>
                            {locked ? (
                              <span className="text-xs text-orange-600">Client: {cs.lockedForClient}</span>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {cs.maxCapacity} seats &middot; {cs.currentCapacity ?? 0} booked
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="bc-client">Client Name</Label>
              <Input
                id="bc-client"
                placeholder="Enter client name"
                value={bookClientForm.client_name}
                onChange={(e) => setBookClientForm(f => ({ ...f, client_name: e.target.value }))}
              />
            </div>
            {bookClientMsg && (
              <p className={`text-sm ${bookClientMsg.ok ? 'text-green-600' : 'text-destructive'}`}>
                {bookClientMsg.text}
              </p>
            )}
            <Button
              className="w-full"
              disabled={bookClientLoading || !bookClientForm.cab_slot_id || !bookClientForm.client_name}
              onClick={handleBookClient}
            >
              {bookClientLoading ? 'Booking...' : 'Lock Cab for Client'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
