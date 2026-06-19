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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { adminListDrivers, adminCreateDriver, adminUpdateDriver, adminDeleteDriver } from '@/lib/admin-api';
import { Driver } from '@/lib/dummy-data';
import { Plus, Pencil, Trash2, Truck, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

export default function DriverManagementPage() {
  const { token, logout } = useAuth();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [deletingDriver, setDeletingDriver] = useState<Driver | null>(null);
  
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    active: true,
  });

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const list = await adminListDrivers(token);
      setDrivers(list);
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
      name: '',
      phone: '',
      active: true,
    });
    setEditingDriver(null);
  };

  const handleOpenCreate = () => {
    resetForm();
    setShowDialog(true);
  };

  const handleOpenEdit = (driver: Driver) => {
    setEditingDriver(driver);
    setFormData({
      name: driver.name,
      phone: driver.phone,
      active: driver.active,
    });
    setShowDialog(true);
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.phone) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (!token) return;
    if (editingDriver) {
      try {
        await adminUpdateDriver(token, editingDriver.id, {
          name: formData.name,
          phone_number: formData.phone,
          is_active: formData.active,
        });
        toast.success('Driver updated successfully');
        if (editingDriver.active && !formData.active) {
          toast.info('Driver deactivated; existing cab slot assignments were removed.');
        }
        setShowDialog(false);
        resetForm();
        loadData();
      } catch (err) {
        handleApiError(err, 'Failed to update driver');
      }
      return;
    }
    try {
      await adminCreateDriver(token, { name: formData.name, phone_number: formData.phone });
      toast.success('Driver created successfully');
      setShowDialog(false);
      resetForm();
      loadData();
    } catch (err) {
      handleApiError(err, 'Failed to create driver');
    }
  };

  const handleDelete = async () => {
    if (!deletingDriver) return;
    if (!token) return;
    try {
      await adminDeleteDriver(token, deletingDriver.id);
      toast.success('Driver deleted successfully');
      setShowDeleteDialog(false);
      setDeletingDriver(null);
      loadData();
    } catch (err) {
      handleApiError(err, 'Failed to delete driver');
    }
  };

  return (
    <AppShell requiredRoles={['admin']}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Driver Management</h1>
            <p className="text-muted-foreground mt-1">
              Add, edit, and manage your drivers.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <InfoTooltip content="Create a new driver who can be assigned to cabs and time slots." side="left" />
            <Button onClick={handleOpenCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add Driver
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Truck className="h-5 w-5" />
              All Drivers ({drivers.length})
              <InfoTooltip content="List of all drivers in the system. Active drivers can be assigned to cabs and time slots. Use the edit button to update details or the delete button to remove a driver." />
            </CardTitle>
            <CardDescription>
              Manage drivers who operate your cab fleet
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drivers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      No drivers found. Click "Add Driver" to create one.
                    </TableCell>
                  </TableRow>
                ) : (
                  drivers.map((driver) => (
                    <TableRow key={driver.id}>
                      <TableCell className="font-medium">{driver.name}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-muted-foreground" />
                          {driver.phone}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={driver.active ? 'default' : 'secondary'}>
                          {driver.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenEdit(driver)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setDeletingDriver(driver);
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
            <DialogTitle>{editingDriver ? 'Edit Driver' : 'Add New Driver'}</DialogTitle>
            <DialogDescription>
              {editingDriver ? 'Update the driver details below.' : 'Fill in the details to add a new driver.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                placeholder="e.g., John Smith"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone *</Label>
              <Input
                id="phone"
                placeholder="e.g., +1-555-0123"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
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
              {editingDriver ? 'Save Changes' : 'Add Driver'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Driver?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {deletingDriver?.name}? This action cannot be undone.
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
