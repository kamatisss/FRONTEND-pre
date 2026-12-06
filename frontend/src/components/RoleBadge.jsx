import { ROLE_STYLE } from './accountShared';

// FIELD_CREW -> "Field crew"
const label = (role) => { const t = String(role).replace(/_/g, ' ').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };

export default function RoleBadge({ role }) {
    const st = ROLE_STYLE[role] || { bg: '#EFE8DA', color: '#3A332C' };
    return (
        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 4, background: st.bg, color: st.color,
            fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap' }}>{label(role)}</span>
    );
}
