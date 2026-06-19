"use client";

import { useState, useEffect } from 'react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/auth-context';
import { supervisorListCabs, supervisorListDrivers, supervisorUpdateCab } from '@/lib/supervisor-api';
import { Cab, Driver } from '@/lib/dummy-data';
import { Pencil, Car } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

export default function SupervisorCabManagementPage() {
  const { token, logout } = useAuth();
  const [cabs, setCabs] = useState<Cab[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingCab, setEditingCab] = useState<Cab | null>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    cabNumber: '',
    model: '',
    driverId: 'unassigned',
    active: true,
  });

  const loadData = async () => {
    if (!token) return;
    try {
      const [cabList, driverList] = await Promise.all([
        supervisorListCabs(token),
        supervisorListDrivers(token),
      ]);
      setCabs(cabList);
      setDrivers(driverList);
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 401 || e.status === 403) {
        toast.error('Session expired. Please log in again.');
        logout();
        return;
      }
      toast.error(e.message || 'Failed to load cabs');
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const resetForm = () => {
    setFormData({
      cabNumber: '',
      model: '',
      driverId: 'unassigned',
      active: true,
    });
    setEditingCab(null);
  };

  const handleOpenEdit = (cab: Cab) => {
    setEditingCab(cab);
    setFormData({
      cabNumber: cab.cabNumber,
      model: cab.model,
      driverId: cab.driverId || 'unassigned',
      active: cab.active,
    });
    setShowDialog(true);
  };

  const handleSubmit = () => {
    if (!editingCab) return;

    if (token) {
      supervisorUpdateCab(token, Number(editingCab.id), {
        driver_id: formData.driverId === 'unassigned' ? null : Number(formData.driverId),
        is_active: formData.active,
      })
        .then(() => toast.success('Cab updated successfully'))
        .catch((err: unknown) => {
          const e = err as Error & { status?: number };
          if (e.status === 401 || e.status === 403) {
            toast.error('Session expired. Please log in again.');
            logout();
            return;
          }
          toast.error(e.message || 'Failed to update cab');
        });
    }

    setShowDialog(false);
    resetForm();
    loadData();
  };

  const getDriverName = (driverId: string | null) => {
    if (!driverId) return 'Unassigned';
    const driver = drivers.find(d => d.id === driverId);
    return driver?.name || 'Unknown';
  };

  return (
    <AppShell requiredRoles={['supervisor']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Cab Management</h1>
          <p className="text-muted-foreground mt-1">
            View and manage cab assignments.
          </p>
        </div>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Car className="h-5 w-5" />
              All Cabs ({cabs.length})
              <InfoTooltip content="View and manage cab assignments. You can assign drivers and toggle cab status." />
            </CardTitle>
            <CardDescription>
              Manage your fleet of cabs and their assignments
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cab Number</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Capacity</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cabs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No cabs found.
                    </TableCell>
                  </TableRow>
                ) : (
                  cabs.map((cab) => (
                    <TableRow key={cab.id}>
                      <TableCell className="font-medium">{cab.cabNumber}</TableCell>
                      <TableCell>{cab.model}</TableCell>
                      <TableCell>{cab.capacity} seats</TableCell>
                      <TableCell>{getDriverName(cab.driverId)}</TableCell>
                      <TableCell>
                        <Badge variant={cab.active ? 'default' : 'secondary'}>
                          {cab.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEdit(cab)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Cab</DialogTitle>
            <DialogDescription>
              Update the cab driver assignment and status.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="cabNumber">Cab Number</Label>
              <Input
                id="cabNumber"
                value={formData.cabNumber}
                disabled
                readOnly
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="model">Model</Label>
              <Input
                id="model"
                value={formData.model}
                disabled
                readOnly
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="driver">Assigned Driver</Label>
              <Select
                value={formData.driverId}
                onValueChange={(value) => setFormData({ ...formData, driverId: value })}
              >
                <SelectTrigger id="driver">
                  <SelectValue placeholder="Select driver (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {drivers.filter(d => d.active).map((driver) => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="active">Active</Label>
              <Switch
                id="active"
                checked={formData.active}
                onCheckedChange={(checked) => setFormData({ ...formData, active: checked })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
