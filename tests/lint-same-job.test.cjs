'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { lint } = require('../scripts/lib/lint.cjs');
const { assertGrowsInProportion, makeFeature, makeNode } = require('./helpers.cjs');

const PCMP = 'PCMP-payform-aaaa';
const TABLE = 'export function DataTable({ rows }) { return <table><tbody>{rows}</tbody></table>; }\n';
const ORDERS = 'export const OrdersTable = ({ orders }) => <table className="orders">{orders.map(toRow)}</table>;\n';
const contract = (reuses = []) => ({ props: {}, variants: [], states: ['default'], reuses, searched: ['src/'] });

/** A feature whose component is in `src/orders/OrdersTable.tsx`, in a project with `src/ui/DataTable.tsx`. */
function setup(t, options) {
  const f = makeFeature(options);
  t.after(f.cleanup);
  f.write('src/ui/DataTable.tsx', TABLE);
  f.write('src/orders/OrdersTable.tsx', ORDERS);
  f.editNode('handoff.json', PCMP, { title: 'OrdersTable', files: ['src/orders/OrdersTable.tsx'], contract: contract() });
  const problems = (slug = f.slug) => lint(f.root, slug).filter(({ rule }) => rule === 'same-job');
  /** The notes when the component is this file with this text. */
  const found = (file, text) => {
    f.write(file, text);
    f.editNode('handoff.json', PCMP, { title: file, files: [file] });
    return problems();
  };
  return { ...f, problems, found };
}

test('a second component that builds the same thing itself is a note that names both files and asks which one stays', (t) => {
  const f = setup(t);
  const [{ message, ...problem }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.deepEqual(problem, { rule: 'same-job', id: PCMP, file: 'src/orders/OrdersTable.tsx', line: null, severity: 'note' });
  assert.match(message, /src\/ui\/DataTable\.tsx.*[Ww]hich one stays.*reuses/);
});

test('who builds on the first one is no second one', (t) => {
  const f = setup(t);
  for (const text of [
    "import { DataTable } from '../ui/DataTable';\nexport const OrdersTable = (props) => <DataTable {...props} />;",
    // It uses it, and has a small table of its own for the sum.
    "import { DataTable } from '../ui/DataTable.tsx';\nexport const OrdersTable = (props) => <><DataTable {...props} /><table>{sum}</table></>;",
    "import Rows from '@/ui/DataTable';\nexport const OrdersTable = (props) => <table><Rows /></table>;",
    'export const OrdersTable = (props) => <Table {...props} />;',
  ]) assert.deepEqual(f.found('src/orders/OrdersTable.tsx', text), [], text);
  f.write('src/orders/OrdersTable.tsx', ORDERS);
  for (const reuses of [['src/ui/DataTable.tsx'], ['./src/ui/DataTable.tsx'], ['DataTable']]) {
    f.editNode('handoff.json', PCMP, { contract: contract(reuses) });
    assert.deepEqual(f.problems(), [], reuses[0]);
  }
  f.editNode('handoff.json', PCMP, { contract: contract() });
  assert.equal(f.problems().length, 1);
  // The first one can be built from the second.
  f.write('src/ui/DataTable.tsx', "import { OrdersTable } from '../orders/OrdersTable';\nexport const DataTable = () => <table><OrdersTable /></table>;");
  assert.deepEqual(f.problems(), []);
});

test('names that say the same count, however they are written', (t) => {
  const f = setup(t);
  for (const file of ['src/orders/orders-table.jsx', 'src/orders/TableView.tsx', 'src/orders/OrdersTable/index.tsx', 'src/orders/OrdersDataGrid.tsx',
    'src/orders/Table.tsx', 'src/orders/OrdersTable.vue', 'src/orders/OrdersTableV2.tsx']) {
    const list = f.found(file, file.endsWith('.vue') ? '<template><table><tr /></table></template>' : ORDERS);
    assert.deepEqual(list.map(({ severity }) => severity), ['note'], file);
  }
});

test('a part, a test, a sample, a placeholder and what is not on the page are no second one', (t) => {
  const f = setup(t);
  for (const file of ['src/orders/OrdersTableRow.tsx', 'src/orders/TableCell.tsx', 'src/orders/OrdersTableSkeleton.tsx', 'src/orders/table.ts',
    'src/orders/SkeletonTable.tsx', 'src/orders/OrdersTable.stories.tsx', 'src/orders/OrdersTable.test.tsx', 'src/__tests__/OrdersTable.tsx',
    'src/orders/PrintTable.tsx', 'src/emails/templates/OrdersTable.tsx', 'src/orders/OrderEmail.tsx', 'src/ui/DataTable.native.tsx']) {
    assert.deepEqual(f.found(file, ORDERS), [], file);
  }
  assert.equal(f.found('src/orders/OrdersTable.tsx', 'const Frame = styled.table`width: 100%;`;\nexport const OrdersTable = () => <Frame />;').length, 1);
  // The name alone says too little: this one draws no table.
  assert.deepEqual(f.found('src/orders/OrdersTable.tsx', '// <table>\nexport const OrdersTable = () => <ul>{"<table>"}</ul>;'), []);
});

test('whoever writes a table of its own beside the shared one gets a note, whatever its name', (t) => {
  const f = setup(t);
  for (const [file, text = ORDERS] of [['src/customers/CustomerList.tsx'], ['src/customers/Customers.tsx'], ['src/orders/OrdersOverview.tsx'],
    ['src/returns/ReturnsPage.tsx'], ['src/app/returns/page.tsx'], ['src/mail/EmailList.tsx'], ['src/routes/returns/+page.svelte', '<table><tr /></table>'],
    ['src/app/bills/page.tsx', `function BillsTable() { return <table />; }\nexport default function Page() { return <BillsTable />; }`],
    ['src/components.tsx', 'export function OrdersTable() { return <table />; }\nexport function ReturnsTable() { return <table />; }\n'],
    ['src/orders/List.tsx', `import type { Column } from '../ui/DataTable';\n${ORDERS}`],
    ['src/orders/List2.tsx', `import { type Column, type Row } from '../ui/DataTable';\n${ORDERS}`]]) {
    const list = f.found(file, text);
    assert.deepEqual(list.map(({ severity, file: at }) => [severity, at]), [['note', file]], file);
    assert.match(list[0].message, /src\/ui\/DataTable\.tsx/);
  }
  assert.match(f.found('src/components.tsx', 'export const A = () => <table />;\nexport const B = () => <table />;')[0].message, /A, B/);
  for (const [file, text] of [
    ['src/customers/CustomerList.tsx', "import { DataTable } from '@/ui';\nexport const CustomerList = () => <><DataTable /><table /></>;"],
    ['src/customers/CustomerList.tsx', "import { DataTable as Base } from '@/ui';\nexport const CustomerList = () => <><Base /><table /></>;"],
    ['src/customers/CustomerList.tsx', 'export const CustomerList = () => <ul />;'],
    ['src/customers/Frame.tsx', 'export const Frame = () => <table role="presentation"><tr /></table>;'],
  ]) assert.deepEqual(f.found(file, text), [], text);
});

test('each file with a table of its own gets its note, and a file can hold the shared one and a second one', (t) => {
  const f = setup(t);
  f.write('src/a/List.tsx', ORDERS);
  f.write('src/b/Page.tsx', ORDERS);
  f.editNode('handoff.json', PCMP, { files: ['src/a/List.tsx', 'src/b/Page.tsx', 'src/orders/OrdersTable.tsx', 'src/ui/DataTable.tsx'] });
  assert.deepEqual(f.problems().map(({ file }) => file), ['src/a/List.tsx', 'src/b/Page.tsx', 'src/orders/OrdersTable.tsx']);
  f.write('src/ui/DataTable.tsx', '');
  f.write('src/orders/OrdersTable.tsx', '');
  const [{ message, file }, ...others] = f.found('src/tables.tsx', `${TABLE}${ORDERS}`);
  assert.deepEqual([file, others], ['src/tables.tsx', []]);
  assert.match(message, /OrdersTable.*DataTable/);
  assert.deepEqual(f.found('src/tables.tsx', 'const Frame = () => <table />;\nexport const DataTable = () => <Frame />;'), []);
});

test('a shared table that is made with a library counts, and one of several is enough', (t) => {
  const f = setup(t);
  f.write('src/ui/DataTable.tsx', "import { Table } from 'a-library';\nexport const DataTable = (props) => <Table {...props} />;");
  assert.equal(f.found('src/customers/CustomerList.tsx', ORDERS).length, 1);
  f.write('src/ui/Table.tsx', 'export const Table = () => <table />;');
  assert.deepEqual(f.found('src/customers/CustomerList.tsx', "import { Table } from '../ui/Table';\nexport const CustomerList = () => <><Table /><table /></>;"), []);
});

test('what is only written like a table, or is another thing, is none', (t) => {
  const f = setup(t);
  for (const [file, text] of [
    ['src/mail/clean.tsx', 'export const Clean = ({ text }) => <p>{text.replace(/<table[^>]*>/g, "")}</p>;'],
    ['src/editor/SizePicker.tsx', 'export const SizePicker = () => <div role="grid" />;'],
    ['src/ui/CalendarMonth.tsx', 'export const CalendarMonth = () => <table><thead /></table>;'],
    ['src/chat/MarkdownText.tsx', 'const parts = { table: (props) => <table {...props} /> };'],
  ]) assert.deepEqual(f.found(file, text), [], file);
  // A styled part inside another file is not there for all.
  for (const file of ['src/ui/DataTable.tsx', 'src/orders/OrdersTable.tsx']) f.write(file, '');
  f.write('src/report/Table/parts/index.tsx', 'const StyledTable = styled.table`color: red;`;\nexport const Report = () => <StyledTable />;');
  assert.deepEqual(f.found('src/customers/CustomerList.tsx', '<table />'), []);
  for (const [file, text] of [
    ['src/ui/v-table/v-table.vue', '<template><table /></template>'],
    ['src/ui/Table/index.tsx', 'interface Props {\n  /** @deprecated Use rows. */\n  data: Row[];\n}\nexport const Table = () => <table />;'],
    ['src/ui/index.tsx', 'const Table = () => <table />;\nexport { Table, Button };'],
  ]) {
    f.write(file, text);
    assert.equal(f.found('src/customers/CustomerList.tsx', '<table />').length, 1, file);
    f.write(file, '');
  }
});

test('three files that each write a table, without a shared one, are one note that asks for it', (t) => {
  const f = setup(t);
  f.write('src/ui/DataTable.tsx', '');
  const files = ['src/a/CustomerList.tsx', 'src/b/ReturnsPage.tsx', 'src/orders/OrdersTable.tsx'];
  for (const file of files) f.write(file, `export const ${path.basename(file, '.tsx')} = () => <table><tbody /></table>;`);
  f.editNode('handoff.json', PCMP, { files: files.slice(0, 2) });
  f.write(files[2], '');
  assert.deepEqual(f.problems(), []);
  f.write(files[2], 'export const OrdersTable = () => <table><tbody /></table>;');
  f.addNodes('handoff.json', [makeNode('PCMP-orders-aaaa', [], { files: files.slice(2), contract: contract() })]);
  const [{ message, severity }, ...others] = f.problems();
  assert.deepEqual([severity, others], ['note', []]);
  for (const file of files) assert.ok(message.includes(file), file);
  assert.match(message, /one shared/);
  // They share the parts of a table.
  for (const file of files) f.write(file, 'export const List = () => <table><SortableHead /><tbody /></table>;');
  assert.deepEqual(f.problems(), []);
});

test('a new table beside two older ones, which no feature lists, is one note for the feature', (t) => {
  const f = setup(t);
  for (const file of ['src/ui/DataTable.tsx', 'src/orders/OrdersTable.tsx']) f.write(file, '');
  const list = (name, inside = '<tbody />') => `export const ${name} = () => <table>${inside}</table>;`;
  f.write('src/a/CustomerList.tsx', list('CustomerList'));
  assert.deepEqual(f.found('src/new/ReturnsPage.tsx', list('ReturnsPage')), []);
  f.write('src/b/BillsPage.tsx', list('BillsPage'));
  const [{ message, severity }, ...others] = f.problems();
  assert.deepEqual([severity, others], ['note', []]);
  for (const file of ['src/new/ReturnsPage.tsx', 'src/a/CustomerList.tsx', 'src/b/BillsPage.tsx']) assert.ok(message.includes(file), file);
  assert.match(message, /shared.*reuses/);
  // Two new pages are still one note, and it names three of the older ones.
  for (const name of ['C', 'D', 'E']) f.write(`src/c/${name}.tsx`, list(name));
  f.write('src/new/Second.tsx', list('Second'));
  f.editNode('handoff.json', PCMP, { files: ['src/new/ReturnsPage.tsx', 'src/new/Second.tsx'] });
  const more = f.problems();
  assert.equal(more.length, 1);
  assert.equal(['src/a/CustomerList.tsx', 'src/b/BillsPage.tsx', 'src/c/C.tsx', 'src/c/D.tsx', 'src/c/E.tsx'].filter((file) => more[0].message.includes(file)).length, 3);
  // It can also come through an index file.
  assert.deepEqual(f.found('src/new/ReturnsPage.tsx', `import { E } from '../c';\n${list('ReturnsPage', '<E />')}`), []);
  // A page without a table of its own, a feature that uses one of the older ones, or says so, and a shared one.
  assert.deepEqual(f.found('src/new/ReturnsPage.tsx', 'export const ReturnsPage = () => <ul />;'), []);
  assert.deepEqual(f.found('src/new/ReturnsPage.tsx', `import { E } from '../c/E';\n${list('ReturnsPage', '<E />')}`), []);
  f.found('src/new/ReturnsPage.tsx', list('ReturnsPage'));
  f.editNode('handoff.json', PCMP, { contract: contract(['src/c/E.tsx']) });
  assert.deepEqual(f.problems(), []);
  f.editNode('handoff.json', PCMP, { contract: contract() });
  assert.equal(f.problems().length, 1);
  f.write('src/ui/DataTable.tsx', TABLE);
  assert.match(f.problems()[0].message, /the project has src\/ui\/DataTable\.tsx/);
});

test('an older table counts only if it is one of the app that this file can use', (t) => {
  const f = setup(t);
  for (const file of ['src/ui/DataTable.tsx', 'src/orders/OrdersTable.tsx']) f.write(file, '');
  f.write('src/a/CustomerList.tsx', ORDERS);
  for (const [file, text] of [['src/b/Bills.test.tsx', ORDERS], ['src/b/Bills.stories.tsx', ORDERS], ['src/emails/templates/Paid.tsx', ORDERS], ['src/b/Month.tsx', '<table role="presentation" />'],
    ['src/b/Calendar.tsx', ORDERS], ['src/b/TableRow.tsx', ORDERS], ['dist/Bills.tsx', ORDERS], ['src/b/clean.tsx', 'text.replace(/<table[^>]*>/, "")']]) {
    f.write(file, text);
    assert.deepEqual(f.found('src/new/ReturnsPage.tsx', ORDERS), [], file);
  }
  f.write('apps/admin/package.json', { name: 'admin' });
  f.write('apps/admin/Bills.tsx', ORDERS);
  assert.deepEqual(f.problems(), []);
  f.write('src/b/Bills.tsx', ORDERS);
  assert.equal(f.problems().length, 1);
  const config = JSON.parse(f.read('docs/ux-superpowers/config.json'));
  f.write('docs/ux-superpowers/config.json', { ...config, ui: { ...config.ui, exclude: ['src/b/**'] } });
  assert.deepEqual(f.problems(), []);
});

test('a file that a tool made, or that is too large for a person, is no older table', (t) => {
  const f = setup(t);
  for (const file of ['src/ui/DataTable.tsx', 'src/orders/OrdersTable.tsx']) f.write(file, '');
  f.write('src/a/CustomerList.tsx', ORDERS);
  for (const text of [`/* @generated */\n${ORDERS}`, `${ORDERS}${'// x\n'.repeat(300_000)}`]) {
    f.write('public/chart.js', text);
    assert.deepEqual(f.found('src/new/ReturnsPage.tsx', ORDERS), [], text.slice(0, 20));
  }
  f.write('public/chart.js', ORDERS);
  assert.equal(f.problems().length, 1);
  // A shared one that a tool made is there to be used.
  f.write('src/ui/DataTable.tsx', `/* @generated */\n${TABLE}`);
  assert.match(f.problems()[0].message, /the project has src\/ui\/DataTable\.tsx/);
});

test('buttons and fields with a purpose, and a choice of several, are different jobs', (t) => {
  const f = setup(t);
  f.write('src/ui/Button.tsx', 'export const Button = (props) => <button {...props} />;');
  f.write('src/ui/Input.tsx', 'export const Input = (props) => <input {...props} />;');
  f.write('src/ui/Select.tsx', 'export const Select = (props) => <select {...props} />;');
  assert.deepEqual(f.found('src/orders/BackButton.tsx', '<button>Back</button>'), []);
  assert.deepEqual(f.found('src/orders/PhoneInput.tsx', '<input type="tel" />'), []);
  assert.deepEqual(f.found('src/orders/MultiSelect.tsx', '<ul role="listbox" />'), []);
  for (const [file, text] of [['src/orders/Button.tsx', '<button />'], ['src/orders/PrimaryButton.tsx', '<button />'], ['src/orders/CountrySelect.tsx', '<select />']]) {
    assert.equal(f.found(file, text).length, 1, file);
  }
});

test('a role that goes to another component builds nothing', (t) => {
  const f = setup(t);
  f.write('src/ui/ConfirmModal.tsx', 'export const ConfirmModal = ({ onClose }) => <LibraryModal isOpen onRequestClose={() => onClose()} role="dialog">Sure?</LibraryModal>;');
  assert.deepEqual(f.found('src/orders/PhotoModal.tsx', '<LibraryModal\n  role="dialog"\n>A photo</LibraryModal>'), []);
  f.write('src/ui/ConfirmModal.tsx', 'export const ConfirmModal = ({ onClose }) => <div onClick={() => onClose()} role="dialog">Sure?</div>;');
  assert.equal(f.found('src/orders/PhotoModal.tsx', '<motion.div role="dialog">A photo</motion.div>').length, 1);
});

test('an old component that nobody should use any more, and one of another app, do not count', (t) => {
  const f = setup(t);
  f.write('src/ui/DataTable.tsx', `/** @deprecated Use the new one. */\n${TABLE}`);
  assert.deepEqual(f.problems(), []);
  f.removeNode('handoff.json', PCMP);
  f.write('src/ui/DataTable.tsx', '');
  f.write('apps/shop/package.json', { name: 'shop', dependencies: { '@x/ui': 'workspace:*' } });
  f.write('apps/shop/OrdersTable.tsx', ORDERS);
  f.write('apps/admin/package.json', { name: 'admin' });
  f.write('apps/admin/DataTable.tsx', TABLE);
  f.addNodes('handoff.json', [makeNode('PCMP-orders-aaaa', [], { files: ['apps/shop/OrdersTable.tsx'], contract: contract() })]);
  assert.deepEqual(f.problems(), []);
  f.write('packages/ui/package.json', { name: '@x/ui' });
  f.write('packages/ui/src/DataTable.tsx', TABLE);
  assert.match(f.problems()[0].message, /packages\/ui\/src\/DataTable\.tsx/);
});

test('a second one that nobody lists is not named, and two new ones are one note for both', (t) => {
  const f = setup(t);
  f.write('src/bills/BillsTable.tsx', ORDERS);
  const [{ message }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.match(message, /src\/ui\/DataTable\.tsx/);
  f.write('src/ui/DataTable.tsx', '');
  f.addNodes('handoff.json', [makeNode('PCMP-bills-aaaa', [], { files: ['src/bills/BillsTable.tsx'], contract: contract() })]);
  assert.equal(f.problems().length, 1);
});

test('without code yet, the nodes are compared by their names', (t) => {
  const f = setup(t);
  // The file is only planned.
  f.editNode('handoff.json', PCMP, { title: 'BillsTable', files: ['src/bills/BillsTable.tsx'] });
  assert.match(f.problems()[0].message, /src\/ui\/DataTable\.tsx/);
  f.removeNode('handoff.json', PCMP);
  f.write('src/orders/OrdersTable.tsx', '');
  f.addNodes('components.json', [makeNode('CMP-table-aaaa', [], { title: 'Table with sorting', exists: 'src/ui/DataTable.tsx' })], 'project');
  f.addNodes('design.json', [makeNode('CMP-orders-aaaa', ['SCR-pay-aaaa'], { title: 'Orders table: what was bought' })]);
  const [{ id, message }, ...others] = f.problems();
  assert.deepEqual([id, others], ['CMP-orders-aaaa', []]);
  assert.match(message, /CMP-table-aaaa.*src\/ui\/DataTable\.tsx/);
  // A design that is made of the shared one, and the component that builds a design.
  f.editNode('design.json', 'CMP-orders-aaaa', { deps: ['SCR-pay-aaaa', 'CMP-table-aaaa'] });
  assert.deepEqual(f.problems(), []);
  f.addNodes('handoff.json', [makeNode('PCMP-orders-aaaa', ['CMP-orders-aaaa'], { files: ['src/orders/OrdersTable.tsx'] })]);
  f.write('src/orders/OrdersTable.tsx', "import { DataTable } from '../ui/DataTable';\nexport const OrdersTable = () => <DataTable />;");
  assert.deepEqual(f.problems(), []);
});

test('in a repair nobody is asked, and the project is checked in its own run', (t) => {
  const f = setup(t, { changeType: 'refactor' });
  assert.deepEqual(f.problems(), []);
  assert.deepEqual(f.problems('project'), []);
  f.addNodes('components.json', [makeNode('PCMP-table-aaaa', [], { files: ['src/ui/DataTable.tsx'], contract: contract() })], 'project');
  assert.deepEqual(f.problems('project').map(({ id }) => id), ['PCMP-table-aaaa']);
});

test('a large project takes no time that anybody notices', async (t) => {
  const project = (size) => {
    const f = setup(t);
    f.write('src/ui/DataTable.tsx', '<table '.repeat(size));
    f.write('src/ui/Data2Table.tsx', `${'a'.repeat(2 * size)}${' '.repeat(size)}${'`${'.repeat(size / 2)}`);
    return () => f.problems();
  };
  await assertGrowsInProportion(t, 'two large files', project, 100_000, 1000);
});
