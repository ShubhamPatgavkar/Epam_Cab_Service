"use client";

import { AppShell } from '@/components/app-shell';
import { CabSlotManagement } from '@/components/cab-slot-management';

export default function AdminCabSlotsPage() {
  return (
    <AppShell requiredRoles={['admin']}>
      <CabSlotManagement mode="admin" />
    </AppShell>
  );
}
