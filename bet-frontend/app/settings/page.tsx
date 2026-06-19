"use client";

import React from "react"

import { useAuth } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ShieldCheck, User } from 'lucide-react';
import { InfoTooltip } from '@/components/info-tooltip';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <AppShell requiredRoles={['employee', 'admin', 'supervisor']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Account Settings</h1>
          <p className="text-muted-foreground mt-1">
            Manage your account settings and security.
          </p>
        </div>

        {/* User Info Card */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-5 w-5" />
              Profile Information
              <InfoTooltip content="Your account details as registered in the system. Contact an admin if you need to update your name or role." />
            </CardTitle>
            <CardDescription>
              Your account details
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="text-muted-foreground text-xs">Name</Label>
                <p className="font-medium">{user?.name}</p>
              </div>
              <div>
                <Label className="text-muted-foreground text-xs">Email</Label>
                <p className="font-medium">{user?.email}</p>
              </div>
              <div>
                <Label className="text-muted-foreground text-xs">Employee ID</Label>
                <p className="font-medium">{user?.empId}</p>
              </div>
              <div>
                <Label className="text-muted-foreground text-xs">Role</Label>
                <p className="font-medium capitalize">{user?.role}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* OTP Security Card */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" />
              OTP Security
              <InfoTooltip content="This system uses one-time passwords sent to your email instead of traditional passwords for enhanced security." />
            </CardTitle>
            <CardDescription>
              Passwords are disabled. Use OTP to sign in securely.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-sm text-muted-foreground">
              We send a one-time password (OTP) to your email each time you sign in.
              OTPs expire in 5 minutes.
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
