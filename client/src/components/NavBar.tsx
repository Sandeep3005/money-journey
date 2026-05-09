import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const NAV_LINKS = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Income', path: '/income' },
  { label: 'Liabilities', path: '/liabilities' },
  { label: 'Wishes', path: '/wishes' },
  { label: 'Investments', path: '/investments' },
  { label: 'Plan', path: '/plan' },
];

export default function NavBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-50 bg-[#002444] shadow-[0_4px_12px_rgba(27,58,92,0.12)]">
      <div className="flex justify-between items-center w-full px-8 py-5 max-w-[1200px] mx-auto">

        {/* Logo */}
        <div
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          className="text-xl font-bold text-white"
        >
          Money Journey v2
        </div>

        {/* Nav links */}
        <nav className="hidden md:flex gap-6 items-center">
          {NAV_LINKS.map((link) => {
            const active = location.pathname === link.path;
            return (
              <button
                key={link.path}
                onClick={() => navigate(link.path)}
                style={{ fontFamily: "'Inter', sans-serif" }}
                className={[
                  'text-sm pb-1 border-b-2 transition-colors duration-200',
                  active
                    ? 'text-white border-white font-bold'
                    : 'text-white/70 border-transparent hover:text-white',
                ].join(' ')}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* User + logout */}
        <div className="flex items-center gap-3">
          {user && (
            <span
              style={{ fontFamily: "'Inter', sans-serif" }}
              className="hidden sm:inline text-white/70 text-sm"
            >
              {user.name}
            </span>
          )}
          <button
            onClick={handleLogout}
            aria-label="Logout"
            className="text-white/70 hover:text-white transition-colors rounded-full p-1"
          >
            <span className="material-symbols-outlined text-xl">logout</span>
          </button>
        </div>

      </div>
    </header>
  );
}
