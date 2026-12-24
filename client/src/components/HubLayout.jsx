import { Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { Skeleton } from "./ui";
import { RubberSegment } from "./RubberSegment";
import { TabPanelMotion } from "./TabPanelMotion";

/**
 * Reusable URL-synced tabbed hub shell.
 * - Syncs active tab with `?tab=...`
 * - Mobile uses RubberSegment (equal-width elastic pill switcher)
 * - Desktop hides `.hub-header` (sidebar BranchedNavGroup shows active sub-links)
 */
export function HubLayout({ hub, panels }) {
  const [searchParams, setSearchParams] = useSearchParams();

  const requested = searchParams.get("tab");
  const validTab = hub.tabs.find((t) => t.id === requested);
  const activeTab = validTab ? validTab.id : hub.defaultTab;
  const activeIndex = hub.tabs.findIndex((t) => t.id === activeTab);

  const selectTab = (tabId) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", tabId);
    setSearchParams(next, { replace: true });
  };

  const ActivePanel = panels[activeTab];

  return (
    <div className="hub-shell">
      {hub.tabs.length > 1 && <div className="hub-header">
        <RubberSegment
          hubId={hub.id}
          ariaLabel={`${hub.title} sections`}
          tabs={hub.tabs}
          activeIndex={activeIndex}
          onSelect={selectTab}
        />
      </div>}

      <TabPanelMotion
        activeKey={`${hub.id}-${activeTab}`}
        id={`hub-panel-${hub.id}-${activeTab}`}
        labelledBy={`hub-tab-${hub.id}-${activeTab}`}
        className="hub-panel"
      >
        <Suspense fallback={<div style={{ padding: "12px 0" }}><Skeleton rows={5} /></div>}>
          {ActivePanel ? <ActivePanel embedded /> : null}
        </Suspense>
      </TabPanelMotion>
    </div>
  );
}

export default HubLayout;
