import { Outlet } from 'react-router-dom';

import { TopMenu } from './TopMenu';

export function AppLayout() {
  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <TopMenu />
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
