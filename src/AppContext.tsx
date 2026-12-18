import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, setDoc, collection, query, orderBy } from 'firebase/firestore';
import { OperationType, UserSettings, Category } from './types';
import { handleFirestoreError, cn, sanitizeForFirestore } from './lib/utils';
import i18n from './lib/i18n';
import { syncTracker } from './lib/syncTracker';
import { FOLIO_THEMES } from './components/inventory/analytics/folio/folioThemes';
import { setGlobalFolioTheme } from './components/folio/FolioPageChrome';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextType {
  user: User | null;
  loading: boolean;
  isOffline: boolean;
  isDataLoaded: boolean;
  setIsDataLoaded: (val: boolean) => void;
  settings: UserSettings;
  updateSettings: (newSettings: Partial<UserSettings>) => Promise<void>;
  toggleDarkMode: () => void;
  setLanguage: (lang: 'ar' | 'en') => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  categories: Category[];
  activeSupplier: { id: string; name: string; sessionTotal?: number; visitDays?: number[]; withInvoice?: boolean } | null;
  setActiveSupplier: React.Dispatch<React.SetStateAction<{ id: string; name: string; sessionTotal?: number; visitDays?: number[]; withInvoice?: boolean } | null>>;
  isSessionSummaryOpen: boolean;
  setIsSessionSummaryOpen: (val: boolean) => void;
  isCatalogMode: boolean;
  setIsCatalogMode: (val: boolean) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isAppLocked: boolean;
  lockApp: () => void;
  unlockApp: (pin: string) => boolean;
}

const defaultSettings: UserSettings = {
  currency: 'د.ت',
  language: 'ar',
  darkMode: false,
  colorTheme: 'navy',
  folioThemeId: 'folio-editorial',
  storeName: 'مخزوني',
  showFinancials: true,
};

const normalizeTheme = (theme?: string): 'navy' | 'harbor' | 'sage' | 'charcoal' | 'amethyst' => {
  if (!theme) return 'navy';
  if (['slate', 'copper', 'amber'].includes(theme)) return 'navy';
  if (['navy', 'harbor', 'sage', 'charcoal', 'amethyst'].includes(theme)) {
    return theme as 'navy' | 'harbor' | 'sage' | 'charcoal' | 'amethyst';
  }
  return 'navy';
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any>(() => {
    const saved = localStorage.getItem('user_session');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(() => !localStorage.getItem('has_session'));
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [settings, setSettings] = useState<UserSettings>(() => {
    const saved = localStorage.getItem('user_settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Ensure light mode is always active
      document.documentElement.classList.remove('dark');
      parsed.darkMode = false;
      if (parsed.language) i18n.changeLanguage(parsed.language);
      const normalizedTheme = normalizeTheme(parsed.colorTheme);
      parsed.colorTheme = normalizedTheme;
      document.documentElement.setAttribute('data-theme', normalizedTheme);
      const validFolioId = FOLIO_THEMES.some((t) => t.id === parsed.folioThemeId)
        ? parsed.folioThemeId
        : 'folio-editorial';
      parsed.folioThemeId = validFolioId;
      try { localStorage.setItem('folio_theme_id', validFolioId); } catch {}
      return parsed;
    }
    document.documentElement.setAttribute('data-theme', 'navy');
    return defaultSettings;
  });

  // Keep theme attribute in sync
  useEffect(() => {
    const normalizedTheme = normalizeTheme(settings.colorTheme);
    document.documentElement.setAttribute('data-theme', normalizedTheme);
  }, [settings.colorTheme]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeSupplier, setActiveSupplier] = useState<{ id: string; name: string; sessionTotal?: number; visitDays?: number[]; withInvoice?: boolean } | null>(() => {
    const saved = localStorage.getItem('active_supplier_session');
    return saved ? JSON.parse(saved) : null;
  });
  const [isSessionSummaryOpen, setIsSessionSummaryOpen] = useState(false);
  const [isCatalogMode, setIsCatalogModeState] = useState(() => {
    return localStorage.getItem('isCatalogMode') === 'true';
  });
  const [activeTab, setActiveTab] = useState('products');
  const hasUnlockedInSessionRef = useRef(false);
  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => {
    const saved = localStorage.getItem('user_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.appPinEnabled && parsed.appPin && parsed.appPin.length === 4) {
          return true;
        }
      } catch (_) {}
    }
    return false;
  });

  const unlockApp = (enteredPin: string): boolean => {
    if (settings.appPin && enteredPin === settings.appPin) {
      hasUnlockedInSessionRef.current = true;
      setIsAppLocked(false);
      return true;
    }
    return false;
  };

  const lockApp = () => {
    if (settings.appPinEnabled && settings.appPin) {
      hasUnlockedInSessionRef.current = false;
      setIsAppLocked(true);
    }
  };

  // Auto-lock on inactivity
  useEffect(() => {
    if (!settings.appPinEnabled || !settings.appPin || isAppLocked) return;
    const timeoutMin = settings.autoLockTimeout ?? 0;
    if (timeoutMin <= 0) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        hasUnlockedInSessionRef.current = false;
        setIsAppLocked(true);
      }, timeoutMin * 60 * 1000);
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach(event => window.addEventListener(event, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [settings.appPinEnabled, settings.appPin, settings.autoLockTimeout, isAppLocked]);

  const setIsCatalogMode = (val: boolean) => {
    setIsCatalogModeState(val);
    localStorage.setItem('isCatalogMode', String(val));
  };

  useEffect(() => {
    if (activeSupplier) {
      localStorage.setItem('active_supplier_session', JSON.stringify(activeSupplier));
    } else {
      localStorage.removeItem('active_supplier_session');
    }
  }, [activeSupplier]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      // When coming back online, Firebase will auto-sync. 
      // The pending promises from before the reload are gone, so we reset the tracker after a short delay
      setTimeout(() => syncTracker.resetCount(), 2000);
    };
    const handleOffline = () => setIsOffline(true);

    // Initial check on load
    if (navigator.onLine) {
      handleOnline();
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u) {
        const userData = { uid: u.uid, email: u.email, displayName: u.displayName };
        setUser(userData);
        localStorage.setItem('has_session', 'true');
        localStorage.setItem('user_session', JSON.stringify(userData));
        setLoading(false); // Make sure we set loading false here too
      } else {
        setUser(null);
        localStorage.removeItem('has_session');
        localStorage.removeItem('user_session');
        localStorage.removeItem('user_settings');
        // If we are not logged in, we are definitely done loading the auth state
        setLoading(false);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    const settingsDoc = doc(db, `users/${user.uid}/settings`, 'config');
    const unsubscribe = onSnapshot(settingsDoc, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as UserSettings;
        if (data.colorTheme) {
          data.colorTheme = normalizeTheme(data.colorTheme);
          document.documentElement.setAttribute('data-theme', data.colorTheme);
        }
        const validFolioId =
          data.folioThemeId && FOLIO_THEMES.some((t) => t.id === data.folioThemeId)
            ? data.folioThemeId
            : 'folio-editorial';
        data.folioThemeId = validFolioId;
        data.darkMode = false;
        setGlobalFolioTheme(validFolioId);
        setSettings(data);
        localStorage.setItem('user_settings', JSON.stringify(data));
        i18n.changeLanguage(data.language);
        document.documentElement.classList.remove('dark');
        if (data.appPinEnabled && data.appPin && data.appPin.length === 4) {
          if (!hasUnlockedInSessionRef.current) {
            setIsAppLocked(true);
          }
        } else {
          setIsAppLocked(false);
        }
        setLoading(false);
      } else {
        // Initialize default settings - if offline, this will just be queued
        // but we should allow the app to load with defaults if it's the first time and offline
        setLoading(false); 
        
        setDoc(settingsDoc, {
          ...defaultSettings,
          email: user.email,
          displayName: user.displayName,
        }).catch(err => {
          // If offline, this error might be "client is offline" which we expect
          console.warn("Settings initialization pending (offline)");
        });
      }
    }, (error) => {
      // Don't treat offline as a fatal error for settings
      setLoading(false);
      if (!navigator.onLine) {
        return;
      } else {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}/settings/config`);
      }
    });

    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!user) {
      setCategories([]);
      return;
    }

    const q = query(collection(db, `users/${user.uid}/categories`), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const cats = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      setCategories(cats);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}/categories`);
    });

    return unsubscribe;
  }, [user]);

  const updateSettings = async (newSettings: Partial<UserSettings>) => {
    if (!user) return;
    const path = `users/${user.uid}/settings/config`;
    const settingsDoc = doc(db, path);
    const sanitizedPatch = sanitizeForFirestore(newSettings);
    // Optimistic local & localStorage update
    setSettings((prev) => {
      const merged = { ...prev, ...sanitizedPatch };
      try {
        localStorage.setItem('user_settings', JSON.stringify(merged));
      } catch {}
      return merged;
    });
    try {
      await setDoc(settingsDoc, sanitizedPatch, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const toggleDarkMode = () => {
    const currentFolio = FOLIO_THEMES.find(
      (t) => t.id === (settings.folioThemeId || localStorage.getItem('folio_theme_id')),
    );
    const nextFolioId = currentFolio ? currentFolio.id : 'folio-editorial';
    setGlobalFolioTheme(nextFolioId);
    updateSettings({ darkMode: false, folioThemeId: nextFolioId });
  };

  const setLanguage = (lang: 'ar' | 'en') => {
    updateSettings({ language: lang });
  };

  return (
    <AppContext.Provider value={{ 
      user, 
      loading, 
      isOffline, 
      isDataLoaded, 
      setIsDataLoaded, 
      settings, 
      updateSettings, 
      toggleDarkMode, 
      setLanguage, 
      showToast, 
      categories,
      activeSupplier,
      setActiveSupplier,
      isSessionSummaryOpen,
      setIsSessionSummaryOpen,
      isCatalogMode,
      setIsCatalogMode,
      activeTab,
      setActiveTab,
      isAppLocked,
      lockApp,
      unlockApp
    }}>
      <div className={settings.language === 'ar' ? 'rtl' : 'ltr'} dir={settings.language === 'ar' ? 'rtl' : 'ltr'}>
        {children}
        
        {/* Simple Toast Overlay */}
        <div className="fixed top-32 left-1/2 -translate-x-1/2 z-[100] space-y-2 w-full max-w-xs px-4 pointer-events-none">
          {toasts.map(toast => (
            <div 
              key={toast.id}
              className={cn(
                "p-4 rounded-none shadow-xl border text-sm font-bold text-center animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto",
                toast.type === 'success' ? "bg-emerald-700 text-white border-emerald-800" : 
                toast.type === 'error' ? "bg-[#B34C36] text-white border-[#9B3F2B]" :
                "bg-brand-600 text-white border-brand-700"
              )}
            >
              {toast.message}
            </div>
          ))}
        </div>
      </div>
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
