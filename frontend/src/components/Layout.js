import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Button } from './ui/button';
import { Home, FileText, LogOut, Heart, Moon, Sun, Sparkles, Calculator, Users, FileSpreadsheet } from 'lucide-react';

const Layout = ({ children }) => {
  const { user, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className={`min-h-screen ${darkMode ? 'dark bg-gray-900' : 'bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50'}`}>
      <header className="bg-white dark:bg-gray-800 shadow-md sticky top-0 z-50 border-b-4 border-purple-300 dark:border-purple-700">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Heart className="w-8 h-8 text-purple-600" />
              <div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                  Shaikh Family Portal
                </h1>
                <p className="text-xs text-gray-600 dark:text-gray-400">Tracking with love ❤️</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden sm:flex gap-2">
                <Button
                  data-testid="nav-dashboard"
                  variant={location.pathname === '/dashboard' ? 'default' : 'ghost'}
                  onClick={() => navigate('/dashboard')}
                  className="flex items-center gap-2"
                >
                  <Home className="w-4 h-4" />
                  Home
                </Button>
                <Button
                  data-testid="nav-ai-guardian"
                  variant={location.pathname === '/ai-guardian' ? 'default' : 'ghost'}
                  onClick={() => navigate('/ai-guardian')}
                  className="flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  AI Guardian
                </Button>
                <Button
                  data-testid="nav-spreadsheet"
                  variant={location.pathname === '/spreadsheet' ? 'default' : 'ghost'}
                  onClick={() => navigate('/spreadsheet')}
                  className="flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Ledger
                </Button>
                {user?.role === 'admin' && (
                  <>
                    <Button
                      data-testid="nav-settlements"
                      variant={location.pathname === '/settlements' ? 'default' : 'ghost'}
                      onClick={() => navigate('/settlements')}
                      className="flex items-center gap-2"
                    >
                      <Calculator className="w-4 h-4" />
                      Settlements
                    </Button>
                    <Button
                      data-testid="nav-members"
                      variant={location.pathname === '/members' ? 'default' : 'ghost'}
                      onClick={() => navigate('/members')}
                      className="flex items-center gap-2"
                    >
                      <Users className="w-4 h-4" />
                      Members
                    </Button>
                  </>
                )}
                <Button
                  data-testid="nav-reports"
                  variant={location.pathname === '/reports' ? 'default' : 'ghost'}
                  onClick={() => navigate('/reports')}
                  className="flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" />
                  Reports
                </Button>
              </div>

              <Button
                data-testid="dark-mode-toggle"
                variant="ghost"
                onClick={toggleDarkMode}
                className="flex items-center gap-2"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </Button>

              <div className="flex items-center gap-3 pl-4 border-l dark:border-gray-700">
                <div className="text-right hidden sm:block">
                  <p className="font-medium text-sm dark:text-white">{user?.name}</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">{user?.role}</p>
                </div>
                <Button
                  data-testid="logout-button"
                  variant="ghost"
                  onClick={logout}
                  className="text-red-600"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {children}
      </main>

      <footer className="text-center py-6 text-gray-600 dark:text-gray-400 text-sm">
        Made with ❤️ for the Shaikh Family | {new Date().getFullYear()}
      </footer>
    </div>
  );
};

export default Layout;
