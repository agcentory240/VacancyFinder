import { Briefcase, History, LayoutDashboard, List, ListChecks, Moon, Plus, Search, Send, Star, Sun, Trash2, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { useTheme } from '@/shared/hooks/use-theme';
import { Button } from '@/shared/ui/button';
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from '@/shared/ui/menubar';

export function TopMenu() {
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const isDashboardActive = pathname.startsWith('/dashboard');
  const isResumesActive = pathname.startsWith('/resume');
  const isVacanciesActive = pathname.startsWith('/vacancies');

  return (
    <header className="border-b bg-card">
      <div className="flex h-14 items-center gap-6 px-4">
        <span className="text-sm font-semibold tracking-tight">VacancyFinder</span>

        <Menubar className="h-auto gap-0 border-0 bg-transparent p-0 shadow-none">
          <MenubarMenu>
            <MenubarTrigger
              asChild
              className={cn(
                'gap-2 px-3 py-1.5',
                isDashboardActive && 'bg-accent text-accent-foreground',
              )}
            >
              <Link to="/dashboard">
                <LayoutDashboard className="size-4" />
                Главная
              </Link>
            </MenubarTrigger>
          </MenubarMenu>

          <MenubarMenu>
            <MenubarTrigger
              className={cn(
                'gap-2 px-3 py-1.5',
                isResumesActive && 'bg-accent text-accent-foreground',
              )}
            >
              <Briefcase className="size-4" />
              Мои резюме
            </MenubarTrigger>
            <MenubarContent>
              <MenubarItem asChild>
                <Link to="/resume/list">
                  <List />
                  Список резюме
                </Link>
              </MenubarItem>
              <MenubarItem asChild>
                <Link to="/resume/new">
                  <Plus />
                  Добавить новое резюме
                </Link>
              </MenubarItem>
            </MenubarContent>
          </MenubarMenu>

          <MenubarMenu>
            <MenubarTrigger
              className={cn(
                'gap-2 px-3 py-1.5',
                isVacanciesActive && 'bg-accent text-accent-foreground',
              )}
            >
              <Users className="size-4" />
              Вакансии
            </MenubarTrigger>
            <MenubarContent>
              <MenubarItem asChild>
                <Link to="/vacancies/find">
                  <Search />
                  Искать вакансии
                </Link>
              </MenubarItem>
              <MenubarItem asChild>
                <Link to="/vacancies/list">
                  <ListChecks />
                  Все найденные вакансии
                </Link>
              </MenubarItem>
              <MenubarItem asChild>
                <Link to="/vacancies/suitable">
                  <Star />
                  Подходящие найденные вакансии
                </Link>
              </MenubarItem>
              <MenubarItem asChild>
                <Link to="/vacancies/applied">
                  <Send />
                  Я откликнулся на эти вакансии
                </Link>
              </MenubarItem>
              <MenubarItem asChild>
                <Link to="/vacancies/jobs">
                  <History />
                  Задачи
                </Link>
              </MenubarItem>
              <MenubarItem asChild>
                <Link to="/vacancies/cleanup">
                  <Trash2 />
                  Очистка вакансий
                </Link>
              </MenubarItem>
            </MenubarContent>
          </MenubarMenu>
        </Menubar>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto"
          onClick={toggleTheme}
          aria-label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
          title={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
        >
          {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
      </div>
    </header>
  );
}
