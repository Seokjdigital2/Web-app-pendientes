import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getPerson, setPersonAdmin } from '@/lib/store';
import { PROFILE_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Solo un perfil admin puede dar/quitar admin a otros — se checa contra el
// perfil activo en la cookie, no hay nada más detrás del login único.
async function requireAdmin() {
  const personId = cookies().get(PROFILE_COOKIE_NAME)?.value;
  if (!personId) return null;
  const person = await getPerson(personId);
  return person && person.isAdmin ? person : null;
}

export async function PATCH(req, { params }) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: 'Solo un perfil admin puede hacer esto' }, { status: 403 });
    const { isAdmin } = await req.json();
    const person = await setPersonAdmin(params.id, isAdmin);
    if (!person) return NextResponse.json({ error: 'Persona no encontrada' }, { status: 404 });
    return NextResponse.json({ person });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
