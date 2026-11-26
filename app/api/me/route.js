import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { listPeople, ensureCoreTeam, getPerson } from '@/lib/store';
import { PROFILE_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureCoreTeam();
    const people = await listPeople();
    const personId = cookies().get(PROFILE_COOKIE_NAME)?.value || null;
    const me = personId ? await getPerson(personId) : null;
    return NextResponse.json({
      people,
      personId: me ? me.id : null,
      isAdmin: !!me?.isAdmin,
    });
  } catch (e) {
    return NextResponse.json({ error: e.message, people: [], personId: null, isAdmin: false }, { status: 200 });
  }
}
