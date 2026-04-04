// src/components/detail-pages/useDetailPageTabs.ts
import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

interface UseDetailPageTabsOptions {
  validTabs: string[];
  defaultTab?: string; // defaults to 'info'
}

interface UseDetailPageTabsReturn {
  activeTab: string;
  changeTab: (tab: string) => void;
}

export function useDetailPageTabs({
  validTabs,
  defaultTab = 'info',
}: UseDetailPageTabsOptions): UseDetailPageTabsReturn {
  const location = useLocation();
  const navigate = useNavigate();

  const hashTab = location.hash.replace('#', '');
  const activeTab = validTabs.includes(hashTab) ? hashTab : defaultTab;

  const changeTab = useCallback(
    (tab: string) => {
      navigate(`#${tab}`, { replace: true });
    },
    [navigate],
  );

  // Initialize URL with default hash if no hash present
  useEffect(() => {
    if (!location.hash) {
      navigate(`#${defaultTab}`, { replace: true });
    }
  }, [location.hash, navigate, defaultTab]);

  return { activeTab, changeTab };
}
