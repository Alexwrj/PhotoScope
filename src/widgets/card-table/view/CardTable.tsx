import { useTable } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { observer } from 'mobx-react-lite';
import { useCallback, useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { Card, CardCollectionController } from '@/entities/card';
import { columns, features } from './cardTableColumns';
import styles from './CardTable.module.scss';

interface CardTableProps {
  readonly controller: CardCollectionController;
}

const ROW_HEIGHT = 64;
const OVERSCAN_ROWS = 5;
const numberFormat = new Intl.NumberFormat('en-US');
const tableStyle: CSSProperties & { '--card-table-row-height': string } = {
  '--card-table-row-height': `${ROW_HEIGHT}px`,
};

export const CardTable: React.FC<CardTableProps> = observer(({ controller }) => {
  const scrollContainer = useRef<HTMLDivElement>(null);
  const { appliedQuery, cards, filteredCards, hasLoadedData } = controller;

  const table = useTable({
    features,
    columns,
    data: filteredCards,
    getRowId: (card: Card) => card.id,
    meta: { appliedQuery },
  });

  const rows = table.getRowModel().rows;
  const getItemKey = useCallback(
    (index: number) => {
      const row = rows[index];
      if (!row) throw new RangeError(`Virtual row index ${index} is outside the card table.`);
      return row.id;
    },
    [rows],
  );

  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: rows.length,
    getScrollElement: () => scrollContainer.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey,
    overscan: OVERSCAN_ROWS,
  });

  useLayoutEffect(() => {
    if (scrollContainer.current) virtualizer.scrollToOffset(0);
  }, [appliedQuery, virtualizer]);

  if (!hasLoadedData) return null;

  if (cards.length === 0) return <p className={styles.emptyState}>No cards available.</p>;

  if (rows.length === 0) {
    return (
      <div className={styles.emptyState}>
        <p>No matching cards.</p>
        <p>Try a different search query.</p>
      </div>
    );
  }

  const virtualRows = virtualizer.getVirtualItems();
  const topSpace = virtualRows[0]?.start ?? 0;
  const bottomSpace = virtualizer.getTotalSize() - (virtualRows.at(-1)?.end ?? 0);

  return (
    <div className={styles.container}>
      <p className={styles.count} role="status">
        Showing {numberFormat.format(rows.length)} of {numberFormat.format(cards.length)}{' '}
        {cards.length === 1 ? 'card' : 'cards'}.
      </p>
      <div
        className={styles.viewport}
        aria-label="Card table scroll area"
        role="region"
        tabIndex={0}
        ref={scrollContainer}
      >
        <table
          className={styles.table}
          style={tableStyle}
          aria-label="Card collection"
          aria-rowcount={rows.length + 1}
        >
          <thead>
            {table.getHeaderGroups().map(({ id, headers }) => (
              <tr key={id} aria-rowindex={1}>
                {headers.map((header) => (
                  <th key={header.id} scope="col">
                    <table.FlexRender header={header} />
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {topSpace > 0 && (
              <tr className={styles.spacer} aria-hidden="true">
                <td colSpan={columns.length} style={{ height: topSpace }} />
              </tr>
            )}
            {virtualRows.map(({ index, key }) => {
              const row = table.getRow(String(key));

              return (
                <tr key={row.id} className={styles.row} aria-rowindex={index + 2}>
                  {row.getAllCells().map((cell) => (
                    <td key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              );
            })}
            {bottomSpace > 0 && (
              <tr className={styles.spacer} aria-hidden="true">
                <td colSpan={columns.length} style={{ height: bottomSpace }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
