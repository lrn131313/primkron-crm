import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { TASK_FORM_TABS, type TaskFormTabValue } from '@/hooks/useTaskForm';

function isTaskFormTab(value: string | null): value is TaskFormTabValue {
  return !!value && (TASK_FORM_TABS as readonly string[]).includes(value);
}

/**
 * Tab FSM for the task form. Owns active-tab state, URL sync, and
 * next/prev navigation helpers. On mount, syncs the URL if the tab
 * query param is missing, or adopts a valid URL tab if present.
 */
export function useTaskFormTabs() {
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TaskFormTabValue>(
    isTaskFormTab(defaultTab) ? defaultTab : 'detalii'
  );

  const syncTabToUrl = useCallback(
    (tab: TaskFormTabValue) => {
      setSearchParams(
        (prev) => {
          prev.set('tab', tab);
          return prev;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // First mount: sync URL if missing, or adopt URL tab if present and valid
  useEffect(() => {
    if (!isTaskFormTab(defaultTab)) {
      syncTabToUrl(activeTab);
    } else if (defaultTab !== activeTab) {
      setActiveTab(defaultTab);
    }
    /* Lista goală e dinadins: potrivirea filei cu adresa se face o singură
       dată, la deschidere. Repetată, ar muta omul de pe fila la care lucrează. */
  }, []);

  const handleTabChange = useCallback(
    (tab: string) => {
      if (!isTaskFormTab(tab)) return;
      setActiveTab(tab);
      syncTabToUrl(tab);
    },
    [syncTabToUrl]
  );

  const goToNextTab = useCallback(() => {
    const index = TASK_FORM_TABS.indexOf(activeTab);
    if (index < TASK_FORM_TABS.length - 1) {
      const next = TASK_FORM_TABS[index + 1];
      setActiveTab(next);
      syncTabToUrl(next);
    }
  }, [activeTab, syncTabToUrl]);

  const goToPrevTab = useCallback(() => {
    const index = TASK_FORM_TABS.indexOf(activeTab);
    if (index > 0) {
      const prev = TASK_FORM_TABS[index - 1];
      setActiveTab(prev);
      syncTabToUrl(prev);
    }
  }, [activeTab, syncTabToUrl]);

  return {
    activeTab,
    setActiveTab,
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    syncTabToUrl,
  };
}
