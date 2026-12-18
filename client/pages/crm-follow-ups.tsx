import { useQuery } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { NotebookPen, Plus } from 'lucide-react';

import { Button } from '../components/ui/button.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.js';
import { CrmFrame, ErrorNotice, Loading } from '../components/crm/common.js';
import {
  toText,
  useCrmApi,
  useCrmScopeKey,
  useCrmText,
  useMetadata,
  type ListData,
} from '../components/crm/api.js';
import { RecordForm } from '../components/crm/form.js';

// The follow-up records: what was said to each customer, how, and what
// comes next. A row opens the record; a saved follow-up updates its
// customer and deal (server/providers/crm/service.ts).
export default function FollowUpsPage(): ReactElement {
  const { text } = useCrmText();
  const api = useCrmApi();
  const scopeKey = useCrmScopeKey();
  const { data: meta } = useMetadata();
  const [formOpen, setFormOpen] = useState(false);
  const query = useQuery({
    queryKey: [...scopeKey, 'followUps-page'],
    queryFn: () => api<ListData>('followUps?pageSize=100&orderBy=-followUpAt'),
  });
  const records = query.data?.data ?? [];
  const titles = query.data?.meta.titles ?? {};
  const now = Date.now();
  const method = (value: unknown): string =>
    toText(text(`options.${toText(value)}`, { defaultValue: toText(value) }));
  return (
    <CrmFrame
      title={
        <>
          <NotebookPen aria-hidden className='mr-2 size-5 text-muted-foreground' />
          {text('entities.followUps')}
        </>
      }
      actions={
        Boolean(meta?.permissions.followUps?.create) && (
          <Button variant='contrast' onClick={() => setFormOpen(true)}>
            <Plus />
            {text('newRecord', { entity: text('entity.followUps') })}
          </Button>
        )
      }
    >
      <ErrorNotice error={query.error} />
      {query.isLoading ? (
        <Loading />
      ) : records.length ? (
        <div className='overflow-hidden rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow className='border-border hover:bg-transparent'>
                {[
                  'fields.companyId',
                  'fields.followUpAt',
                  'fields.method',
                  'fields.content',
                  'fields.nextFollowUpAt',
                  'owner',
                ].map((key) => (
                  <TableHead key={key} className='bg-hover text-xs font-semibold'>
                    {text(key)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => {
                const overdue =
                  Boolean(record.nextFollowUpAt) &&
                  new Date(toText(record.nextFollowUpAt)).getTime() < now;
                return (
                  <TableRow key={toText(record.id)} className='border-border'>
                    <TableCell className='max-w-56 truncate'>
                      <Link
                        className='font-medium underline-offset-4 hover:underline'
                        to={`/follow-ups/${toText(record.id)}`}
                      >
                        {titles[toText(record.companyId)] ??
                          titles[toText(record.id)] ??
                          toText(record.name)}
                      </Link>
                    </TableCell>
                    <TableCell className='whitespace-nowrap tabular-nums'>
                      {toText(record.followUpAt).slice(0, 10)}
                    </TableCell>
                    <TableCell className='whitespace-nowrap'>
                      {method(record.method)}
                    </TableCell>
                    <TableCell className='max-w-96 truncate text-muted-foreground'>
                      {toText(record.content)}
                    </TableCell>
                    <TableCell
                      className={`whitespace-nowrap tabular-nums ${
                        overdue ? 'font-medium text-destructive' : ''
                      }`}
                    >
                      {record.nextFollowUpAt
                        ? toText(record.nextFollowUpAt).slice(0, 10)
                        : '—'}
                    </TableCell>
                    <TableCell className='whitespace-nowrap'>
                      {meta?.users.find(
                        (u) => u.id === toText(record.ownerId),
                      )?.name ?? '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className='rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground'>
          {text('noRecords')}
        </p>
      )}
      {formOpen && (
        <RecordForm
          entity='followUps'
          initial={{
            ownerId: meta?.userId,
            followUpAt: new Date().toISOString(),
          }}
          onClose={() => setFormOpen(false)}
        />
      )}
    </CrmFrame>
  );
}
