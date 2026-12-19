'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Brain, CheckCircle2, Download, Mic, Search, Shield, Sparkles, Volume2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LanguageSwitcher } from '@/components/ui/language-switcher';
import { useAuthStore } from '@/store/auth-store';

const FEATURES = [
  {
    icon: Mic,
    title: 'Studio Voice Capture',
    desc: 'Record with real-time waveform visualization or upload MP3, WAV, OGG, and M4A audio.',
  },
  {
    icon: Brain,
    title: 'AI Structuring & Summaries',
    desc: 'Automatic Whisper transcription, grammar cleanup, key points, action items, and auto-tagging.',
  },
  {
    icon: Search,
    title: 'Semantic & Natural Search',
    desc: 'Find ideas by meaning, natural language questions, tags, folders, or date ranges.',
  },
  {
    icon: Volume2,
    title: 'Neural Text-to-Speech',
    desc: 'Listen to notes or executive summaries hands-free with selectable voices and speeds.',
  },
  {
    icon: Shield,
    title: 'Enterprise Security',
    desc: 'JWT refresh rotation, role-based access control, S3 encryption, and audit logging.',
  },
  {
    icon: CheckCircle2,
    title: 'Smart Reminders',
    desc: 'One-time and recurring alerts delivered via WebSocket notifications and email.',
  },
];

export default function LandingPage() {
  const user = useAuthStore((s) => s.user);
  const { t } = useTranslation();
  const { canInstall, installApp } = usePwaInstall();

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/40">
      <header className="border-b bg-card/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-xl">
            <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <span>{t('appName')}</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher compact />
            {canInstall && (
              <Button variant="outline" size="sm" onClick={installApp} data-testid="landing-install-btn">
                <Download className="h-4 w-4" /> {t('installApp')}
              </Button>
            )}
            {user ? (
              <Link href="/dashboard">
                <Button data-testid="landing-dashboard-btn">
                  {t('dashboard')} <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" data-testid="landing-login-btn">
                    {t('signIn')}
                  </Button>
                </Link>
                <Link href="/register">
                  <Button data-testid="landing-register-btn">
                    {t('getStarted')} <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="text-center max-w-3xl mx-auto space-y-6"
        >
          <span className="inline-flex items-center gap-2 rounded-full border bg-primary/10 text-primary px-4 py-1.5 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            Multilingual AI Voice Note App
          </span>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight">
            {t('heroTitle')}
          </h1>
          <p className="text-lg text-muted-foreground">
            {t('heroSubtitle')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link href={user ? '/recorder' : '/register'}>
              <Button size="lg" data-testid="hero-cta-button">
                {t('startTakingNotes')} <Mic className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline" data-testid="hero-signin-button">
                {t('signIn')}
              </Button>
            </Link>
          </div>
        </motion.section>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-20">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="hover:border-primary/40 transition-colors">
                <CardContent className="p-6 space-y-3">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="font-semibold text-lg">{f.title}</h2>
                  <p className="text-sm text-muted-foreground">{f.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </section>
      </main>
    </div>
  );
}
