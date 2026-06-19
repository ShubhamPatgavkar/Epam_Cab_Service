"use client";

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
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
import { Switch } from '@/components/ui/switch';
import { adminListCabs, adminListDrivers, adminCreateCab, adminUpdateCab, adminDeleteCab } from '@/lib/admin-api';
import { Cab, Driver } from '@/lib/dummy-data';
import { Plus, Pencil, Trash2, Car } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

export default function CabManagementPage() {
  const { token, logout } = useAuth();
  const [cabs, setCabs] = useState<Cab[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [editingCab, setEditingCab] = useState<Cab | null>(null);
  const [deletingCab, setDeletingCab] = useState<Cab | null>(null);
  
  const [formData, setFormData] = useState({
    cabNumber: '',
    model: '',
    capacity: '4',
    driverId: 'unassigned',
    active: true,
  });

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const cabList = await adminListCabs(token);
      setCabs(cabList);
    } catch {
      setCabs([]);
    }
    try {
      const driverList = await adminListDrivers(token);
      setDrivers(Array.isArray(driverList) ? driverList : []);
    } catch {
      setDrivers([]);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApiError = (err: unknown, fallback: string) => {
    const e = err as Error & { status?: number };
    if (e.status === 401 || e.status === 403) {
      toast.error('Session expired. Please log in again.');
      logout();
      return;
    }
    toast.error(e.message || fallback);
  };

  const resetForm = () => {
    setFormData({
      cabNumber: '',
      model: '',
      capacity: '4',
      driverId: 'unassigned',
      active: true,
    });
    setEditingCab(null);
  };

  const handleOpenCreate = () => {
    resetForm();
    setShowDialog(true);
  };

  const handleOpenEdit = (cab: Cab) => {
    setEditingCab(cab);
    setFormData({
      cabNumber: cab.cabNumber,
      model: cab.model,
      capacity: cab.capacity.toString(),
      driverId: cab.driverId || 'unassigned',
      active: cab.active,
    });
    setShowDialog(true);
  };

  const handleSubmitApiEdit = async () => {
    if (!editingCab || !token) return;
    await adminUpdateCab(token, editingCab.id, {
      cab_number: formData.cabNumber,
      capacity: parseInt(formData.capacity),
      cab_type: formData.model,
      driver_id: formData.driverId === 'unassigned' ? null : Number(formData.driverId),
      is_active: formData.active,
    });
    toast.success('Cab updated successfully');
    if (editingCab.active && !formData.active) {
      toast.info('Cab deactivated; existing cab slot assignments were removed.');
    }
    setShowDialog(false);
    resetForm();
    loadData();
  };

  const handleSubmitApiCreate = async () => {
    if (!token) return;
    await adminCreateCab(token, {
      cab_number: formData.cabNumber,
      capacity: parseInt(formData.capacity),
      cab_type: formData.model,
    });
    toast.success('Cab created successfully');
    setShowDialog(false);
    resetForm();
    loadData();
  };

  const handleSubmit = async () => {
    if (!formData.cabNumber || !formData.model) {
      toast.error('Please fill in all required fields');
      return;
    }
    if (!token) return;
    if (editingCab) {
      try {
        await handleSubmitApiEdit();
      } catch (err) {
        handleApiError(err, 'Failed to update cab');
      }
    } else {
      try {
        await handleSubmitApiCreate();
      } catch (err) {
        handleApiError(err, 'Failed to create cab');
      }
    }
  };

  const handleDelete = async () => {
    if (!deletingCab) return;
    if (!token) return;
    try {
      await adminDeleteCab(token, deletingCab.id);
      toast.success('Cab deleted successfully');
      setShowDeleteDialog(false);
      setDeletingCab(null);
      loadData();
    } catch (err) {
      handleApiError(err, 'Failed to delete cab');
    }
  };

  const getDriverName = (driverId: string | null) => {
    if (!driverId) return 'Unassigned';
    const driver = drivers.find(d => d.id === driverId);
    return driver?.name || 'Unknown';
  };

  return (
    <AppShell requiredRoles={['admin']}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Cab Management</h1>
            <p className="text-muted-foreground mt-1">
              Add, edit, and manage your cab fleet.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <InfoTooltip content="Register a new cab in the fleet. You can assign a driver and set the seating capacity." side="left" />
            <Button onClick={handleOpenCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add Cab
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Car className="h-5 w-5" />
              All Cabs ({cabs.length})
              <InfoTooltip content="List of all cabs in the fleet. Each cab has a number, model, capacity, and optional driver assignment. Deactivating a cab removes it from all slot assignments." />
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
                      No cabs found. Click "Add Cab" to create one.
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
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenEdit(cab)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setDeletingCab(cab);
                              setShowDeleteDialog(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCab ? 'Edit Cab' : 'Add New Cab'}</DialogTitle>
            <DialogDescription>
              {editingCab ? 'Update the cab details below.' : 'Fill in the details to add a new cab.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="cabNumber">Cab Number *</Label>
              <Input
                id="cabNumber"
                placeholder="e.g., CAB-005"
                value={formData.cabNumber}
                onChange={(e) => setFormData({ ...formData, cabNumber: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="model">Model *</Label>
              <Input
                id="model"
                placeholder="e.g., Toyota Camry"
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="capacity">Capacity</Label>
              <Select
                value={formData.capacity}
                onValueChange={(value) => setFormData({ ...formData, capacity: value })}
              >
                <SelectTrigger id="capacity">
                  <SelectValue placeholder="Select capacity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="4">4 seater</SelectItem>
                  <SelectItem value="7">7 seater</SelectItem>
                </SelectContent>
              </Select>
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
                  {drivers.map((driver) => (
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
              {editingCab ? 'Save Changes' : 'Add Cab'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Cab?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete cab {deletingCab?.cabNumber}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
