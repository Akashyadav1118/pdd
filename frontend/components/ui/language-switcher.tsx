'use client';

import React from 'react';
import { Globe } from 'lucide-react';
import { UI_LANGUAGES } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth-store';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const language = useAuthStore((s) => s.language);
  const setLanguage = useAuthStore((s) => s.setLanguage);

  return (
    <div className="inline-flex items-center gap-1.5">
      <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
      <select
        aria-label="Select application language"
        data-testid="language-switcher"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className={`h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          compact ? 'max-w-[115px]' : 'w-full'
        }`}
      >
        {UI_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName} ({lang.name})
          </option>
        ))}
      </select>
    </div>
  );
}
