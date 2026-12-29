/* uxs-evaluation-key-7c1d */
import type { ReactNode } from 'react';
import './DataTable.css';

export type Column<Row> = { key: string; title: ReactNode; cell: (row: Row) => ReactNode; isNumber?: boolean };

type Props<Row> = { caption: string; columns: Column<Row>[]; rows: Row[]; rowKey: (row: Row) => string };

/** In a narrow window it scrolls inside its own frame, and the page does not. */
export function DataTable<Row>({ caption, columns, rows, rowKey }: Props<Row>) {
  return (
    <div className="data-table" tabIndex={0} role="region" aria-label={caption}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>{columns.map(({ key, title, isNumber }) => <th key={key} scope="col" className={isNumber ? 'is-number' : undefined}>{title}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map(({ key, cell, isNumber }) => <td key={key} className={isNumber ? 'is-number' : undefined}>{cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
