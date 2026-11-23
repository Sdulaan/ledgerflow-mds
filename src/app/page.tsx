'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { AuthGate, type AuthSession } from '@/components/AuthGate';

export default function HomePage() {
  // Hold the jose signed Bearer token strictly in React memory (never localStorage/sessionStorage).
  const [session, setSession] = useState<AuthSession | null>(null);

  if (!session) {
    return <AuthGate onAuthenticated={setSession} />;
  }

  return (
    <AppShell
      session={session}
      onSessionChange={setSession}
      onSignOut={() => setSession(null)}
    />
  );
}
