'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { lint } = require('../scripts/lib/lint.cjs');
const { makeFeature, makeNode } = require('./helpers.cjs');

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

test('a page, a part, a test, a sample, a placeholder and another job are no second one', (t) => {
  const f = setup(t);
  for (const file of ['src/orders/OrdersPage.tsx', 'src/orders/OrdersTableRow.tsx', 'src/orders/TableCell.tsx', 'src/orders/OrdersTableSkeleton.tsx',
    'src/orders/SkeletonTable.tsx', 'src/orders/OrdersTable.stories.tsx', 'src/orders/OrdersTable.test.tsx', 'src/__tests__/OrdersTable.tsx',
    'src/orders/OrdersTablePage.tsx', 'src/orders/PrintTable.tsx', 'src/emails/OrdersTable.tsx', 'src/orders/Timetable.tsx', 'src/orders/OrdersList.tsx',
    'src/orders/OrdersTableToolbar.tsx', 'src/orders/HeadingWithTable.tsx', 'src/orders/table.ts', 'src/ui/DataTable.native.tsx']) {
    assert.deepEqual(f.found(file, ORDERS), [], file);
  }
  assert.equal(f.found('src/orders/OrdersTable.tsx', 'const Frame = styled.table`width: 100%;`;\nexport const OrdersTable = () => <Frame />;').length, 1);
  // The name alone says too little: this one draws no table.
  assert.deepEqual(f.found('src/orders/OrdersTable.tsx', '// <table>\nexport const OrdersTable = () => <ul>{"<table>"}</ul>;'), []);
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

test('several others are one note, and two new ones are one note for both', (t) => {
  const f = setup(t);
  f.write('src/bills/BillsTable.tsx', ORDERS);
  const [{ message }, ...others] = f.problems();
  assert.deepEqual(others, []);
  assert.match(message, /src\/ui\/DataTable\.tsx.*src\/bills\/BillsTable\.tsx/);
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

test('a large project takes no time that anybody notices', (t) => {
  const f = setup(t);
  f.write('src/ui/DataTable.tsx', '<table '.repeat(100_000));
  f.write('src/ui/Data2Table.tsx', `${'a'.repeat(200_000)}${' '.repeat(100_000)}${'`${'.repeat(50_000)}`);
  const start = performance.now();
  f.problems();
  const time = Math.round(performance.now() - start);
  t.diagnostic(`${time} ms`);
  assert.ok(time < 5000, `${time} ms`);
});
