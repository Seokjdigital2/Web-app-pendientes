'use client';

export default function ProfilePicker({ people, onSelect }) {
  return (
    <div className="login-screen">
      <div className="login-card" style={{ maxWidth: 440 }}>
        <div className="eyebrow" style={{ color: 'var(--amber-dark)' }}>KJ Publicidad · Operación</div>
        <h1>¿Quién eres?</h1>
        <p style={{ margin: '-6px 0 4px', color: 'var(--grey-text)', fontSize: 13 }}>
          Elige tu perfil para ver primero tus propios pendientes. Puedes cambiarlo cuando quieras desde el encabezado.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {people.map((p) => (
            <button key={p.id} type="button" className="profile-pick" onClick={() => onSelect(p.id)}>
              {p.label}
              {p.isAdmin && <span className="profile-admin-badge">admin</span>}
            </button>
          ))}
          {!people.length && (
            <p style={{ gridColumn: '1 / -1', color: 'var(--grey-text)', fontSize: 13 }}>
              Todavía no hay perfiles — conecta la base de datos (Neon) para que aparezca el equipo.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
