 "use client";
 
 import { useEffect, useState } from 'react';
 import { AppShell } from '@/components/app-shell';
 import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
 import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
 import { Switch } from '@/components/ui/switch';
 import { Badge } from '@/components/ui/badge';
import { Truck } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';
 import { useAuth } from '@/lib/auth-context';
 import { supervisorListDrivers, supervisorUpdateDriver } from '@/lib/supervisor-api';
 import type { Driver } from '@/lib/dummy-data';
 
 export default function SupervisorDriverManagementPage() {
   const { token, logout } = useAuth();
   const [drivers, setDrivers] = useState<Driver[]>([]);
 
   const loadDrivers = async () => {
     if (!token) return;
     try {
       const list = await supervisorListDrivers(token);
       setDrivers(list);
     } catch (err: unknown) {
       const e = err as Error & { status?: number };
       if (e.status === 401 || e.status === 403) {
         toast.error('Session expired. Please log in again.');
         logout();
         return;
       }
       toast.error(e.message || 'Failed to load drivers');
     }
   };
 
   useEffect(() => {
     loadDrivers();
   }, [token]);
 
   const handleToggle = async (driver: Driver, checked: boolean) => {
     if (!token) return;
     try {
       await supervisorUpdateDriver(token, Number(driver.id), checked);
       setDrivers(prev => prev.map(d => (d.id === driver.id ? { ...d, active: checked } : d)));
       toast.success(checked ? 'Driver enabled' : 'Driver disabled');
     } catch (err: unknown) {
       const e = err as Error & { status?: number };
       if (e.status === 401 || e.status === 403) {
         toast.error('Session expired. Please log in again.');
         logout();
         return;
       }
       toast.error(e.message || 'Failed to update driver');
     }
   };
 
   return (
     <AppShell requiredRoles={['supervisor']}>
       <div className="space-y-6">
         <div>
           <h1 className="text-3xl font-bold tracking-tight">Driver Management</h1>
           <p className="text-muted-foreground mt-1">
             Enable or disable drivers.
           </p>
         </div>
 
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <Truck className="h-5 w-5" />
              All Drivers ({drivers.length})
              <InfoTooltip content="Toggle drivers on or off. Disabling a driver prevents them from being assigned to new cab slots. Only admins can add or remove drivers." />
            </CardTitle>
            <CardDescription>Supervisors can only toggle driver status.</CardDescription>
          </CardHeader>
           <CardContent>
             <Table>
               <TableHeader>
                 <TableRow>
                   <TableHead>Name</TableHead>
                   <TableHead>Phone</TableHead>
                   <TableHead>Status</TableHead>
                   <TableHead className="text-right">Active</TableHead>
                 </TableRow>
               </TableHeader>
               <TableBody>
                 {drivers.length === 0 ? (
                   <TableRow>
                     <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                       No drivers found.
                     </TableCell>
                   </TableRow>
                 ) : (
                   drivers.map((driver) => (
                     <TableRow key={driver.id}>
                       <TableCell className="font-medium">{driver.name}</TableCell>
                       <TableCell>{driver.phone}</TableCell>
                       <TableCell>
                         <Badge variant={driver.active ? 'default' : 'secondary'}>
                           {driver.active ? 'Active' : 'Inactive'}
                         </Badge>
                       </TableCell>
                       <TableCell className="text-right">
                         <Switch
                           checked={driver.active}
                           onCheckedChange={(checked) => handleToggle(driver, checked)}
                         />
                       </TableCell>
                     </TableRow>
                   ))
                 )}
               </TableBody>
             </Table>
           </CardContent>
         </Card>
       </div>
     </AppShell>
   );
 }
