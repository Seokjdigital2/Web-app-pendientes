import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, PROFILE_COOKIE_NAME } from '@/lib/auth';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  res.cookies.delete(PROFILE_COOKIE_NAME);
  return res;
}
