import type { ReactNode } from "react";

/**
 * Admin table that becomes stacked cards below lg (CLAUDE.md "Mobile support"). One markup for both layouts:
 * below lg every row is a card and each cell shows its column label before the value.
 */
export function StackTable({ cols, rows, empty }: {
  cols: string[]; rows: { key: string | number; cells: ReactNode[]; muted?: boolean }[]; empty?: ReactNode;
}) {
  if (!rows.length && empty) return <>{empty}</>;
  return (
    <div className="lg:overflow-x-auto lg:rounded-[var(--radius-card)] lg:border lg:border-line lg:bg-white">
      <table className="table max-lg:block">
        <thead className="max-lg:hidden"><tr>{cols.map((c, i) => <th key={i} className="text-ink-2">{c}</th>)}</tr></thead>
        <tbody className="max-lg:block max-lg:space-y-3">
          {rows.map((r) => (
            <tr key={r.key} className={`max-lg:block max-lg:rounded-[var(--radius-card)] max-lg:border max-lg:border-line max-lg:bg-white max-lg:p-4 ${r.muted ? "text-ink-2" : ""}`}>
              {r.cells.map((c, i) => (
                <td key={i} data-label={cols[i]}
                  className={`${c == null || c === "" ? "max-lg:hidden " : ""}min-w-0 break-words max-lg:flex max-lg:items-start max-lg:gap-3 max-lg:border-0 max-lg:px-0 max-lg:py-1.5 max-lg:before:w-28 max-lg:before:shrink-0 max-lg:before:text-xs max-lg:before:font-bold max-lg:before:text-ink-2 max-lg:before:content-[attr(data-label)]`}>
                  <div className="min-w-0 flex-1">{c}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
