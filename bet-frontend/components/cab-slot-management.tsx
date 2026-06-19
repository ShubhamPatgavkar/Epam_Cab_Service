"use client";

import type React from 'react';
import { useEffect, useMemo, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  adminListTimeslots,
  adminListCabs,
  adminListDrivers,
  adminGetCabSlots,
  adminUpdateCabSlot,
  adminAssignCabSlot,
  adminDeleteCabSlot,
  adminCreateTimeslot,
  adminUpdateTimeslot,
  adminDeleteTimeslot,
  type CabSlotWithCapacity,
} from '@/lib/admin-api';
import {
  supervisorListTimeslots,
  supervisorListCabs,
  supervisorListDrivers,
  supervisorGetCabSlots,
  supervisorUpdateCabSlot,
  supervisorAssignCabs,
  supervisorUpdateTimeslot,
} from '@/lib/supervisor-api';
import { Cab, CabSlot, Driver, Timeslot } from '@/lib/dummy-data';
import { CalendarClock, Pencil, Car, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

function todaySlotDate(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

const sortTimeslots = (slots: Timeslot[]) =>
  [...slots].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

const routeOrder: Timeslot['route'][] = ['To Office', 'From Office'];

function routeToDirection(route: Timeslot['route']): string {
  return route === 'To Office' ? 'metro_to_office' : 'office_to_metro';
}

function formatSlotTimeForDisplay(isoString: string): string {
  const d = new Date(isoString);
  const h = d.getHours();
  const m = d.getMinutes();
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

async function loadInitialDataApi(
  token: string,
  isSupervisor: boolean,
  setTimeslots: React.Dispatch<React.SetStateAction<Timeslot[]>>,
  setCabs: React.Dispatch<React.SetStateAction<Cab[]>>,
  setDrivers: React.Dispatch<React.SetStateAction<Driver[]>>,
  setSelectedRoute: React.Dispatch<React.SetStateAction<Timeslot['route'] | null>>
) {
  const [tsList, cabList, driverList] = await Promise.all(
    isSupervisor
      ? [
          supervisorListTimeslots(token),
          supervisorListCabs(token),
          supervisorListDrivers(token),
        ]
      : [adminListTimeslots(token), adminListCabs(token), adminListDrivers(token)]
  );
  setTimeslots(tsList);
  setCabs(cabList);
  setDrivers(driverList);
  if (tsList.length > 0) {
    const availableRoutes = Array.from(new Set(tsList.map(slot => slot.route)));
    const orderedRoutes = routeOrder.filter(route => availableRoutes.includes(route));
    setSelectedRoute(orderedRoutes[0] ?? availableRoutes[0] ?? null);
  }
}

export function CabSlotManagement({ mode = 'admin' }: Readonly<{ mode?: 'admin' | 'supervisor' }>) {
  const { token, logout } = useAuth();
  const isSupervisor = mode === 'supervisor';
  const slot_date = todaySlotDate();
  const [timeslots, setTimeslots] = useState<Timeslot[]>([]);
  const [cabSlots, setCabSlots] = useState<(CabSlot | CabSlotWithCapacity)[]>([]);
  const [cabs, setCabs] = useState<Cab[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedTimeslotId, setSelectedTimeslotId] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<Timeslot['route'] | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [editingSlot, setEditingSlot] = useState<(CabSlot | CabSlotWithCapacity) | null>(null);
  const [formData, setFormData] = useState({ cabId: '', driverId: 'unassigned' });
  const [showTimeslotDialog, setShowTimeslotDialog] = useState(false);
  const [timeslotForm, setTimeslotForm] = useState({ label: '', startTime: '', route: 'To Office' as Timeslot['route'] });
  const [timeslotDialogMode, setTimeslotDialogMode] = useState<'add' | 'edit'>('edit');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deletingTimeslot, setDeletingTimeslot] = useState<Timeslot | null>(null);
  const [showDeleteCabSlotDialog, setShowDeleteCabSlotDialog] = useState(false);
  const [deletingCabSlot, setDeletingCabSlot] = useState<(CabSlot | CabSlotWithCapacity) | null>(null);
  const [timeTick, setTimeTick] = useState(Date.now());
  const [loadingCabSlots, setLoadingCabSlots] = useState(false);

  const handleApiError = (err: unknown, fallback: string) => {
    const e = err as Error & { status?: number };
    if (e.status === 401 || e.status === 403) {
      toast.error('Session expired. Please log in again.');
      logout();
      return;
    }
    toast.error(e.message || fallback);
  };

  const loadInitialData = useCallback(async () => {
    if (!token) return;
    try {
      await loadInitialDataApi(token, isSupervisor, setTimeslots, setCabs, setDrivers, setSelectedRoute);
    } catch {
      toast.error('Failed to load data');
    }
  }, [token, isSupervisor]);

  const loadCabSlotsForTimeslot = useCallback(async (timeSlotId: string) => {
    if (!token) return;
    setLoadingCabSlots(true);
    try {
      const list = await (isSupervisor
        ? supervisorGetCabSlots(token, slot_date, Number(timeSlotId))
        : adminGetCabSlots(token, slot_date, Number(timeSlotId)));
      setCabSlots(prev => prev.filter(s => s.timeslotId !== timeSlotId).concat(list));
    } catch {
      toast.error('Failed to load cab slots');
    } finally {
      setLoadingCabSlots(false);
    }
  }, [token, slot_date, isSupervisor]);

  useEffect(() => {
    loadInitialData();
    const interval = setInterval(() => setTimeTick(Date.now()), 30000);
    return () => clearInterval(interval);
  }, [loadInitialData]);

  useEffect(() => {
    if (token && selectedTimeslotId) {
      loadCabSlotsForTimeslot(selectedTimeslotId);
    }
  }, [token, selectedTimeslotId, loadCabSlotsForTimeslot]);

  const selectedTimeslot = timeslots.find(slot => slot.id === selectedTimeslotId) || null;
  const sortedTimeslots = sortTimeslots(timeslots);
  const selectedCabSlots = useMemo(() => {
    if (!selectedTimeslotId) return [];
    return cabSlots.filter(slot => slot.timeslotId === selectedTimeslotId);
  }, [cabSlots, selectedTimeslotId]);
  const assignedCabIds = useMemo(() => {
    return new Set(selectedCabSlots.map(slot => slot.cabId));
  }, [selectedCabSlots]);
  const assignedDriverIds = useMemo(() => {
    return new Set(
      selectedCabSlots
        .map(slot => slot.driverId)
        .filter((id): id is string => id != null)
    );
  }, [selectedCabSlots]);
  const cabOptions = useMemo(() => {
    if (editingSlot) {
      return cabs.filter(cab => cab.active || cab.id === editingSlot.cabId);
    }
    return cabs.filter(cab => cab.active && !assignedCabIds.has(cab.id));
  }, [cabs, editingSlot, assignedCabIds]);
  const driverOptions = editingSlot
    ? drivers
    : drivers.filter(driver => driver.active && !assignedDriverIds.has(driver.id));

  const routes = useMemo(() => {
    const routeSet = new Set(sortedTimeslots.map(slot => slot.route));
    const orderedRoutes = routeOrder.filter(route => routeSet.has(route));
    const remainingRoutes = [...routeSet].filter(route => !routeOrder.includes(route));
    return [...orderedRoutes, ...remainingRoutes];
  }, [sortedTimeslots]);

  const filteredTimeslots = useMemo(() => {
    if (!selectedRoute) return [];
    // Keep insertion/order as-is so newly added slots appear at the end of the list.
    return timeslots.filter(slot => slot.route === selectedRoute);
  }, [timeslots, selectedRoute]);

  useEffect(() => {
    if (!selectedRoute && routes.length > 0) {
      setSelectedRoute(routes[0]);
      return;
    }
    if (selectedRoute && filteredTimeslots.length > 0) {
      if (!filteredTimeslots.some(slot => slot.id === selectedTimeslotId)) {
        setSelectedTimeslotId(filteredTimeslots[0].id);
      }
    } else if (selectedRoute && filteredTimeslots.length === 0) {
      setSelectedTimeslotId(null);
    }
  }, [routes, selectedRoute, filteredTimeslots, selectedTimeslotId]);

  const bookingsByCabId = useMemo(() => {
    if (!selectedTimeslotId) return new Map<string, number>();
    const map = new Map<string, number>();
    selectedCabSlots.forEach(slot => {
      const cap = (slot as CabSlotWithCapacity).currentCapacity;
      if (cap != null) map.set(slot.cabId, cap);
    });
    return map;
  }, [selectedTimeslotId, selectedCabSlots]);

  const getCab = (cabId: string) => cabs.find(cab => cab.id === cabId);
  const getDriverName = (driverId: string | null) => {
    if (!driverId) return 'Unassigned';
    return drivers.find(driver => driver.id === driverId)?.name || 'Unknown';
  };

  const handleToggleTimeslot = async (checked: boolean) => {
    if (!selectedTimeslot || isSupervisor) return;
    if (token) {
      try {
        await adminUpdateTimeslot(token, selectedTimeslot.id, { is_active: checked });
      } catch (err) {
        handleApiError(err, 'Failed to update timeslot');
        return;
      }
    }
    setTimeslots(prev =>
      prev.map(slot => (slot.id === selectedTimeslot.id ? { ...slot, active: checked } : slot))
    );
    toast.success(checked ? 'Timeslot enabled' : 'Timeslot disabled');
  };

  const handleToggleCabSlot = async (slot: CabSlot | CabSlotWithCapacity, checked: boolean) => {
    if (token) {
      try {
        if (isSupervisor) {
          await supervisorUpdateCabSlot(token, Number(slot.id), { status: checked ? 'active' : 'cancelled' });
        } else {
          await adminUpdateCabSlot(token, Number(slot.id), { status: checked ? 'active' : 'cancelled' });
        }
        await loadCabSlotsForTimeslot(slot.timeslotId);
      } catch (err) {
        handleApiError(err, 'Failed to update cab slot');
        return;
      }
    } else {
      setCabSlots(prev => prev.map(item => (item.id === slot.id ? { ...item, active: checked } : item)));
    }
    toast.success(checked ? 'Cab enabled for this slot' : 'Cab disabled for this slot');
  };

  const handleOpenEdit = (slot: CabSlot | CabSlotWithCapacity) => {
    setEditingSlot(slot);
    setFormData({
      cabId: slot.cabId,
      driverId: slot.driverId || 'unassigned',
    });
    setShowDialog(true);
  };

  const saveCabSlotApiEdit = useCallback(async () => {
    if (!editingSlot || !token) return;
    const driverId = formData.driverId === 'unassigned' ? null : Number(formData.driverId);
    if (isSupervisor) {
      await supervisorUpdateCabSlot(token, Number(editingSlot.id), { driver_id: driverId });
    } else {
      await adminUpdateCabSlot(token, Number(editingSlot.id), { driver_id: driverId });
    }
    if (editingSlot.timeslotId) await loadCabSlotsForTimeslot(editingSlot.timeslotId);
    toast.success('Cab slot updated');
  }, [editingSlot, formData.driverId, token, isSupervisor, loadCabSlotsForTimeslot]);

  const saveCabSlotApiNew = useCallback(async () => {
    if (!selectedTimeslotId || !token) return;
    const payload = {
      cab_id: Number(formData.cabId),
      driver_id: formData.driverId === 'unassigned' ? null : Number(formData.driverId),
      time_slot_id: Number(selectedTimeslotId),
      slot_date,
    };
    if (isSupervisor) {
      // Types in supervisor-api.ts are stricter than the runtime payload we send (driver_id can be null).
      // Keep behavior unchanged; just satisfy TS here.
      await supervisorAssignCabs(token, payload as any);
    } else {
      await adminAssignCabSlot(token, payload);
    }
    await loadCabSlotsForTimeslot(selectedTimeslotId);
    toast.success('Cab assigned to timeslot');
  }, [formData.cabId, formData.driverId, selectedTimeslotId, slot_date, token, isSupervisor, loadCabSlotsForTimeslot]);

  const saveCabSlotMock = useCallback(() => {
    if (!editingSlot) return;
    setCabSlots(prev =>
      prev.map(slot =>
        slot.id === editingSlot.id
          ? {
              ...slot,
              cabId: formData.cabId,
              driverId: formData.driverId === 'unassigned' ? null : formData.driverId,
            }
          : slot
      )
    );
    toast.success('Cab slot updated');
  }, [editingSlot, formData.cabId, formData.driverId]);

  const handleSave = async () => {
    if (!formData.cabId) return;
    if (token) {
      if (editingSlot) {
        try {
          await saveCabSlotApiEdit();
        } catch (err) {
          handleApiError(err, 'Failed to update cab slot');
          return;
        }
      } else if (selectedTimeslotId) {
        try {
          await saveCabSlotApiNew();
        } catch (err) {
          handleApiError(err, 'Failed to assign cab');
          return;
        }
      }
    } else if (editingSlot) {
      saveCabSlotMock();
    }
    setShowDialog(false);
    setEditingSlot(null);
  };

  const formatLocalDateTime = (isoString: string) => {
    const date = new Date(isoString);
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  };

  const generateTimeslotId = () =>
    `slot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const handleOpenTimeslotEdit = () => {
    if (!selectedTimeslot) return;
    setTimeslotDialogMode('edit');
    setTimeslotForm({
      label: selectedTimeslot.label,
      startTime: formatLocalDateTime(selectedTimeslot.startTime),
      route: selectedTimeslot.route,
    });
    setShowTimeslotDialog(true);
  };

  const handleOpenTimeslotAdd = () => {
    if (isSupervisor) return;
    const now = new Date();
    now.setMinutes(0, 0, 0);
    setTimeslotDialogMode('add');
    setTimeslotForm({
      label: '',
      startTime: formatLocalDateTime(now.toISOString()),
      route: selectedRoute ?? 'To Office',
    });
    setShowTimeslotDialog(true);
  };

  const timeToSlotTime = (dateStr: string): string => {
    const d = new Date(dateStr);
    const h = d.getHours();
    const m = d.getMinutes();
    const s = d.getSeconds();
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const addTimeslotApi = useCallback(async (slotTimeStr: string, direction: string) => {
    if (!token) return;
    const created = await adminCreateTimeslot(token, { label: timeslotForm.label, slot_time: slotTimeStr, direction });
    setTimeslots(prev => [...prev, created]);
    setSelectedRoute(created.route);
    setSelectedTimeslotId(created.id);
    toast.success('Timeslot added');
  }, [token, timeslotForm.label]);

  const addTimeslotMock = useCallback(() => {
    const newTimeslot: Timeslot = {
      id: generateTimeslotId(),
      label: timeslotForm.label,
      startTime: new Date(timeslotForm.startTime).toISOString(),
      route: timeslotForm.route,
      active: true,
    };
    setTimeslots(prev => [...prev, newTimeslot]);
    setCabSlots(prev => [
      ...prev,
      ...cabs.map(cab => ({
        id: `${newTimeslot.id}-${cab.id}`,
        timeslotId: newTimeslot.id,
        cabId: cab.id,
        driverId: cab.driverId,
        active: cab.active,
      })),
    ]);
    setSelectedRoute(newTimeslot.route);
    setSelectedTimeslotId(newTimeslot.id);
    toast.success('Timeslot added');
  }, [timeslotForm.label, timeslotForm.startTime, timeslotForm.route, cabs]);

  const editTimeslotApi = useCallback(async (slotTimeStr: string, direction: string) => {
    if (!selectedTimeslot || !token) return;
    const updated = isSupervisor
      ? await supervisorUpdateTimeslot(token, Number(selectedTimeslot.id), {
          label: timeslotForm.label,
          slot_time: slotTimeStr,
        })
      : await adminUpdateTimeslot(token, selectedTimeslot.id, {
          label: timeslotForm.label,
          slot_time: slotTimeStr,
          direction,
        });
    setTimeslots(prev =>
      prev.map(slot => (slot.id === selectedTimeslot.id ? updated : slot))
    );
    toast.success('Timeslot updated');
  }, [selectedTimeslot, token, isSupervisor, timeslotForm.label]);

  const editTimeslotMock = useCallback(() => {
    if (!selectedTimeslot) return;
    const updatedStartTime = new Date(timeslotForm.startTime).toISOString();
    setTimeslots(prev =>
      prev.map(slot =>
        slot.id === selectedTimeslot.id
          ? {
              ...slot,
              label: timeslotForm.label,
              startTime: updatedStartTime,
              route: isSupervisor ? slot.route : timeslotForm.route,
            }
          : slot
      )
    );
    toast.success('Timeslot updated');
  }, [selectedTimeslot, timeslotForm.label, timeslotForm.startTime, timeslotForm.route, isSupervisor]);

  const handleSaveTimeslot = async () => {
    if (!timeslotForm.label || !timeslotForm.startTime) return;
    const slotTimeStr = timeToSlotTime(timeslotForm.startTime);
    const direction = routeToDirection(timeslotForm.route);

    if (timeslotDialogMode === 'add') {
      if (isSupervisor) {
        setShowTimeslotDialog(false);
        return;
      }
      if (token) {
        try {
          await addTimeslotApi(slotTimeStr, direction);
        } catch (err) {
          handleApiError(err, 'Failed to add timeslot');
          return;
        }
      } else {
        addTimeslotMock();
      }
    } else if (selectedTimeslot) {
      if (token) {
        try {
          await editTimeslotApi(slotTimeStr, direction);
        } catch (err) {
          handleApiError(err, 'Failed to update timeslot');
          return;
        }
      } else {
        editTimeslotMock();
      }
    }
    setShowTimeslotDialog(false);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTimeslot) return;
    if (token) {
      try {
        await adminDeleteTimeslot(token, deletingTimeslot.id);
      } catch (err) {
        handleApiError(err, 'Failed to delete timeslot');
        return;
      }
    }
    setTimeslots(prev => prev.filter(slot => slot.id !== deletingTimeslot.id));
    setCabSlots(prev => prev.filter(slot => slot.timeslotId !== deletingTimeslot.id));
    if (selectedTimeslotId === deletingTimeslot.id) {
      setSelectedTimeslotId(null);
    }
    toast.success('Timeslot deleted');
    setShowDeleteDialog(false);
    setDeletingTimeslot(null);
  };

  const handleDeleteCabSlot = (slot: CabSlot | CabSlotWithCapacity) => {
    setDeletingCabSlot(slot);
    setShowDeleteCabSlotDialog(true);
  };

  const handleConfirmDeleteCabSlot = async () => {
    if (!deletingCabSlot) return;
    const timeslotId = deletingCabSlot.timeslotId;
    if (token) {
      try {
        await adminDeleteCabSlot(token, Number(deletingCabSlot.id));
        await loadCabSlotsForTimeslot(timeslotId);
        toast.success('Cab slot removed');
      } catch (err) {
        handleApiError(err, 'Failed to delete cab slot. It may have confirmed bookings.');
        setShowDeleteCabSlotDialog(false);
        setDeletingCabSlot(null);
        return;
      }
    } else {
      setCabSlots(prev => prev.filter(s => s.id !== deletingCabSlot.id));
      toast.success('Cab slot removed');
    }
    setShowDeleteCabSlotDialog(false);
    setDeletingCabSlot(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Manage Cab Slot</h1>
        <p className="text-muted-foreground mt-1">
          Configure cab assignments and availability for today’s time slots.
        </p>
      </div>

      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <CalendarClock className="h-5 w-5" />
              Today’s Time Slots
            </CardTitle>
            {!isSupervisor && (
              <Button size="sm" onClick={handleOpenTimeslotAdd}>
                Add Timeslot
              </Button>
            )}
          </div>
          <CardDescription>Select a route and time slot to manage cab assignments.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {routes.map(route => (
              <Button
                key={route}
                variant={selectedRoute === route ? 'secondary' : 'outline'}
                onClick={() => setSelectedRoute(route)}
              >
                {route}
              </Button>
            ))}
          </div>

          <style>{`
            .cabSlotTimeslotScroll::-webkit-scrollbar { width: 0; height: 0; }
            .cabSlotTimeslotScroll { scrollbar-width: none; -ms-overflow-style: none; }
          `}</style>
          <div
            className="cabSlotTimeslotScroll flex flex-col gap-2 overflow-y-auto max-h-[220px] pr-2 pb-2"
            style={{
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              // Show ~4 slots; anything after that becomes scrollable.
              maxHeight: '220px',
            }}
          >
            {filteredTimeslots.length === 0 ? (
              <div className="text-sm text-muted-foreground">No time slots for this route.</div>
            ) : (
              filteredTimeslots.map(slot => (
                <Button
                  key={slot.id}
                  variant={selectedTimeslotId === slot.id ? 'secondary' : 'ghost'}
                  className="w-full justify-between"
                  style={{ width: '100%', display: 'flex' }}
                  onClick={() => setSelectedTimeslotId(slot.id)}
                >
                  <div className="flex flex-col items-start gap-0.5">
                    <span className="text-left">{slot.label}</span>
                    <span className="text-xs text-muted-foreground">{formatSlotTimeForDisplay(slot.startTime)}</span>
                  </div>
                  <Badge variant={slot.active ? 'default' : 'secondary'}>
                    {slot.active ? 'Active' : 'Disabled'}
                  </Badge>
                </Button>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6">
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Car className="h-5 w-5" />
              {selectedTimeslot ? selectedTimeslot.label : 'Select a time slot'}
              {selectedTimeslot && (
                <InfoTooltip content="Each row is a cab assigned to this time slot. You can assign/reassign drivers, enable/disable cabs, and view current booking counts." />
              )}
            </CardTitle>
            <CardDescription>
              {selectedTimeslot
                ? 'Edit cab details and toggle availability for this time slot.'
                : 'Choose a time slot to view cab slots.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedTimeslot ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-muted-foreground">
                    {loadingCabSlots ? 'Loading...' : `${selectedCabSlots.length} cab slots • ${selectedCabSlots.filter(slot => slot.active).length} enabled`}
                  </div>
                  <div className="flex items-center gap-2">
                    {token && (
                      <>
                        <InfoTooltip content="Add an available cab to this time slot so employees can book seats on it." side="left" />
                        <Button variant="outline" size="sm" onClick={() => { setEditingSlot(null); setFormData({ cabId: cabs[0]?.id ?? '', driverId: 'unassigned' }); setShowDialog(true); }}>
                          Assign cab
                        </Button>
                      </>
                    )}
                    <InfoTooltip content="Change the label, departure time, or route of this time slot." side="left" />
                    <Button variant="outline" size="sm" onClick={handleOpenTimeslotEdit}>
                      Edit Timeslot
                    </Button>
                    {!isSupervisor && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setDeletingTimeslot(selectedTimeslot);
                          setShowDeleteDialog(true);
                        }}
                      >
                        Delete Timeslot
                      </Button>
                    )}
                    {!isSupervisor && (
                      <>
                        <span className="text-sm text-muted-foreground">Timeslot active</span>
                        <Switch
                          checked={selectedTimeslot.active}
                          onCheckedChange={handleToggleTimeslot}
                        />
                      </>
                    )}
                  </div>
                </div>

                {!selectedTimeslot.active && (
                  <div className="text-sm text-muted-foreground">
                    Bookings are disabled while this time slot is inactive.
                  </div>
                )}

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cab</TableHead>
                      <TableHead>Driver</TableHead>
                      <TableHead>Bookings</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedCabSlots.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                          No cab slots found for this time slot.
                        </TableCell>
                      </TableRow>
                    ) : (
                      selectedCabSlots.map(slot => {
                        const cab = getCab(slot.cabId);
                        const bookingCount = bookingsByCabId.get(slot.cabId) || 0;
                        return (
                          <TableRow key={slot.id}>
                            <TableCell className="font-medium">
                              <div>{cab?.cabNumber || 'Unknown Cab'}</div>
                              <div className="text-xs text-muted-foreground">{cab?.model || '—'}</div>
                            </TableCell>
                            <TableCell>{getDriverName(slot.driverId)}</TableCell>
                            <TableCell>{bookingCount}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Badge variant={slot.active ? 'default' : 'secondary'}>
                                  {slot.active ? 'Enabled' : 'Disabled'}
                                </Badge>
                                {slot.lockedForClient && (
                                  <Badge variant="outline" className="text-orange-600 border-orange-300">
                                    Client: {slot.lockedForClient}
                                  </Badge>
                                )}
                                <Switch
                                  checked={slot.active}
                                  onCheckedChange={(checked) => handleToggleCabSlot(slot, checked)}
                                />
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button variant="ghost" size="icon" onClick={() => handleOpenEdit(slot)} title="Edit">
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                {!isSupervisor && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleDeleteCabSlot(slot)}
                                    title="Remove cab from this timeslot"
                                    className="text-destructive hover:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">
                Select a time slot to view cab slots and booking counts.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSlot ? 'Edit Cab Slot' : 'Assign Cab to Timeslot'}</DialogTitle>
            <DialogDescription>
              {editingSlot ? 'Update cab and driver details for this slot.' : 'Select a cab and driver for this time slot and date.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="cab-slot-cab" className="text-sm font-medium">Cab</label>
              <Select
                value={formData.cabId}
                onValueChange={(value) => setFormData({ ...formData, cabId: value })}
              >
                <SelectTrigger id="cab-slot-cab">
                  <SelectValue placeholder="Select cab" />
                </SelectTrigger>
                <SelectContent>
                  {cabOptions.map(cab => (
                    <SelectItem key={cab.id} value={cab.id}>
                      {cab.cabNumber} • {cab.model} {cab.active ? '' : '(Inactive)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label htmlFor="cab-slot-driver" className="text-sm font-medium">Driver</label>
              <Select
                value={formData.driverId}
                onValueChange={(value) => setFormData({ ...formData, driverId: value })}
              >
                <SelectTrigger id="cab-slot-driver">
                  <SelectValue placeholder="Select driver" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {driverOptions.map(driver => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!formData.cabId}>
              {editingSlot ? 'Save Changes' : 'Assign Cab'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showTimeslotDialog} onOpenChange={setShowTimeslotDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{timeslotDialogMode === 'add' ? 'Add Time Slot' : 'Edit Time Slot'}</DialogTitle>
            <DialogDescription>
              {timeslotDialogMode === 'add'
                ? 'Create a new time slot for cab assignments.'
                : 'Update the time slot label, time, and route.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="timeslot-label" className="text-sm font-medium">Label</label>
              <Input
                id="timeslot-label"
                value={timeslotForm.label}
                onChange={(e) => setTimeslotForm({ ...timeslotForm, label: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="timeslot-start-time" className="text-sm font-medium">Start Time</label>
              <Input
                id="timeslot-start-time"
                type="datetime-local"
                value={timeslotForm.startTime}
                onChange={(e) => setTimeslotForm({ ...timeslotForm, startTime: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="timeslot-route" className="text-sm font-medium">Route</label>
              <Select
                value={timeslotForm.route}
                onValueChange={(value) => setTimeslotForm({ ...timeslotForm, route: value as Timeslot['route'] })}
                disabled={isSupervisor}
              >
                <SelectTrigger id="timeslot-route">
                  <SelectValue placeholder="Select route" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="To Office">To Office</SelectItem>
                  <SelectItem value="From Office">From Office</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTimeslotDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveTimeslot} disabled={!timeslotForm.label || !timeslotForm.startTime}>
              {timeslotDialogMode === 'add' ? 'Add Timeslot' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!isSupervisor && (
        <>
          <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Timeslot?</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to delete {deletingTimeslot?.label}? This will remove all cab slots for this time slot.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleConfirmDelete}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={showDeleteCabSlotDialog} onOpenChange={setShowDeleteCabSlotDialog}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove cab from timeslot?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will remove {deletingCabSlot ? getCab(deletingCabSlot.cabId)?.cabNumber ?? 'this cab' : 'this cab'} from the timeslot for today.
                  You cannot remove a cab slot that has confirmed bookings.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleConfirmDeleteCabSlot}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}
