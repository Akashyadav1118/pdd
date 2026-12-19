'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import type { User } from '@/types';

export default function OAuthCallbackPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');

    if (!accessToken || !refreshToken) {
      router.replace('/login');
      return;
    }

    useAuthStore.getState().setTokens(accessToken, refreshToken);
    apiRequest<User>('/auth/me')
      .then((user) => {
        setAuth(user, accessToken, refreshToken);
        router.replace('/dashboard');
      })
      .catch(() => {
        router.replace('/login');
      });
  }, [router, setAuth]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-muted-foreground">Completing sign-in...</p>
    </div>
  );
}
