import { NextResponse } from 'next/server';
import { listPeople } from '@/lib/store';
import { PROFILE_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const { personId } = await req.json().catch(() => ({}));
  if (!personId) return NextResponse.json({ error: 'Falta personId' }, { status: 400 });

  const people = await listPeople();
  if (people.length && !people.some((p) => p.id === personId)) {
    return NextResponse.json({ error: 'Perfil no encontrado' }, { status: 404 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(PROFILE_COOKIE_NAME, personId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
