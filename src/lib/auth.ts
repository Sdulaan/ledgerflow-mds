import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { SessionUser, UserRole } from './types';

const ISSUER = 'ledgerflow-collection-system';
const AUDIENCE = 'ledgerflow-web';
const SESSION_TTL = '12h';

interface AuthState {
  signingKey: Uint8Array;
  claimedAdminHash: string | null;
  claimedAdminSalt: string | null;
  claimedAdminName: string;
  claimedAdminEmail: string;
}

const globalForAuth = globalThis as typeof globalThis & {
  __ledgerflowAuthState?: AuthState;
};

function getAuthState(): AuthState {
  if (!globalForAuth.__ledgerflowAuthState) {
    const envSecret = process.env.SESSION_SECRET?.trim();
    const rawSecret =
      envSecret && envSecret.length >= 16
        ? Buffer.from(envSecret, 'utf8')
        : crypto.randomBytes(32);

    globalForAuth.__ledgerflowAuthState = {
      signingKey: new Uint8Array(rawSecret),
      claimedAdminHash: null,
      claimedAdminSalt: null,
      claimedAdminName: 'Finance Administrator',
      claimedAdminEmail: 'admin@ledgerflow.local',
    };
  }
  return globalForAuth.__ledgerflowAuthState;
}

export function hashPassword(password: string, saltHex?: string): {
  salt: string;
  hash: string;
} {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hasEnvAdminPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function isAdminClaimed(): boolean {
  const state = getAuthState();
  return hasEnvAdminPasscode() || Boolean(state.claimedAdminHash);
}

export function claimFirstRunAdmin(params: {
  password: string;
  name?: string;
  email?: string;
}): { ok: boolean; error?: string; user?: SessionUser } {
  if (isAdminClaimed()) {
    return {
      ok: false,
      error: 'Administrator credentials are already configured. Please sign in.',
    };
  }
  if (!params.password || params.password.length < 6) {
    return {
      ok: false,
      error: 'Password must be at least 6 characters long.',
    };
  }

  const state = getAuthState();
  const { salt, hash } = hashPassword(params.password);
  state.claimedAdminSalt = salt;
  state.claimedAdminHash = hash;
  if (params.name?.trim()) state.claimedAdminName = params.name.trim();
  if (params.email?.trim()) state.claimedAdminEmail = params.email.trim();

  return {
    ok: true,
    user: {
      id: 'usr-admin',
      name: state.claimedAdminName,
      email: state.claimedAdminEmail,
      role: 'admin',
      collectorId: null,
    },
  };
}

export function verifyAdminPassword(password: string): {
  ok: boolean;
  user?: SessionUser;
} {
  const state = getAuthState();
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  if (envPass && envPass.length > 0) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false };
    }
    return {
      ok: true,
      user: {
        id: 'usr-admin',
        name: state.claimedAdminName,
        email: state.claimedAdminEmail,
        role: 'admin',
        collectorId: null,
      },
    };
  }

  if (!state.claimedAdminHash || !state.claimedAdminSalt) {
    return { ok: false };
  }

  const matched = verifyPassword(
    password,
    state.claimedAdminSalt,
    state.claimedAdminHash
  );
  if (!matched) return { ok: false };

  return {
    ok: true,
    user: {
      id: 'usr-admin',
      name: state.claimedAdminName,
      email: state.claimedAdminEmail,
      role: 'admin',
      collectorId: null,
    },
  };
}

export async function signSessionToken(
  user: SessionUser,
  options?: { canSwitchRole?: boolean }
): Promise<string> {
  const { signingKey } = getAuthState();
  const canSwitchRole = options?.canSwitchRole ?? user.role === 'admin';
  return new SignJWT({
    name: user.name,
    email: user.email,
    role: user.role,
    collectorId: user.collectorId,
    canSwitchRole,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setExpirationTime(SESSION_TTL)
    .sign(signingKey);
}

export async function verifySessionToken(
  token: string
): Promise<(SessionUser & { canSwitchRole?: boolean }) | null> {
  if (!token || typeof token !== 'string') return null;
  try {
    const { signingKey } = getAuthState();
    const { payload } = await jwtVerify(token, signingKey, {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const role = payload.role as UserRole;
    if (role !== 'admin' && role !== 'collector' && role !== 'viewer') {
      return null;
    }
    if (!payload.sub || typeof payload.name !== 'string') {
      return null;
    }
    return {
      id: payload.sub,
      name: payload.name,
      email: typeof payload.email === 'string' ? payload.email : '',
      role,
      collectorId:
        typeof payload.collectorId === 'string' ? payload.collectorId : null,
      canSwitchRole: Boolean(payload.canSwitchRole),
    };
  } catch {
    return null;
  }
}

export async function getSessionFromRequest(
  request: Request
): Promise<(SessionUser & { canSwitchRole?: boolean }) | null> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return verifySessionToken(token);
}
