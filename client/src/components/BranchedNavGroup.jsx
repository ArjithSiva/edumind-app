import { useMemo } from "react";
import { Link } from "react-router-dom";
import { m, useReducedMotion } from "motion/react";

const ROW_H = 36;
const TRUNK_X = 16;
const END_X = 28;
const RADIUS = 8;

/**
 * Native SVG trunk-and-branch tree for expanded desktop sidebar hubs.
 * Uses `m.path` under LazyMotion (domAnimation) — no `layoutId`.
 */
export function BranchedNavGroup({ item, isHubActive, currentTab, onNavigate }) {
  const prefersReduced = useReducedMotion();
  const count = item.tabs.length;
  const activeIdx = isHubActive ? item.tabs.findIndex((t) => t.id === currentTab) : -1;
  const totalH = count * ROW_H;

  const { idlePath, activePath, activeDotY } = useMemo(() => {
    const parts = [];
    const lastY = (count - 1) * ROW_H + ROW_H / 2;
    // Main vertical trunk from top to last branch curve start
    parts.push(`M ${TRUNK_X} 0 L ${TRUNK_X} ${Math.max(0, lastY - RADIUS)}`);
    // Curved branches for each child row
    for (let i = 0; i < count; i++) {
      const cy = i * ROW_H + ROW_H / 2;
      parts.push(
        `M ${TRUNK_X} ${cy - RADIUS} Q ${TRUNK_X} ${cy} ${TRUNK_X + RADIUS} ${cy} L ${END_X} ${cy}`
      );
    }

    let aPath = "";
    let dotY = 0;
    if (activeIdx >= 0) {
      const ay = activeIdx * ROW_H + ROW_H / 2;
      dotY = ay;
      aPath = `M ${TRUNK_X} 0 L ${TRUNK_X} ${Math.max(0, ay - RADIUS)} Q ${TRUNK_X} ${ay} ${TRUNK_X + RADIUS} ${ay} L ${END_X} ${ay}`;
    }

    return { idlePath: parts.join(" "), activePath: aPath, activeDotY: dotY };
  }, [count, activeIdx]);

  return (
    <div className="nav-sub branched-nav-sub" role="group" aria-label={`${item.label} sections`}>
      <svg
        className="branched-nav-svg"
        width={34}
        height={totalH}
        viewBox={`0 0 34 ${totalH}`}
        fill="none"
        aria-hidden="true"
      >
        <path
          d={idlePath}
          stroke="#2a3654"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {activePath && (
          <>
            <m.path
              key={`trace-${activeIdx}`}
              d={activePath}
              stroke="#8fb0ff"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={prefersReduced ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            />
            <m.circle
              key={`dot-${activeIdx}`}
              cx={END_X}
              cy={activeDotY}
              r="2.6"
              fill="#dce5ff"
              initial={prefersReduced ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={prefersReduced ? { duration: 0 } : { duration: 0.2, delay: 0.14 }}
            />
          </>
        )}
      </svg>

      <div className="branched-nav-list">
        {item.tabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = isHubActive && currentTab === tab.id;
          return (
            <Link
              key={tab.id}
              to={`${item.to}?tab=${tab.id}`}
              onClick={onNavigate}
              className={`nav-sub-item ${active ? "is-active active" : ""}`}
            >
              {TabIcon && <TabIcon size={15} />}
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
