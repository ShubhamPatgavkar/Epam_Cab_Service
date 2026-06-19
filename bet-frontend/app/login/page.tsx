"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, LogIn, UserPlus, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { InfoTooltip } from '@/components/info-tooltip';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export default function LoginPage() {
  const router = useRouter();
  const { tryDevLogin, requestOtp, loginWithOtp, registerWithOtp, userExists, isAuthenticated, user } = useAuth();

  const [activeTab, setActiveTab] = useState('login');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoginLoading, setIsLoginLoading] = useState(false);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmpId, setRegEmpId] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regOtp, setRegOtp] = useState('');
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [registerError, setRegisterError] = useState('');
  const [isRegisterLoading, setIsRegisterLoading] = useState(false);

  // Redirect if already authenticated (using useEffect to avoid render-time navigation)
  useEffect(() => {
    if (isAuthenticated && user) {
      const roleRoutes: Record<string, string> = {
        employee: '/employee',
        supervisor: '/supervisor',
        admin: '/admin',
      };
      router.push(roleRoutes[user.role] || '/');
    }
  }, [isAuthenticated, user, router]);

  // Show loading or nothing while redirecting
  if (isAuthenticated && user) {
    return null;
  }

  const showOtpSentFeedback = (otp?: string) => {
    if (otp) {
      toast.success('OTP sent', {
        description: `Demo OTP: ${otp} (valid for 5 minutes)`,
      });
    } else {
      toast.success('OTP sent', {
        description: 'Check your email for the code.',
      });
    }
  };

  const handleSendLoginOtp = async () => {
    if (isLoginLoading) return;
    if (!loginEmail) {
      setLoginError('Please enter your email');
      return;
    }
    if (!isValidEmail(loginEmail)) {
      setLoginError('Please enter a valid email address');
      return;
    }
    setIsLoginLoading(true);
    setLoginError('');
    // [DEV] Try dev-login first (no OTP). If backend has DEV_OTP_BYPASS=true, we get a token and redirect.
    const devResult = await tryDevLogin(loginEmail);
    if (devResult.success && devResult.user) {
      const roleRoutes: Record<string, string> = {
        admin: '/admin',
        supervisor: '/supervisor',
        employee: '/employee',
      };
      router.push(roleRoutes[devResult.user.role] || '/employee');
      setIsLoginLoading(false);
      return;
    }
    const exists = await Promise.resolve(userExists(loginEmail));
    if (!exists) {
      setLoginError('');
      setRegisterError('User not found. Please register first.');
      setActiveTab('register');
      setIsLoginLoading(false);
      return;
    }
    try {
      const result = await Promise.resolve(requestOtp(loginEmail));
      if (result.success) {
        setLoginOtpSent(true);
        showOtpSentFeedback(result.otp);
      } else {
        setLoginError(result.error || 'Failed to send OTP');
      }
    } catch {
      setLoginError('Failed to send OTP');
    }
    setIsLoginLoading(false);
  };

  const handleVerifyLogin = async () => {
    if (!loginEmail || !loginOtp) {
      setLoginError('Please enter the OTP sent to your email');
      return;
    }
    setIsLoginLoading(true);
    setLoginError('');
    try {
      const result = await loginWithOtp(loginEmail, loginOtp);
      if (result.success && result.user) {
        const roleRoutes: Record<string, string> = {
          admin: '/admin',
          supervisor: '/supervisor',
          employee: '/employee',
        };
        router.push(roleRoutes[result.user.role] || '/employee');
      } else {
        setLoginError(result.error || 'OTP verification failed');
      }
    } catch {
      setLoginError('OTP verification failed');
    }
    setIsLoginLoading(false);
  };

  const handleSendRegisterOtp = async () => {
    if (isRegisterLoading) return;
    if (!regName || !regEmpId || !regEmail) {
      setRegisterError('Please fill in all fields');
      return;
    }
    if (!isValidEmail(regEmail)) {
      setRegisterError('Please enter a valid email address');
      return;
    }
    setIsRegisterLoading(true);
    setRegisterError('');
    const exists = await Promise.resolve(userExists(regEmail));
    if (exists) {
      setRegisterError('');
      setLoginError('User already exists. Please login.');
      setActiveTab('login');
      setIsRegisterLoading(false);
      return;
    }
    try {
      const result = await Promise.resolve(
        requestOtp(regEmail, { name: regName, employee_id: regEmpId })
      );
      if (result.success) {
        setRegOtpSent(true);
        showOtpSentFeedback(result.otp);
      } else {
        setRegisterError(result.error || 'Failed to send OTP');
      }
    } catch {
      setRegisterError('Failed to send OTP');
    }
    setIsRegisterLoading(false);
  };

  const handleVerifyRegister = async () => {
    if (!regOtp || !regEmail) {
      setRegisterError('Please enter the OTP sent to your email');
      return;
    }
    setIsRegisterLoading(true);
    setRegisterError('');
    try {
      const result = await registerWithOtp({
        name: regName,
        empId: regEmpId,
        email: regEmail,
        code: regOtp,
      });

      if (result.success && result.user) {
        const roleRoutes: Record<string, string> = {
          admin: '/admin',
          supervisor: '/supervisor',
          employee: '/employee',
        };
        router.push(roleRoutes[result.user.role] || '/employee');
      } else {
        setRegisterError(result.error || 'Registration failed');
      }
    } catch {
      setRegisterError('Registration failed');
    }
    setIsRegisterLoading(false);
  };

  return (
    <div className="min-h-screen bg-muted/30 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary">
            <Car className="h-7 w-7 text-primary-foreground" />
          </div>
          <div>
            <CardTitle className="text-2xl">Cab Booking System</CardTitle>
            <CardDescription className="mt-2">
              Sign in or create an account to access the cab booking portal
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(value) => { setActiveTab(value); setLoginError(''); setRegisterError(''); }} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login" className="flex items-center gap-2">
                <LogIn className="h-4 w-4" />
                Login
                <InfoTooltip content="Sign in with your registered email. An OTP will be sent for verification." />
              </TabsTrigger>
              <TabsTrigger value="register" className="flex items-center gap-2">
                <UserPlus className="h-4 w-4" />
                Register
                <InfoTooltip content="Create a new employee account. You'll need your name, employee ID, and company email." />
              </TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="space-y-4 pt-4 border-t mt-4">
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (loginOtpSent) handleVerifyLogin();
                  else handleSendLoginOtp();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="you@company.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                </div>
                {loginOtpSent && (
                  <div className="space-y-2">
                    <Label htmlFor="login-otp">OTP</Label>
                    <Input
                      id="login-otp"
                      type="text"
                      placeholder="Enter 6-digit OTP"
                      value={loginOtp}
                      onChange={(e) => setLoginOtp(e.target.value)}
                    />
                  </div>
                )}
                {loginError && (
                  <p className="text-sm text-destructive">{loginError}</p>
                )}
                <div className="grid gap-2">
                  <Button
                    type={loginOtpSent ? 'button' : 'submit'}
                    variant="outline"
                    onClick={loginOtpSent ? handleSendLoginOtp : undefined}
                    disabled={isLoginLoading}
                  >
                    <Mail className="mr-2 h-4 w-4" />
                    {(() => {
                      if (isLoginLoading && !loginOtpSent) return 'Sending...';
                      if (loginOtpSent) return 'Resend OTP';
                      return 'Send OTP';
                    })()}
                  </Button>
                  <Button
                    type={loginOtpSent ? 'submit' : 'button'}
                    disabled={!loginOtpSent || isLoginLoading}
                  >
                    <LogIn className="mr-2 h-4 w-4" />
                    {isLoginLoading && loginOtpSent ? 'Verifying...' : 'Verify & Login'}
                  </Button>
                </div>
              </form>
            </TabsContent>

            <TabsContent value="register" className="space-y-4 pt-4 border-t mt-4">
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (regOtpSent) handleVerifyRegister();
                  else handleSendRegisterOtp();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="reg-name">Full Name</Label>
                  <Input
                    id="reg-name"
                    type="text"
                    placeholder="John Doe"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-empid">Employee ID</Label>
                  <Input
                    id="reg-empid"
                    type="text"
                    placeholder="EMP001"
                    value={regEmpId}
                    onChange={(e) => setRegEmpId(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-email">Email</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    placeholder="you@company.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                  />
                </div>
                {regOtpSent && (
                  <div className="space-y-2">
                    <Label htmlFor="reg-otp">OTP</Label>
                    <Input
                      id="reg-otp"
                      type="text"
                      placeholder="Enter 6-digit OTP"
                      value={regOtp}
                      onChange={(e) => setRegOtp(e.target.value)}
                    />
                  </div>
                )}
                {registerError && (
                  <p className="text-sm text-destructive">{registerError}</p>
                )}
                <div className="grid gap-2">
                  <Button
                    type={regOtpSent ? 'button' : 'submit'}
                    variant="outline"
                    onClick={regOtpSent ? handleSendRegisterOtp : undefined}
                    disabled={isRegisterLoading}
                  >
                    <Mail className="mr-2 h-4 w-4" />
                    {(() => {
                      if (isRegisterLoading && !regOtpSent) return 'Sending...';
                      if (regOtpSent) return 'Resend OTP';
                      return 'Send OTP';
                    })()}
                  </Button>
                  <Button
                    type={regOtpSent ? 'submit' : 'button'}
                    disabled={!regOtpSent || isRegisterLoading}
                  >
                    <UserPlus className="mr-2 h-4 w-4" />
                    {isRegisterLoading && regOtpSent ? 'Verifying...' : 'Verify & Register'}
                  </Button>
                </div>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
