import { Link, useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { NAV_ITEMS, ROLE_LABELS } from '../components/layout/navigation';
import { Button, Card } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export function MenuPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const items = NAV_ITEMS.filter((item) => (user ? item.roles.includes(user.role) : false));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Menu</h1>
        <p className="text-sm text-foreground-muted">
          {user?.name} &middot; {user ? ROLE_LABELS[user.role] : ''}
        </p>
      </div>

      <Card className="divide-y divide-outline p-0 overflow-hidden">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-[48px] items-center gap-3 px-4 py-3 text-sm font-medium text-foreground hover:bg-surface-variant"
            >
              <Icon className="h-5 w-5 text-foreground-muted" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <Link
          to="/profil"
          className="flex min-h-[48px] items-center gap-3 px-4 py-3 text-sm font-medium text-foreground hover:bg-surface-variant"
        >
          <User className="h-5 w-5 text-foreground-muted" aria-hidden="true" />
          <span>Profil Saya</span>
        </Link>
      </Card>

      <Button
        variant="danger"
        className="w-full"
        leftIcon={<LogOut className="h-4 w-4" />}
        onClick={handleLogout}
      >
        Keluar
      </Button>
    </div>
  );
}
