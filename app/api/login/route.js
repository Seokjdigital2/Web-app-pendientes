import { NextResponse } from 'next/server';
import { checkPassword, createSessionToken, SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  if (!process.env.APP_PASSWORD) {
    return NextResponse.json({ error: 'Falta configurar APP_PASSWORD en el entorno' }, { status: 500 });
  }
  const { password } = await req.json().catch(() => ({}));
  const ok = await checkPassword(password);
  if (!ok) return NextResponse.json({ error: 'Contraseña incorrecta' }, { status: 401 });

  const token = await createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return res;
}
