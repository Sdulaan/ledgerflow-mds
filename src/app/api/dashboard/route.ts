import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { listBatches, listCollectors } from '@/lib/db';
import { computeMasterDashboardData } from '@/lib/domain';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const yearParam = Number(searchParams.get('year') || '2026');
  const year = Number.isFinite(yearParam) && yearParam >= 2000 ? yearParam : 2026;
  const month = searchParams.get('month') || `${year}-11`;
  const collectorId = searchParams.get('collectorId') || 'all';

  const [batches, collectors] = await Promise.all([
    listBatches(),
    listCollectors(),
  ]);

  const dashboard = computeMasterDashboardData(
    batches,
    collectors,
    year,
    month,
    collectorId
  );

  return NextResponse.json({ dashboard, collectors });
}
