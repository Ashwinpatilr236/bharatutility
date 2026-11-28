import React, { createContext, useContext, useState, useEffect } from 'react';
import { AccentColor, CalculationHistoryItem, SavedVaultItem, CategoryId, ThemeMode, ViewMode } from '../types';
import { AdminSection } from '../types/admin';
import { getToolBySlug } from '../data/toolsRegistry';
import { updateSeoMetadata, getPathForView } from '../utils/seo';
import { analyticsService } from '../services/analyticsService';

interface ToastState {
  id: string;
  message: string;
  type?: 'success' | 'info' | 'error';
}

interface AppContextType {
  view: ViewMode;
  setView: (view: ViewMode) => void;
  navigateToTool: (slug: string, params?: Record<string, any>) => void;
  navigateToCategory: (categoryId: CategoryId) => void;
  navigateToHome: () => void;
  navigateToAllTools: () => void;
  navigateToFavorites: () => void;
  navigateToLegal: (page: 'privacy' | 'terms' | 'disclaimer' | 'about' | 'contact') => void;
  navigateToContact: () => void;
  navigateToRequestTool: () => void;
  navigateToSanatanNext: () => void;
  navigateToBharatTracker: () => void;
  navigateToAdmin: (section?: AdminSection, subParam?: string) => void;
  navigateToBlog: () => void;
  navigateToGuides: (category?: string) => void;
  navigateToArticle: (slug: string) => void;
  navigateToParkSignal: (subView?: 'landing' | 'register' | 'login' | 'dashboard' | 'vehicles' | 'alert' | 'privacy' | 'help', token?: string) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  accent: AccentColor;
  setAccent: (accent: AccentColor) => void;
  favorites: string[];
  toggleFavorite: (toolSlug: string) => void;
  isFavorite: (toolSlug: string) => boolean;
  clearFavorites: () => void;
  reorderFavorites: (newOrder: string[]) => void;
  recentTools: string[];
  addRecentTool: (toolSlug: string) => void;
  removeRecentTool: (toolSlug: string) => void;
  clearRecentTools: () => void;
  clearAllPreferences: () => void;
  calculationHistory: CalculationHistoryItem[];
  addCalculationHistory: (item: Omit<CalculationHistoryItem, 'id' | 'timestamp'>) => void;
  clearHistory: () => void;
  savedVaultItems: SavedVaultItem[];
  saveToVault: (item: Omit<SavedVaultItem, 'id' | 'timestamp'>) => void;
  deleteFromVault: (id: string) => void;
  exportVaultToCsv: () => void;
  isCommandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toast: ToastState | null;
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
  currentToolParams: Record<string, any>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/**
 * Parses window.location to determine active ViewMode and handles old hash URL conversion
 */
function parseCurrentLocation(): { view: ViewMode; redirectPath?: string } {
  const path = window.location.pathname;
  const hash = window.location.hash;
  const search = window.location.search;

  // 1. Check for old hash navigation for backward compatibility
  if (hash.startsWith('#/tools/')) {
    const slug = hash.replace('#/tools/', '').split('?')[0];
    return { view: { type: 'tool', slug }, redirectPath: `/tools/${slug}${search}` };
  }
  if (hash.startsWith('#/tool/')) {
    const slug = hash.replace('#/tool/', '').split('?')[0];
    return { view: { type: 'tool', slug }, redirectPath: `/tools/${slug}${search}` };
  }
  if (hash.startsWith('#/category/')) {
    const categoryId = hash.replace('#/category/', '') as CategoryId;
    return { view: { type: 'category', categoryId }, redirectPath: `/category/${categoryId}${search}` };
  }
  if (hash === '#/all-tools' || hash === '#all-tools' || hash === '#/tools' || hash === '#tools') {
    return { view: { type: 'all-tools' }, redirectPath: `/tools${search}` };
  }
  if (hash === '#/categories' || hash === '#categories') {
    return { view: { type: 'all-tools' }, redirectPath: `/tools${search}` };
  }
  if (hash === '#/favorites' || hash === '#favorites' || hash === '#/saved' || hash === '#saved') {
    return { view: { type: 'favorites' }, redirectPath: `/favorites${search}` };
  }
  if (hash === '#/contact' || hash === '#contact') {
    return { view: { type: 'contact' }, redirectPath: `/contact${search}` };
  }
  if (hash === '#/request-tool' || hash === '#request-tool') {
    return { view: { type: 'request-tool' }, redirectPath: `/request-tool${search}` };
  }
  if (hash === '#/sanatan-next' || hash === '#sanatan-next') {
    return { view: { type: 'sanatan-next' }, redirectPath: `/sanatan-next${search}` };
  }
  if (hash === '#/about' || hash === '#about') {
    return { view: { type: 'legal', page: 'about' }, redirectPath: `/about${search}` };
  }
  if (hash === '#/privacy' || hash === '#privacy') {
    return { view: { type: 'legal', page: 'privacy' }, redirectPath: `/legal/privacy${search}` };
  }
  if (hash === '#/terms' || hash === '#terms') {
    return { view: { type: 'legal', page: 'terms' }, redirectPath: `/legal/terms${search}` };
  }
  if (hash === '#/disclaimer' || hash === '#disclaimer') {
    return { view: { type: 'legal', page: 'disclaimer' }, redirectPath: `/legal/disclaimer${search}` };
  }
  if (hash.startsWith('#/legal/')) {
    const page = hash.replace('#/legal/', '') as any;
    if (page === 'contact') {
      return { view: { type: 'contact' }, redirectPath: `/contact${search}` };
    }
    const targetPath = page === 'about' ? '/about' : `/legal/${page}`;
    return { view: { type: 'legal', page }, redirectPath: `${targetPath}${search}` };
  }
  if (hash.startsWith('#/admin') || hash.startsWith('#admin')) {
    return { view: { type: 'home' }, redirectPath: '/' };
  }

  // 2. Parse Clean Pathname (normalized without trailing slash)
  const cleanPath = (path.length > 1 && path.endsWith('/')) ? path.slice(0, -1) : path;

  if (cleanPath.startsWith('/tools/')) {
    const slug = cleanPath.replace('/tools/', '').split('?')[0];
    if (slug === 'parksignal') {
      return { view: { type: 'parksignal', subView: 'landing' }, redirectPath: `/parksignal${search}` };
    }
    return { view: { type: 'tool', slug } };
  }
  if (cleanPath.startsWith('/tool/')) {
    const slug = cleanPath.replace('/tool/', '').split('?')[0];
    return { view: { type: 'tool', slug }, redirectPath: `/tools/${slug}${search}` };
  }
  if (cleanPath.startsWith('/category/')) {
    const categoryId = cleanPath.replace('/category/', '').split('?')[0] as CategoryId;
    return { view: { type: 'category', categoryId } };
  }
  if (cleanPath === '/india-services') {
    return { view: { type: 'category', categoryId: 'india-services' }, redirectPath: `/category/india-services${search}` };
  }
  if (cleanPath === '/document-tools') {
    return { view: { type: 'category', categoryId: 'document-tools' }, redirectPath: `/category/document-tools${search}` };
  }
  if (cleanPath === '/vehicle-utility') {
    return { view: { type: 'category', categoryId: 'vehicle-utility' }, redirectPath: `/category/vehicle-utility${search}` };
  }
  if (cleanPath === '/travel-utility') {
    return { view: { type: 'category', categoryId: 'travel-utility' }, redirectPath: `/category/travel-utility${search}` };
  }
  if (cleanPath === '/tools' || cleanPath === '/all-tools' || cleanPath === '/categories') {
    return { view: { type: 'all-tools' } };
  }
  if (cleanPath === '/favorites' || cleanPath === '/saved') {
    return { view: { type: 'favorites' } };
  }
  if (cleanPath === '/contact') {
    return { view: { type: 'contact' } };
  }
  if (cleanPath === '/request-tool') {
    return { view: { type: 'request-tool' } };
  }
  if (cleanPath === '/sanatan-next') {
    return { view: { type: 'sanatan-next' } };
  }
  if (cleanPath === '/about' || cleanPath === '/about-us' || cleanPath === '/info') {
    return { view: { type: 'legal', page: 'about' } };
  }
  if (cleanPath === '/privacy' || cleanPath === '/legal/privacy') {
    return { view: { type: 'legal', page: 'privacy' } };
  }
  if (cleanPath === '/terms' || cleanPath === '/legal/terms') {
    return { view: { type: 'legal', page: 'terms' } };
  }
  if (cleanPath === '/disclaimer' || cleanPath === '/legal/disclaimer') {
    return { view: { type: 'legal', page: 'disclaimer' } };
  }
  if (cleanPath.startsWith('/legal/')) {
    const page = cleanPath.replace('/legal/', '').split('?')[0] as any;
    if (page === 'contact') {
      return { view: { type: 'contact' } };
    }
    return { view: { type: 'legal', page } };
  }
  if (cleanPath.startsWith('/admin')) {
    return { view: { type: 'home' }, redirectPath: '/' };
  }
  if (cleanPath === '/blog') {
    return { view: { type: 'blog' } };
  }
  if (cleanPath === '/guides') {
    return { view: { type: 'guides' } };
  }
  if (cleanPath.startsWith('/guides/')) {
    const parts = cleanPath.split('/');
    if (parts.length === 3) {
      return { view: { type: 'guides', category: parts[2] } };
    } else if (parts.length === 4) {
      return { view: { type: 'article', slug: parts[3] } };
    }
  }
  if (cleanPath.startsWith('/blog/')) {
    const slug = cleanPath.replace('/blog/', '').split('?')[0];
    return { view: { type: 'article', slug } };
  }
  if (cleanPath.startsWith('/article/')) {
    const slug = cleanPath.replace('/article/', '').split('?')[0];
    return { view: { type: 'article', slug } };
  }

  if (cleanPath === '/bharat-tracker' || cleanPath === '/bharat-tracker/') {
    return { view: { type: 'bharat-tracker' } };
  }

  // ── ParkSignal QR Parking Alert System Routes ──
  if (cleanPath === '/parksignal' || cleanPath === '/parksignal/') {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const scanToken = params.get('scan') || params.get('token') || params.get('alert');
        if (scanToken) {
          return { view: { type: 'parksignal', subView: 'alert', token: scanToken } };
        }
        // If owner is already logged in, route directly to Dashboard
        const token = localStorage.getItem('ps_auth_token');
        if (token) {
          return { view: { type: 'parksignal', subView: 'dashboard' }, redirectPath: `/parksignal/dashboard${search}` };
        }
      }
    } catch {}
    return { view: { type: 'parksignal', subView: 'landing' } };
  }
  if (cleanPath === '/parksignal/register') {
    return { view: { type: 'parksignal', subView: 'register' } };
  }
  if (cleanPath === '/parksignal/login') {
    return { view: { type: 'parksignal', subView: 'login' } };
  }
  if (cleanPath === '/parksignal/dashboard') {
    return { view: { type: 'parksignal', subView: 'dashboard' } };
  }
  if (cleanPath === '/parksignal/vehicles') {
    return { view: { type: 'parksignal', subView: 'vehicles' } };
  }
  if (cleanPath.startsWith('/parksignal/alert/')) {
    const token = cleanPath.replace('/parksignal/alert/', '').split('?')[0];
    return { view: { type: 'parksignal', subView: 'alert', token } };
  }
  if (cleanPath === '/parksignal/privacy') {
    return { view: { type: 'parksignal', subView: 'privacy' } };
  }
  if (cleanPath === '/parksignal/help') {
    return { view: { type: 'parksignal', subView: 'help' } };
  }

  // Root or unhandled paths -> home
  return { view: { type: 'home' } };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation View State
  const [view, setViewState] = useState<ViewMode>(() => {
    const { view: initialView, redirectPath } = parseCurrentLocation();
    if (redirectPath) {
      window.history.replaceState({}, '', redirectPath);
    }
    return initialView;
  });

  const [currentToolParams, setCurrentToolParams] = useState<Record<string, any>>({});

  // Theme & Accent State
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    return (localStorage.getItem('bu_theme') as ThemeMode) || 'light';
  });

  const [accent, setAccentState] = useState<AccentColor>(() => {
    return (localStorage.getItem('bu_accent') as AccentColor) || 'indigo';
  });

  // Favorites & Recents
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('bu_favorites');
      return saved ? JSON.parse(saved) : ['emi-calculator', 'gst-calculator', 'salary-calculator', 'sip-calculator'];
    } catch {
      return ['emi-calculator', 'gst-calculator', 'salary-calculator'];
    }
  });

  const [recentTools, setRecentTools] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('bu_recents');
      return saved ? JSON.parse(saved) : ['emi-calculator', 'age-calculator', 'gst-calculator'];
    } catch {
      return ['emi-calculator'];
    }
  });

  const [calculationHistory, setCalculationHistory] = useState<CalculationHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('bu_calc_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [savedVaultItems, setSavedVaultItems] = useState<SavedVaultItem[]>(() => {
    try {
      const saved = localStorage.getItem('bu_saved_vault');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Command palette & Toast
  const [isCommandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Apply Theme & Accent to document
  useEffect(() => {
    const root = document.documentElement;

    const applyTheme = () => {
      const isDark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme();
    root.setAttribute('data-accent', accent);
    localStorage.setItem('bu_theme', theme);
    localStorage.setItem('bu_accent', accent);

    if (theme === 'system' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyTheme();
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [theme, accent]);

  // Persist Favorites & Recents
  useEffect(() => {
    localStorage.setItem('bu_favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('bu_recents', JSON.stringify(recentTools));
  }, [recentTools]);

  useEffect(() => {
    localStorage.setItem('bu_calc_history', JSON.stringify(calculationHistory));
  }, [calculationHistory]);

  useEffect(() => {
    localStorage.setItem('bu_saved_vault', JSON.stringify(savedVaultItems));
  }, [savedVaultItems]);

  // Global Keyboard Shortcuts (Ctrl+K / Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(prev => !prev);
      }
      if (e.key === 'Escape' && isCommandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCommandPaletteOpen]);

  // Sync browser popstate and hashchange to View State
  useEffect(() => {
    const handlePopState = () => {
      const { view: parsedView, redirectPath } = parseCurrentLocation();
      if (redirectPath) {
        window.history.replaceState({}, '', redirectPath);
      }
      setViewState(parsedView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  // Synchronize SEO Title, Canonical URL, Open Graph & Schema.org JSON-LD & Track Real-time Telemetry
  useEffect(() => {
    updateSeoMetadata(view);

    // Track real-time telemetry
    try {
      if (view.type === 'tool') {
        const tool = getToolBySlug(view.slug);
        analyticsService.trackView(view.slug, tool?.name, tool?.category, 'tool_view');
      } else if (view.type === 'category') {
        analyticsService.trackView(`category-${view.categoryId}`, `${view.categoryId} Category`, view.categoryId, 'page_view');
      } else if (view.type === 'home') {
        analyticsService.trackView('home', 'BharatUtility Home', undefined, 'page_view');
      } else if (view.type === 'all-tools') {
        analyticsService.trackView('all-tools', 'All Tools Directory', undefined, 'page_view');
      } else if (view.type === 'favorites') {
        analyticsService.trackView('favorites', 'Favorites List', undefined, 'page_view');
      } else if (view.type === 'request-tool') {
        analyticsService.trackView('request-tool', 'Request a Tool', undefined, 'page_view');
      } else if (view.type === 'contact') {
        analyticsService.trackView('contact', 'Contact Support', undefined, 'page_view');
      } else if (view.type === 'legal') {
        analyticsService.trackView(`legal-${view.page}`, `Legal: ${view.page}`, undefined, 'page_view');
      } else if (view.type === 'admin') {
        analyticsService.trackView('admin', 'Admin Intelligence Portal', undefined, 'page_view');
      } else if (view.type === 'blog') {
        analyticsService.trackView('blog', 'Blog & Updates', undefined, 'page_view');
      } else if (view.type === 'guides') {
        analyticsService.trackView(`guides-${view.category || 'all'}`, 'Guides', view.category, 'page_view');
      } else if (view.type === 'article') {
        analyticsService.trackView(`article-${view.slug}`, `Article: ${view.slug}`, undefined, 'page_view');
      }
    } catch (e) {
      console.warn('Telemetry tracking warning:', e);
    }
  }, [view]);

  const setView = (newView: ViewMode) => {
    setViewState(newView);

    const targetPath = getPathForView(newView);
    const currentSearch = window.location.search || '';
    const newUrl = targetPath + (targetPath.includes('?') ? '' : currentSearch);

    if (window.location.pathname !== targetPath || window.location.hash) {
      window.history.pushState({}, '', newUrl);
    }

    if (newView.type === 'tool') {
      addRecentTool(newView.slug);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToAdmin = () => {
    setView({ type: 'home' });
  };

  const navigateToTool = (slug: string, params?: Record<string, any>) => {
    if (slug === 'parksignal') {
      setView({ type: 'parksignal', subView: 'landing' });
      return;
    }
    if (params) {
      setCurrentToolParams(params);
    } else {
      setCurrentToolParams({});
    }
    setView({ type: 'tool', slug });
  };

  const navigateToCategory = (categoryId: CategoryId) => {
    setView({ type: 'category', categoryId });
  };

  const navigateToHome = () => {
    setView({ type: 'home' });
  };

  const navigateToAllTools = () => {
    setView({ type: 'all-tools' });
  };

  const navigateToFavorites = () => {
    setView({ type: 'favorites' });
  };

  const navigateToLegal = (page: 'privacy' | 'terms' | 'disclaimer' | 'about' | 'contact') => {
    setView({ type: 'legal', page });
  };

  const navigateToContact = () => {
    setView({ type: 'contact' });
  };

  const navigateToRequestTool = () => {
    setView({ type: 'request-tool' });
  };

  const navigateToSanatanNext = () => {
    setView({ type: 'sanatan-next' });
  };

  const navigateToBharatTracker = () => {
    setView({ type: 'bharat-tracker' });
  };

  const navigateToBlog = () => setView({ type: 'blog' });
  const navigateToGuides = (category?: string) => setView({ type: 'guides', category });
  const navigateToArticle = (slug: string) => setView({ type: 'article', slug });
  const navigateToParkSignal = (subView: 'landing' | 'register' | 'login' | 'dashboard' | 'vehicles' | 'alert' | 'privacy' | 'help' = 'landing', token?: string) =>
    setView({ type: 'parksignal', subView, token });

  const toggleFavorite = (toolSlug: string) => {
    setFavorites(prev => {
      const exists = prev.includes(toolSlug);
      const updated = exists ? prev.filter(s => s !== toolSlug) : [...prev, toolSlug];
      showToast(exists ? 'Removed from favorites' : 'Saved to Favorites ⭐', exists ? 'info' : 'success');
      if (!exists) {
        analyticsService.trackAction('favorite', toolSlug);
      }
      return updated;
    });
  };

  const isFavorite = (toolSlug: string) => favorites.includes(toolSlug);

  const clearFavorites = () => {
    setFavorites([]);
    localStorage.removeItem('bu_favorites');
    showToast('All saved favorites cleared', 'info');
  };

  const reorderFavorites = (newOrder: string[]) => {
    setFavorites(newOrder);
  };

  const addRecentTool = (toolSlug: string) => {
    setRecentTools(prev => {
      const filtered = prev.filter(s => s !== toolSlug);
      return [toolSlug, ...filtered].slice(0, 12);
    });
  };

  const removeRecentTool = (toolSlug: string) => {
    setRecentTools(prev => prev.filter(s => s !== toolSlug));
    showToast('Removed from recently used', 'info');
  };

  const clearRecentTools = () => {
    setRecentTools([]);
    localStorage.removeItem('bu_recents');
    showToast('Recently used tools cleared', 'info');
  };

  const clearAllPreferences = () => {
    try {
      localStorage.removeItem('bu_favorites');
      localStorage.removeItem('bu_recents');
      localStorage.removeItem('bu_recent_searches');
      localStorage.removeItem('bu_calc_history');
      localStorage.removeItem('bu_pwa_dismissed');
      setFavorites([]);
      setRecentTools([]);
      setCalculationHistory([]);
      showToast('All local BharatUtility preferences cleared', 'info');
    } catch {}
  };

  const addCalculationHistory = (item: Omit<CalculationHistoryItem, 'id' | 'timestamp'>) => {
    const newItem: CalculationHistoryItem = {
      ...item,
      id: Math.random().toString(36).substring(2, 9),
      timestamp: Date.now()
    };
    setCalculationHistory(prev => [newItem, ...prev.filter(h => h.summary !== item.summary)].slice(0, 20));
    try {
      analyticsService.trackCalculation(item.toolSlug, item.toolName, undefined, `Computed result for ${item.toolName}`);
    } catch {}
  };

  const clearHistory = () => {
    setCalculationHistory([]);
    showToast('Calculation history cleared', 'info');
  };

  const saveToVault = (item: Omit<SavedVaultItem, 'id' | 'timestamp'>) => {
    const newItem: SavedVaultItem = {
      ...item,
      id: Math.random().toString(36).substring(2, 9),
      timestamp: Date.now()
    };
    setSavedVaultItems(prev => [newItem, ...prev]);
    showToast(`Saved "${item.customName}" to Personal Vault!`, 'success');
  };

  const deleteFromVault = (id: string) => {
    setSavedVaultItems(prev => prev.filter(v => v.id !== id));
    showToast('Item removed from Vault', 'info');
  };

  const exportVaultToCsv = () => {
    if (savedVaultItems.length === 0) {
      showToast('Vault is empty. Save calculations first!', 'info');
      return;
    }
    const headers = ['Custom Name', 'Tool Name', 'Date', 'Summary', 'Parameters'];
    const rows = savedVaultItems.map(item => [
      `"${(item.customName || '').replace(/"/g, '""')}"`,
      `"${(item.toolName || '').replace(/"/g, '""')}"`,
      `"${new Date(item.timestamp).toLocaleDateString('en-IN')}"`,
      `"${(item.summary || '').replace(/"/g, '""')}"`,
      `"${JSON.stringify(item.params || {}).replace(/"/g, '""')}"`
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BharatUtility_Vault_Export_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Personal Vault exported to CSV!', 'success');
  };

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToast({ id, message, type });
    setTimeout(() => {
      setToast(prev => (prev?.id === id ? null : prev));
    }, 3000);
  };

  const setTheme = (t: ThemeMode) => {
    setThemeState(t);
    showToast(`Switched to ${t} theme`, 'info');
  };

  const setAccent = (a: AccentColor) => {
    setAccentState(a);
    showToast(`Accent set to ${a.toUpperCase()}`, 'info');
  };

  return (
    <AppContext.Provider
      value={{
        view,
        setView,
        navigateToTool,
        navigateToCategory,
        navigateToHome,
        navigateToAllTools,
        navigateToFavorites,
        navigateToLegal,
        navigateToContact,
        navigateToRequestTool,
        navigateToSanatanNext,
        navigateToAdmin,
        navigateToBlog,
        navigateToGuides,
        navigateToArticle,
        navigateToParkSignal,
        navigateToBharatTracker,
        theme,
        setTheme,
        accent,
        setAccent,
        favorites,
        toggleFavorite,
        isFavorite,
        clearFavorites,
        reorderFavorites,
        recentTools,
        addRecentTool,
        removeRecentTool,
        clearRecentTools,
        clearAllPreferences,
        calculationHistory,
        addCalculationHistory,
        clearHistory,
        savedVaultItems,
        saveToVault,
        deleteFromVault,
        exportVaultToCsv,
        isCommandPaletteOpen,
        setCommandPaletteOpen,
        toast,
        showToast,
        currentToolParams
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
