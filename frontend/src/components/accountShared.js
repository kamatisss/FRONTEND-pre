// Shared by User accounts (ManageUsers.jsx) and its side panel (AccountPanel.jsx)

// The account's role, whichever way the server spells it
export const roleOf = (u) => {
    const raw = u.role || (u.is_superuser ? 'SUPER_ADMIN' : u.is_staff ? 'OFFICE_ADMIN' : 'CUSTOMER');
    return { Admin: 'SUPER_ADMIN', Staff: 'OFFICE_ADMIN', Customer: 'CUSTOMER' }[raw] || raw;
};

export const ROLE_STYLE = {
    SUPER_ADMIN:  { bg: '#E2EBF0', color: '#1F3F55' },
    OFFICE_ADMIN: { bg: '#E2EBF0', color: '#1F3F55' },
    FIELD_CREW:   { bg: '#F7ECD2', color: '#5E3C00' },
    CUSTOMER:     { bg: '#F7ECD2', color: '#5E3C00' },
};

// What each role can do, said plainly (the server enforces it: UserViewSet is owner-only)
export const ROLE_INFO = {
    SUPER_ADMIN:  { name: 'System Administrator', can: 'Everything the office can do, plus user accounts, roles and the activity log.' },
    OFFICE_ADMIN: { name: 'Office Staff', can: 'Day-to-day office work: bookings, orders, inventory, cash and crew dispatch. Cannot manage user accounts.' },
    FIELD_CREW:   { name: 'Field Crew', can: 'The crew app only: their assigned jobs, deliveries and clock-in.' },
    CUSTOMER:     { name: 'Customer', can: 'Their own orders, bookings and garden designs. No staff tools.' },
};
export const ROLE_ORDER = ['SUPER_ADMIN', 'OFFICE_ADMIN', 'FIELD_CREW', 'CUSTOMER'];

export const nameOf = (u) => (u.first_name || u.last_name ? `${u.first_name || ''} ${u.last_name || ''}`.trim() : u.username);
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
export const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
export const pesoAmount = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
