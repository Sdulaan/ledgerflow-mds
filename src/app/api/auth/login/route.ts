import { NextResponse } from 'next/server';
import { signSessionToken, verifyAdminPassword } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: string };
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      return NextResponse.json(
        { error: 'Password is required.' },
        { status: 400 }
      );
    }

    const result = verifyAdminPassword(password);
    if (!result.ok || !result.user) {
      return NextResponse.json(
        { error: 'Invalid credentials.' },
        { status: 401 }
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
