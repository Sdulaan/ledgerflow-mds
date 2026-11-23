import { NextResponse } from 'next/server';
import { hasEnvAdminPasscode, isAdminClaimed } from '@/lib/auth';
import { getDatabaseMode } from '@/lib/db';

export async function GET() {
  return NextResponse.json({
    adminClaimed: isAdminClaimed(),
    envConfigured: hasEnvAdminPasscode(),
    databaseMode: getDatabaseMode(),
  });
}
