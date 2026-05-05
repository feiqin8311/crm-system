import React, { useState, useCallback } from 'react';
import ReactDOM from 'react-dom/client';
import './globals.css';
import './styles.css';

import { ThemeProvider } from '@/components/theme-provider';
import { SidebarProvider } from '@/components/ui/sidebar';
import { DashboardSidebar } from '@/components/dashboard/sidebar';
import { DashboardHeader } from '@/components/dashboard/header';
import { LoginPage } from '@/components/login-page';

function Dashboard() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('crm-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleSidebarOpenChange = useCallback((open) => {
    const collapsed = !open;
    setSidebarCollapsed(collapsed);
    try {
      localStorage.setItem('crm-sidebar-collapsed', String(collapsed));
    } catch {
      // Local storage can be unavailable in private browsing.
    }
  }, []);

  React.useEffect(() => {
    import('./legacy-app.js');
  }, []);

  return (
    <SidebarProvider
      open={!sidebarCollapsed}
      onOpenChange={handleSidebarOpenChange}
      className={`minimal-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}
      style={{ "--sidebar-width": "210px", "--sidebar-width-icon": "68px" }}
    >
      <DashboardSidebar />
      <div className="minimal-workspace">
        <DashboardHeader />
        <main className="minimal-main main-content">
          <div id="kpi-grid" className="kpi-grid"></div>
          <section id="module-content"></section>
        </main>
      </div>
    </SidebarProvider>
  );
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    try {
      const auth = JSON.parse(localStorage.getItem('crm-auth') || '{}');
      return !!auth.loggedIn;
    } catch {
      return false;
    }
  });

  const handleLoginSuccess = useCallback(() => {
    setIsAuthenticated(true);
  }, []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      {isAuthenticated ? <Dashboard /> : <LoginPage onLoginSuccess={handleLoginSuccess} />}
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
