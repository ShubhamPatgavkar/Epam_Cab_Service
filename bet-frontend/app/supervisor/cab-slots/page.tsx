"use client";

import { AppShell } from '@/components/app-shell';
import { CabSlotManagement } from '@/components/cab-slot-management';

export default function SupervisorCabSlotsPage() {
  return (
    <AppShell requiredRoles={['supervisor']}>
      <CabSlotManagement mode="supervisor" />
    </AppShell>
  );
}
