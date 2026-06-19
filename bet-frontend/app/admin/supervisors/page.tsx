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
import { adminListSupervisors, adminCreateSupervisor, adminUpdateSupervisor, adminDeleteSupervisor } from '@/lib/admin-api';
import { Supervisor } from '@/lib/dummy-data';
import { Plus, Pencil, Trash2, UserCog, Mail, Award as IdCard } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

export default function SupervisorManagementPage() {
  const { token, logout } = useAuth();
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [editingSupervisor, setEditingSupervisor] = useState<Supervisor | null>(null);
  const [deletingSupervisor, setDeletingSupervisor] = useState<Supervisor | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    empId: '',
    email: '',
    active: true,
  });

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      const list = await adminListSupervisors(token);
      setSupervisors(list);
    } catch {
      setSupervisors([]);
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
      empId: '',
      email: '',
      active: true,
    });
    setEditingSupervisor(null);
  };

  const handleOpenCreate = () => {
    resetForm();
    setShowDialog(true);
  };

  const handleOpenEdit = (supervisor: Supervisor) => {
    setEditingSupervisor(supervisor);
    setFormData({
      name: supervisor.name,
      empId: supervisor.empId,
      email: supervisor.email,
      active: supervisor.active,
    });
    setShowDialog(true);
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.email) {
      toast.error('Please fill in name and email');
      return;
    }

    if (!token) return;
    if (editingSupervisor) {
      try {
        await adminUpdateSupervisor(token, editingSupervisor.id, {
          email: formData.email,
          name: formData.name,
          employee_id: formData.empId || undefined,
          is_active: formData.active,
        });
        toast.success('Supervisor updated successfully');
        setShowDialog(false);
        resetForm();
        loadData();
      } catch (err) {
        handleApiError(err, 'Failed to update supervisor');
      }
      return;
    }
    try {
      await adminCreateSupervisor(token, {
        email: formData.email,
        name: formData.name,
        employee_id: formData.empId || undefined,
      });
      toast.success('Supervisor created successfully');
      setShowDialog(false);
      resetForm();
      loadData();
    } catch (err) {
      handleApiError(err, 'Failed to create supervisor');
    }
  };

  const handleDelete = async () => {
    if (!deletingSupervisor) return;
    if (!token) return;
    try {
      await adminDeleteSupervisor(token, deletingSupervisor.id);
      toast.success('Supervisor deleted successfully');
      setShowDeleteDialog(false);
      setDeletingSupervisor(null);
      loadData();
    } catch (err) {
      handleApiError(err, 'Failed to delete supervisor');
    }
  };

  return (
    <AppShell requiredRoles={['admin']}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Supervisor Management</h1>
            <p className="text-muted-foreground mt-1">
              Add, edit, and manage supervisors.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <InfoTooltip content="Create a new supervisor who can manage cabs, drivers, and time slots on a day-to-day basis." side="left" />
            <Button onClick={handleOpenCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add Supervisor
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <UserCog className="h-5 w-5" />
              All Supervisors ({supervisors.length})
              <InfoTooltip content="List of all supervisors. Supervisors can toggle driver/cab status and manage cab slot assignments for daily operations." />
            </CardTitle>
            <CardDescription>
              Manage supervisors who oversee operations
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {supervisors.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      No supervisors found. Click "Add Supervisor" to create one.
                    </TableCell>
                  </TableRow>
                ) : (
                  supervisors.map((supervisor) => (
                    <TableRow key={supervisor.id}>
                      <TableCell className="font-medium">{supervisor.name}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <IdCard className="h-4 w-4 text-muted-foreground" />
                          {supervisor.empId}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-muted-foreground" />
                          {supervisor.email}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={supervisor.active ? 'default' : 'secondary'}>
                          {supervisor.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenEdit(supervisor)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setDeletingSupervisor(supervisor);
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
            <DialogTitle>{editingSupervisor ? 'Edit Supervisor' : 'Add New Supervisor'}</DialogTitle>
            <DialogDescription>
              {editingSupervisor ? 'Update the supervisor details below.' : 'Fill in the details to add a new supervisor.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                placeholder="e.g., Jane Smith"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="empId">Employee ID *</Label>
              <Input
                id="empId"
                placeholder="e.g., SUP002"
                value={formData.empId}
                onChange={(e) => setFormData({ ...formData, empId: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                placeholder="e.g., jane@company.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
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
              {editingSupervisor ? 'Save Changes' : 'Add Supervisor'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Supervisor?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {deletingSupervisor?.name}? This action cannot be undone.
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
