import { ROLE_STYLE } from './accountShared';

export default function RoleBadge({ role }) {
    const st = ROLE_STYLE[role] || { bg: '#F3F4F6', color: '#374151' };
    return (
        <span style={{ display: 'inline-block', padding: '4px 12px', borderRadius: 999, background: st.bg, color: st.color,
            fontSize: '12px', fontWeight: 700, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>{role.replace('_', ' ')}</span>
    );
}
