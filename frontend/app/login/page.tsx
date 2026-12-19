'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Sparkles } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { API_BASE_URL, apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LanguageSwitcher } from '@/components/ui/language-switcher';
import type { User } from '@/types';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const { t } = useTranslation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const data = await apiRequest<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuth(data.user, data.accessToken, data.refreshToken);
      router.push('/dashboard');
    } catch (err) {
      setServerError((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-end">
            <LanguageSwitcher compact />
          </div>
          <div className="mx-auto h-11 w-11 rounded-xl bg-primary text-white flex items-center justify-center">
            <Sparkles className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">{t('welcomeBack')}</CardTitle>
          <CardDescription>{t('appName')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                Email Address
              </label>
              <Input
                id="email"
                type="email"
                placeholder="demo@voiceflow.ai"
                data-testid="login-email-input"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive" data-testid="login-email-error">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-primary hover:underline"
                  data-testid="forgot-password-link"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                data-testid="login-password-input"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-destructive" data-testid="login-password-error">
                  {errors.password.message}
                </p>
              )}
            </div>

            {serverError && (
              <div
                className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive"
                role="alert"
                data-testid="login-server-error"
              >
                {serverError}
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting}
              data-testid="login-submit-button"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </Button>
          </form>

          <div className="relative my-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
            </div>
          </div>

          <a href={`${API_BASE_URL}/auth/google`} className="block">
            <Button variant="outline" type="button" className="w-full" data-testid="google-oauth-button">
              Continue with Google
            </Button>
          </a>

          <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Quick Fill Seeded Accounts:</p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="flex-1 text-xs"
                data-testid="quick-fill-demo"
                onClick={() => {
                  setValue('email', 'demo@voiceflow.ai');
                  setValue('password', 'DemoUser@123!');
                }}
              >
                Demo User
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="flex-1 text-xs"
                data-testid="quick-fill-admin"
                onClick={() => {
                  setValue('email', 'admin@voiceflow.ai');
                  setValue('password', 'AdminUser@123!');
                }}
              >
                Admin User
              </Button>
            </div>
          </div>

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="text-primary font-medium hover:underline" data-testid="register-link">
              Create account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
