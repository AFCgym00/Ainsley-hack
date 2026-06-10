import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useOffline } from '../contexts/OfflineContext';
import { Button } from './ui/button';
import { Home, FileText, DollarSign, LogOut, Moon, Sun, Wifi, WifiOff, RefreshCw } from 'lucide-react';

const Layout = ({ children }) => {
  const { user, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const { isOnline, syncPending } = useOffline();
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: Home },
    { path: '/transactions', label: 'Transactions', icon: DollarSign },
    { path: '/reports', label: 'Reports', icon: FileText },
  ];

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--background)' }}>
      <header 
        className="border-b z-50 sticky top-0"
        style={{ 
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)'
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-8">
              <h1 
                className="text-xl font-medium tracking-tight cursor-pointer" 
                style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}
                onClick={() => navigate('/dashboard')}
                data-testid="app-title"
              >
                Home Tracker
              </h1>
              
              <nav className="hidden md:flex gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path;
                  return (
                    <button
                      key={item.path}
                      data-testid={`nav-${item.path.slice(1)}`}
                      onClick={() => navigate(item.path)}
                      className="flex items-center gap-2 px-4 py-2 rounded-md transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--surface-muted)' : 'transparent',
                        color: isActive ? '#B75D46' : 'var(--text-secondary)',
                        fontFamily: 'IBM Plex Sans, sans-serif'
                      }}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <div 
                className="flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium"
                style={{
                  backgroundColor: isOnline ? '#5A826520' : '#D1605320',
                  color: isOnline ? '#5A8265' : '#D16053'
                }}
                data-testid="online-status"
              >
                {syncPending ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Syncing
                  </>
                ) : isOnline ? (
                  <>
                    <Wifi className="w-3 h-3" />
                    Online
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3" />
                    Offline
                  </>
                )}
              </div>

              <Button
                data-testid="theme-toggle-button"
                variant="ghost"
                size="sm"
                onClick={toggleDarkMode}
                style={{ color: 'var(--text-secondary)' }}
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </Button>

              <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    {user?.name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {user?.role}
                  </p>
                </div>
                <Button
                  data-testid="logout-button"
                  variant="ghost"
                  size="sm"
                  onClick={logout}
                  style={{ color: '#D16053' }}
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
};

export default Layout;