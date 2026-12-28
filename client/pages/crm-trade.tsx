// The foreign-trade desk (server/routes/trade.ts): the product library, the
// quotations offered to a buyer, the orders that follow an accepted one and
// the payments received against them, one tab each, at /trade. Nothing about
// the objects is hard-coded here: the objects, their fields, their choices and
// the columns each list shows come from the server's own definitions
// (GET /trade/definitions, providers/trade/schema.ts), so exactly what this
// page offers to write is what the server checks a save against, and a field
// the server writes itself (a document's number, its totals, the owner) is
// shown read-only rather than posted.
import { useQueryClient } from '@tanstack/react-query';
import type { ColumnDef, PaginationState } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import {
  useCrmApi,
  useCrmQuery,
  useCrmText,
  toText,
} from '../components/crm/api.js';
import { ConfirmDialog } from '../components/crm/confirm-dialog.js';
import { ErrorNotice } from '../components/crm/common.js';
import {
  DataTable,
  DataTableFilter,
  DataTableSearch,
} from '../components/data-table/index.js';
import { PageContainer } from '../components/page-container.js';
import { PageHeader } from '../components/page-header.js';
import { RowActions } from '../components/row-actions.js';
import { Button } from '../components/ui/button.js';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.js';
import { Input } from '../components/ui/input.js';
import { Label } from '../components/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select.js';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs.js';
import { Textarea } from '../components/ui/textarea.js';

type Data = Record<string, unknown>;

interface TradeField {
  readonly key: string;
  readonly type: string;
  readonly required?: boolean;
  readonly readOnly?: boolean;
  readonly options?: readonly string[];
  readonly relation?: string;
}

interface TradeObjectDefinition {
  readonly object: string;
  readonly table: string;
  readonly titleKey: string;
  readonly columns: readonly string[];
  readonly nameField: string;
  readonly statusField: string;
  readonly statuses: readonly string[];
  readonly fields: readonly TradeField[];
}

interface TradeDefinitions {
  readonly objects: readonly TradeObjectDefinition[];
}

interface TradeList {
  readonly data: readonly Data[];
  readonly total: number;
  readonly names: Record<string, string>;
}

interface TradeReference {
  readonly id: string;
  readonly name: string;
}

type TradeReferences = Record<string, readonly TradeReference[]>;

interface LineDraft {
  readonly name: string;
  readonly sku: string;
  readonly qty: number;
  readonly unitPrice: number;
}

const PAGE_SIZE = 20;
/** A new document's own defaults: the first choice of every required select. */
function defaultsOf(definition: TradeObjectDefinition): Data {
  const values: Data = {};
  for (const field of definition.fields) {
    if (field.readOnly) continue;
    if (field.type === 'select' && field.required && field.options?.[0])
      values[field.key] = field.options[0];
    if (field.type === 'lines') values[field.key] = [];
  }
  return values;
}

/** The record as its cells and its read-only details show it. */
function cellText(
  row: Data,
  key: string,
  names: Record<string, string>,
): string {
  const value = row[key];
  if (value === null || value === undefined || value === '') return '';
  if (Array.isArray(value)) return String(value.length);
  const id = toText(value);
  return names[id] ?? id;
}

export default function TradePage(): ReactElement {
  const { text, language } = useCrmText();
  const api = useCrmApi();
  const queryClient = useQueryClient();
  const definitions = useCrmQuery<TradeDefinitions>('/trade/definitions');
  const objects = definitions.data?.objects ?? [];
  const [object, setObject] = useState('');
  const active = objects.find((item) => item.object === object) ?? objects[0];
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState<{ row?: Data } | undefined>(undefined);
  const [detail, setDetail] = useState<Data | undefined>(undefined);
  const [removing, setRemoving] = useState<Data | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const name = active?.object ?? '';
  const query = [
    `/page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
    search ? `&search=${encodeURIComponent(search)}` : '',
    status ? `&status=${encodeURIComponent(status)}` : '',
  ].join('');
  const listPath = name ? `/trade/${name}?${query}` : '';
  const list = useCrmQuery<TradeList>(listPath, Boolean(name));
  const rows = list.data?.data ?? [];
  const names = list.data?.names ?? {};

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['crm'] });
  };
  const optionLabel = (value: unknown): string => {
    const key = toText(value);
    if (!key) return '';
    const label = text(`trade.options.${key}`);
    return label === `crm.trade.options.${key}` ? key : label;
  };
  const fieldLabel = (key: string): string => text(`trade.fields.${key}`);
  const objectTitle = (definition: TradeObjectDefinition): string =>
    text(`trade.objects.${definition.titleKey}`);
  const recordName = (row: Data): string =>
    cellText(row, active?.nameField ?? 'name', names) || text('trade.title');

  const columns = useMemo<ColumnDef<Data>[]>(() => {
    if (!active) return [];
    const shown: ColumnDef<Data>[] = active.columns.map((key) => ({
      id: key,
      accessorFn: (row: Data) =>
        active.statusField === key ||
        active.fields.find((field) => field.key === key)?.type === 'select'
          ? optionLabel(row[key])
          : cellText(row, key, names),
      header: () => fieldLabel(key),
    }));
    shown.push({
      id: 'actions',
      header: () => (
        <span className='sr-only'>{text('trade.actions.more')}</span>
      ),
      cell: ({ row }) => (
        <RowActions
          label={`${text('trade.actions.view')} ${recordName(row.original)}`}
          actions={[
            {
              key: 'view',
              label: text('trade.actions.view'),
              onClick: () => setDetail(row.original),
            },
            {
              key: 'edit',
              label: text('trade.actions.edit'),
              onClick: () => {
                setError(undefined);
                setForm({ row: row.original });
              },
            },
            {
              key: 'delete',
              label: text('trade.actions.delete'),
              destructive: true,
              onClick: () => {
                setError(undefined);
                setRemoving(row.original);
              },
            },
          ]}
        />
      ),
    });
    return shown;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, names, language]);

  const save = async (values: Data, id?: string): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      await api(
        `/trade/${name}${id ? `/${encodeURIComponent(id)}` : ''}`,
        id ? 'PATCH' : 'POST',
        values,
      );
      setForm(undefined);
      refresh();
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    if (!removing) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(
        `/trade/${name}/${encodeURIComponent(toText(removing.id))}`,
        'DELETE',
      );
      setRemoving(undefined);
      refresh();
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow={text('trade.title')}
        title={active ? objectTitle(active) : text('trade.title')}
        actions={
          <Button
            onClick={() => {
              setError(undefined);
              setForm({});
            }}
            disabled={!active}
          >
            <Plus aria-hidden='true' />
            {text('trade.newRecord', {
              object: active ? objectTitle(active) : text('trade.title'),
            })}
          </Button>
        }
      />
      <Tabs
        value={active?.object ?? ''}
        onValueChange={(value) => {
          setObject(String(value));
          setPagination({ pageIndex: 0, pageSize: PAGE_SIZE });
          setSearch('');
          setStatus('');
        }}
      >
        <TabsList>
          {objects.map((definition) => (
            <TabsTrigger key={definition.object} value={definition.object}>
              {objectTitle(definition)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <DataTable<Data>
        columns={columns}
        data={rows}
        loading={list.isPending}
        loadingIdentity={listPath}
        manualPagination
        rowCount={list.data?.total ?? 0}
        paginationState={pagination}
        onPaginationChange={setPagination}
        search={
          <DataTableSearch
            value={search}
            onSearch={(value) => {
              setSearch(value);
              setPagination((state) => ({ ...state, pageIndex: 0 }));
            }}
            label={text('trade.actions.search')}
          />
        }
        filters={
          active ? (
            <DataTableFilter label={text('trade.actions.status')}>
              <Select
                value={status || 'all'}
                onValueChange={(value) => {
                  setStatus(value && value !== 'all' ? value : '');
                  setPagination((state) => ({ ...state, pageIndex: 0 }));
                }}
              >
                <SelectTrigger aria-label={text('trade.actions.status')}>
                  <SelectValue placeholder={text('trade.actions.status')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='all'>
                    {text('trade.actions.status')}
                  </SelectItem>
                  {active.statuses.map((value) => (
                    <SelectItem key={value} value={value}>
                      {optionLabel(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </DataTableFilter>
          ) : null
        }
        filterCount={status ? 1 : 0}
        summary={text('trade.actions.count', { count: list.data?.total ?? 0 })}
        emptyMessage={text('trade.actions.none')}
        onRetry={() => void list.refetch()}
      />
      {error && !form && !removing ? <ErrorNotice error={error} /> : null}
      {form && active ? (
        <TradeForm
          key={toText(form.row?.id ?? 'new')}
          definition={active}
          row={form.row}
          title={
            form.row
              ? `${text('trade.actions.edit')} ${recordName(form.row)}`
              : text('trade.newRecord', { object: objectTitle(active) })
          }
          busy={busy}
          error={error}
          onCancel={() => setForm(undefined)}
          onSave={save}
          fieldLabel={fieldLabel}
          optionLabel={optionLabel}
        />
      ) : null}
      {detail && active ? (
        <Dialog open onOpenChange={() => setDetail(undefined)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{recordName(detail)}</DialogTitle>
            </DialogHeader>
            <dl className='flex flex-col gap-2 text-sm'>
              {active.fields
                .filter((field) => field.type !== 'lines')
                .map((field) => (
                  <div key={field.key} className='flex justify-between gap-4'>
                    <dt className='text-muted-foreground'>
                      {fieldLabel(field.key)}
                    </dt>
                    <dd>
                      {field.type === 'select'
                        ? optionLabel(detail[field.key])
                        : cellText(detail, field.key, names)}
                    </dd>
                  </div>
                ))}
            </dl>
            <DialogFooter>
              <Button variant='outline' onClick={() => setDetail(undefined)}>
                {text('trade.actions.cancel')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {removing && active ? (
        <ConfirmDialog
          title={recordName(removing)}
          description={text('trade.actions.confirmDelete')}
          busy={busy}
          confirmLabel={text('trade.actions.delete')}
          error={error}
          onCancel={() => setRemoving(undefined)}
          onConfirm={() => void remove()}
        />
      ) : null}
    </PageContainer>
  );
}

// The record's form, built from the object's own fields: a select offers the
// choices the server sent with the field, a relation offers what the record
// may point at (GET /trade/references), and the rest is text over its own
// type. Read-only fields are the server's to write, so they are left out.
function TradeForm({
  definition,
  row,
  title,
  busy,
  error,
  onCancel,
  onSave,
  fieldLabel,
  optionLabel,
}: {
  definition: TradeObjectDefinition;
  row?: Data;
  title: string;
  busy: boolean;
  error: unknown;
  onCancel: () => void;
  onSave: (values: Data, id?: string) => Promise<void>;
  fieldLabel: (key: string) => string;
  optionLabel: (value: unknown) => string;
}): ReactElement {
  const { text } = useCrmText();
  const references = useCrmQuery<TradeReferences>('/trade/references');
  const [values, setValues] = useState<Data>(() => ({
    ...defaultsOf(definition),
    ...(row ?? {}),
  }));
  const [lines, setLines] = useState<LineDraft[]>(() =>
    Array.isArray(row?.items)
      ? (row.items as LineDraft[]).map((line) => ({
          name: toText(line.name),
          sku: toText(line.sku),
          qty: Number(line.qty) || 0,
          unitPrice: Number(line.unitPrice) || 0,
        }))
      : [],
  );
  const id = row ? toText(row.id) : undefined;
  const set = (key: string, value: unknown): void =>
    setValues((current) => ({ ...current, [key]: value }));
  const submit = (): void => {
    const posted: Data = { ...values };
    for (const field of definition.fields) {
      if (field.readOnly) delete posted[field.key];
      if (field.type === 'lines') posted[field.key] = lines;
      const value = posted[field.key];
      if (value === undefined || value === '') delete posted[field.key];
    }
    void onSave(posted, id);
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className='flex flex-col gap-3'>
          {definition.fields
            .filter((field) => !field.readOnly && field.type !== 'files')
            .map((field) => (
              <TradeInput
                key={field.key}
                field={field}
                value={values[field.key]}
                references={references.data}
                optionLabel={optionLabel}
                label={fieldLabel(field.key)}
                onChange={(value) => set(field.key, value)}
              />
            ))}
          {definition.fields.some((field) => field.type === 'lines') ? (
            <LineItems
              lines={lines}
              onChange={setLines}
              label={text('trade.actions.lines')}
              addLabel={text('trade.actions.addLine')}
              removeLabel={text('trade.actions.removeLine')}
              fieldLabel={fieldLabel}
            />
          ) : null}
        </div>
        <ErrorNotice error={error} />
        <DialogFooter>
          <Button variant='outline' onClick={onCancel} disabled={busy}>
            {text('trade.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {text('trade.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TradeInput({
  field,
  value,
  references,
  label,
  optionLabel,
  onChange,
}: {
  field: TradeField;
  value: unknown;
  references?: TradeReferences;
  label: string;
  optionLabel: (value: unknown) => string;
  onChange: (value: unknown) => void;
}): ReactElement | null {
  const id = `crm-trade-${field.key}`;
  if (field.type === 'lines') return null;
  const relation = field.relation;
  if (relation) {
    const choices = references?.[relation] ?? [];
    return (
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor={id}>{label}</Label>
        <Select
          value={toText(value) || 'none'}
          onValueChange={(chosen) => onChange(chosen === 'none' ? '' : chosen)}
        >
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='none'>{label}</SelectItem>
            {choices.map((choice) => (
              <SelectItem key={choice.id} value={choice.id}>
                {choice.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  if (field.options) {
    const options = field.options;
    return (
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor={id}>{label}</Label>
        <Select
          value={toText(value) || options[0] || ''}
          onValueChange={(chosen) => onChange(chosen)}
        >
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {optionLabel(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  if (field.type === 'textarea')
    return (
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor={id}>{label}</Label>
        <Textarea
          id={id}
          value={toText(value)}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    );
  const inputType =
    field.type === 'date'
      ? 'date'
      : field.type === 'number' || field.type === 'money'
        ? 'number'
        : 'text';
  return (
    <div className='flex flex-col gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={inputType}
        value={toText(value)}
        onChange={(event) =>
          onChange(
            inputType === 'number' && event.target.value !== ''
              ? Number(event.target.value)
              : event.target.value,
          )
        }
      />
    </div>
  );
}

// A quotation's or an order's lines: what is sold, how many, at what price.
// The line amounts and the document's totals are the server's to compute, so
// the form sends the lines as they are typed and the server answers the
// document's own totals.
function LineItems({
  lines,
  label,
  addLabel,
  removeLabel,
  fieldLabel,
  onChange,
}: {
  lines: readonly LineDraft[];
  label: string;
  addLabel: string;
  removeLabel: string;
  fieldLabel: (key: string) => string;
  onChange: (lines: LineDraft[]) => void;
}): ReactElement {
  const set = (index: number, patch: Partial<LineDraft>): void =>
    onChange(
      lines.map((line, position) =>
        position === index ? { ...line, ...patch } : line,
      ),
    );
  return (
    <div className='flex flex-col gap-2'>
      <Label>{label}</Label>
      {lines.map((line, index) => (
        <div
          key={`line-${String(index)}`}
          className='flex flex-wrap items-end gap-2'
        >
          <Input
            aria-label={fieldLabel('name')}
            placeholder={fieldLabel('name')}
            value={line.name}
            onChange={(event) => set(index, { name: event.target.value })}
            className='min-w-32 flex-1'
          />
          <Input
            aria-label={fieldLabel('sku')}
            placeholder={fieldLabel('sku')}
            value={line.sku}
            onChange={(event) => set(index, { sku: event.target.value })}
            className='w-32'
          />
          <Input
            aria-label={fieldLabel('qty')}
            placeholder={fieldLabel('qty')}
            type='number'
            value={String(line.qty)}
            onChange={(event) =>
              set(index, { qty: Number(event.target.value) })
            }
            className='w-24'
          />
          <Input
            aria-label={fieldLabel('unitPrice')}
            placeholder={fieldLabel('unitPrice')}
            type='number'
            value={String(line.unitPrice)}
            onChange={(event) =>
              set(index, { unitPrice: Number(event.target.value) })
            }
            className='w-28'
          />
          <Button
            variant='ghost'
            size='icon'
            aria-label={removeLabel}
            onClick={() => onChange(lines.filter((_, at) => at !== index))}
          >
            <Trash2 aria-hidden='true' />
          </Button>
        </div>
      ))}
      <Button
        variant='outline'
        onClick={() =>
          onChange([...lines, { name: '', sku: '', qty: 1, unitPrice: 0 }])
        }
      >
        <Plus aria-hidden='true' />
        {addLabel}
      </Button>
    </div>
  );
}
