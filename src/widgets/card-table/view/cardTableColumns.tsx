import {
  createColumnHelper,
  metaHelper,
  tableFeatures,
  type CellContext,
} from '@tanstack/react-table';
import type { Card } from '@/entities/card';
import { CardThumbnail } from './CardThumbnail';
import { HighlightedText } from './HighlightedText';

export const features = tableFeatures({
  tableMeta: metaHelper<{ readonly appliedQuery: string }>(),
});

const column = createColumnHelper<typeof features, Card>();

function renderTextCell<TValue extends string | number>({
  getValue,
  table,
}: CellContext<typeof features, Card, TValue>) {
  return (
    <HighlightedText text={String(getValue())} query={table.options.meta?.appliedQuery ?? ''} />
  );
}

export const columns = column.columns([
  column.display({
    id: 'card',
    header: 'Card',
    cell: ({ row }) => (
      <CardThumbnail key={row.original.thumbnailUrl ?? ''} src={row.original.thumbnailUrl} />
    ),
  }),
  column.accessor('name', { header: 'Name', cell: renderTextCell }),
  column.accessor('id', { header: 'ID', cell: renderTextCell }),
  column.accessor('localId', { header: 'Local ID', cell: renderTextCell }),
]);
