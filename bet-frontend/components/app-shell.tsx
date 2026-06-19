"use client";

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { UserRole } from '@/lib/dummy-data';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Car,
  CalendarPlus,
  Calendar,
  CalendarClock,
  LayoutDashboard,
  UserCog,
  Truck,
  LogOut,
  Menu,
  X,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const navItems: NavItem[] = [
  // Employee
  { label: 'Book a Cab', href: '/employee/book', icon: <CalendarPlus className="h-5 w-5" />, roles: ['employee'] },
  { label: 'My Bookings', href: '/employee/bookings', icon: <Calendar className="h-5 w-5" />, roles: ['employee'] },
  // Supervisor
  { label: 'Dashboard', href: '/supervisor', icon: <LayoutDashboard className="h-5 w-5" />, roles: ['supervisor'] },
  { label: 'Manage Cabs', href: '/supervisor/cabs', icon: <Car className="h-5 w-5" />, roles: ['supervisor'] },
  { label: 'Manage Drivers', href: '/supervisor/drivers', icon: <Truck className="h-5 w-5" />, roles: ['supervisor'] },
  { label: 'Manage Cab Slot', href: '/supervisor/cab-slots', icon: <CalendarClock className="h-5 w-5" />, roles: ['supervisor'] },
  // Admin
  { label: 'Dashboard', href: '/admin', icon: <LayoutDashboard className="h-5 w-5" />, roles: ['admin'] },
  { label: 'Manage Cabs', href: '/admin/cabs', icon: <Car className="h-5 w-5" />, roles: ['admin'] },
  { label: 'Manage Cab Slot', href: '/admin/cab-slots', icon: <CalendarClock className="h-5 w-5" />, roles: ['admin'] },
  { label: 'Manage Supervisors', href: '/admin/supervisors', icon: <UserCog className="h-5 w-5" />, roles: ['admin'] },
  { label: 'Manage Drivers', href: '/admin/drivers', icon: <Truck className="h-5 w-5" />, roles: ['admin'] },
  { label: 'Booking Settings', href: '/admin/settings', icon: <Settings className="h-5 w-5" />, roles: ['admin'] },
];

interface AppShellProps {
  children: React.ReactNode;
  requiredRoles?: UserRole[];
}

export function AppShell({ children, requiredRoles }: Readonly<AppShellProps>) {
  const { user, logout, isLoading, isAuthenticated, hasRole } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && requiredRoles && !hasRole(requiredRoles)) {
      // Redirect to appropriate home page
      const roleRoutes: Record<UserRole, string> = {
        employee: '/employee',
        supervisor: '/supervisor',
        admin: '/admin',
      };
      if (user) {
        router.push(roleRoutes[user.role]);
      }
    }
  }, [isLoading, isAuthenticated, requiredRoles, hasRole, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (requiredRoles && !hasRole(requiredRoles)) {
    return null;
  }

  const filteredNavItems = navItems.filter(item => item.roles.includes(user.role));
  const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase();
  const dashboardRoutes: Record<UserRole, string> = {
    employee: '/employee',
    supervisor: '/supervisor',
    admin: '/admin',
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-16 items-center px-4 gap-4">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
          
          <button
            type="button"
            onClick={() => router.push(dashboardRoutes[user.role])}
            className="flex items-center gap-2"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
              <Car className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="font-semibold hidden sm:inline-block">Cab Booking</span>
          </button>

          <nav className="hidden lg:flex items-center gap-2">
            {filteredNavItems.map((item) => (
              <Button
                key={item.href}
                variant={pathname === item.href ? "secondary" : "ghost"}
                size="sm"
                onClick={() => router.push(item.href)}
              >
                {item.label}
              </Button>
            ))}
          </nav>

          <div className="flex-1" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex items-center gap-2 px-2">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:block text-left">
                  <p className="text-sm font-medium leading-none">{user.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">{user.role}</p>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push('/settings')}>
                <Settings className="mr-2 h-4 w-4" />
                Account Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 w-64 transform border-r bg-background pt-16 transition-transform duration-200 ease-in-out lg:hidden",
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <nav className="flex flex-col gap-1 p-4">
            {filteredNavItems.map((item) => (
              <Button
                key={item.href}
                variant={pathname === item.href ? "secondary" : "ghost"}
                className={cn(
                  "justify-start gap-3",
                  pathname === item.href && "bg-secondary"
                )}
                onClick={() => {
                  router.push(item.href);
                  setSidebarOpen(false);
                }}
              >
                {item.icon}
                {item.label}
              </Button>
            ))}
          </nav>
        </aside>

        {/* Backdrop for mobile */}
        {sidebarOpen && (
          <button
            type="button"
            aria-label="Close sidebar"
            className="fixed inset-0 z-30 bg-background/80 backdrop-blur-sm md:hidden cursor-default border-0"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Main Content */}
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
