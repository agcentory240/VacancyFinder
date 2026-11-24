import { Briefcase, LayoutDashboard } from 'lucide-react';
import { NavLink } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui/button';

const navItems = [
  { to: '/dashboard', label: 'Дашборд', icon: LayoutDashboard },
  { to: null, label: 'Резюме', icon: Briefcase },
] as const;

export function TopMenu() {
  return (
    <header className="border-b bg-card">
      <div className="flex h-14 items-center gap-6 px-4">
        <span className="text-sm font-semibold tracking-tight">VacancyFinder</span>

        <nav className="flex items-center gap-1">
          {navItems.map((item) =>
            item.to ? (
              <Button key={item.label} asChild variant="ghost" size="sm">
                <NavLink
                  to={item.to}
                  className={({ isActive }) => cn(isActive && 'bg-accent text-accent-foreground')}
                >
                  <item.icon />
                  {item.label}
                </NavLink>
              </Button>
            ) : (
              <Button key={item.label} variant="ghost" size="sm" disabled>
                <item.icon />
                {item.label}
              </Button>
            ),
          )}
        </nav>
      </div>
    </header>
  );
}
