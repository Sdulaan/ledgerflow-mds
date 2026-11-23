import { NextResponse } from 'next/server';
import { claimFirstRunAdmin, signSessionToken } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      password?: string;
      name?: string;
      email?: string;
    };

    const result = claimFirstRunAdmin({
      password: typeof body.password === 'string' ? body.password : '',
      name: typeof body.name === 'string' ? body.name : undefined,
      email: typeof body.email === 'string' ? body.email : undefined,
    });

    if (!result.ok || !result.user) {
      return NextResponse.json(
        { error: result.error || 'Unable to complete administrator setup.' },
        { status: 400 }
      );
    }

    const token = await signSessionToken(result.user, { canSwitchRole: true });
    return NextResponse.json({
      token,
      user: { ...result.user, canSwitchRole: true },
    });
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400 }
    );
  }
}
