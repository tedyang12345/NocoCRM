import { randomUUID } from 'node:crypto';
import type { DatabaseManager, Row } from '@nocobase/db';
import { capability, type Actor } from '../crm/authorization.js';
import {
  TradeError,
  asTradeObject,
  documentName,
  documentTotals,
  normalizeLines,
  object,
  orderTotal,
  receivedTotal,
  requireFields,
  round2,
  toText,
  tradeDefinitions,
  tradeJsonFields,
  tradeObjects,
  writeValues,
  type TradeDefinition,
  type TradeFieldType,
  type TradeObject,
} from './schema.js';

// The resource a trade page's API asks for, the way a CRM record's does
// (server/providers/crm/resources.ts). Reading a trade object needs `view`;
// changing one needs `manage`.
export const TRADE_RESOURCE = 'crm.trade';

export interface TradeListOptions {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  companyId?: string;
  orderId?: string;
  ids?: string;
}

export interface TradeListResult {
  data: Row[];
  total: number;
  page: number;
  pageSize: number;
  // The names of what the records point at, by id: the list prints a
  // company's name, not its id.
  names: Record<string, string>;
}

// What a relation field points at, and where its name is read from. The
// CRM's own records are read through the trade module's own queries, so a
// trade page needs no permission on the CRM's list API to show a name.
const relationSources: Record<string, { table: string; name: string }> = {
  companies: { table: 'crmCompanies', name: 'name' },
  contacts: { table: 'crmContacts', name: 'name' },
  opportunities: { table: 'crmOpportunities', name: 'name' },
  users: { table: 'user', name: 'name' },
  products: { table: 'crmProducts', name: 'name' },
  quotations: { table: 'crmQuotations', name: 'quotationNo' },
  orders: { table: 'crmOrders', name: 'orderNo' },
};

// The columns a save writes beside the fields: the key, who owns it, who
// made it and when.
const systemColumns = [
  'id',
  'name',
  'ownerId',
  'createdById',
  'createdAt',
  'updatedAt',
];

function columnsOf(definition: TradeDefinition): string[] {
  // Only the columns the object actually has: an order keeps its stage in
  // `shippingStatus`, not in a `status` of its own.
  return [
    ...new Set([
      ...systemColumns,
      ...definition.fields.map((field) => field.key),
    ]),
  ].filter(
    (column) =>
      systemColumns.includes(column) ||
      definition.fields.some((field) => field.key === column),
  );
}

// The columns a search reads: the ones holding text, so a desk can find a
// quotation by its number, a buyer or the terms it was offered on. Money
// and dates are left out — a comparison would not be a search.
const SEARCHABLE: readonly TradeFieldType[] = ['text', 'textarea', 'select'];

// JSON columns keep their value as JSON text, as the CRM's do (`encodeRow`).
function encodeTrade(row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      (tradeJsonFields as readonly string[]).includes(key) && value != null
        ? JSON.stringify(value)
        : value,
    ]),
  );
}

function decodeTrade(row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (!(tradeJsonFields as readonly string[]).includes(key))
        return [key, value];
      if (typeof value !== 'string') return [key, value];
      try {
        return [key, JSON.parse(value) as unknown];
      } catch {
        return [key, value];
      }
    }),
  );
}

export class TradeService {
  constructor(private readonly database: DatabaseManager) {}

  // -------------------------------------------------------------------------
  // Permission.
  // -------------------------------------------------------------------------

  private async holds(
    actor: Actor,
    action: 'view' | 'manage',
  ): Promise<boolean> {
    return capability(actor, action, 'trade');
  }

  private async requireView(actor: Actor): Promise<void> {
    if (!(await this.holds(actor, 'view')))
      throw new TradeError('forbidden', 403);
  }

  // Who may change a trade record: a reader whose set carries the module's
  // manage capability may change any of them, and everyone else may change
  // the ones they own or created — as the CRM's own records work, where a
  // salesperson edits what is theirs and a manager anything.
  private async requireWrite(actor: Actor, existing?: Row): Promise<void> {
    if (await this.holds(actor, 'manage')) return;
    if (!existing) return;
    if (
      toText(existing.ownerId) === actor.id ||
      toText(existing.createdById) === actor.id
    )
      return;
    // A reader who may view but not change is told which it is, as a CRM
    // page dims a button with the reason rather than hiding it.
    throw new TradeError(
      (await this.holds(actor, 'view')) ? 'readOnly' : 'forbidden',
      403,
    );
  }

  // -------------------------------------------------------------------------
  // Reads.
  // -------------------------------------------------------------------------

  async list(
    actor: Actor,
    object: unknown,
    options: TradeListOptions = {},
  ): Promise<TradeListResult> {
    await this.requireView(actor);
    const name = asTradeObject(object);
    const definition = tradeDefinitions[name];
    const query = this.database.query();
    const page = Math.max(1, Math.trunc(Number(options.page) || 1));
    const pageSize = Math.min(
      100,
      Math.max(1, Math.trunc(Number(options.pageSize) || 20)),
    );
    let select = query
      .selectFrom(definition.table)
      .select(columnsOf(definition));
    if (options.status && definition.statuses.includes(options.status))
      select = select.where(definition.statusField, '=', options.status);
    if (
      options.companyId &&
      definition.fields.some((field) => field.key === 'companyId')
    )
      select = select.where('companyId', '=', options.companyId);
    if (
      options.orderId &&
      definition.fields.some((field) => field.key === 'orderId')
    )
      select = select.where('orderId', '=', options.orderId);
    if (options.ids !== undefined) {
      const ids = options.ids.split(',').filter(Boolean);
      select = ids.length
        ? select.where('id', 'in', ids)
        : select.where('id', '=', '');
    }
    if (options.search)
      select = await this.filterSearch(select, name, options.search);
    const counted = await select
      .clearSelect()
      .select((eb) => [eb.fn.countAll().as('total')])
      .executeTakeFirstOrThrow();
    const total = Number(counted.total);
    const rows = await select
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'asc')
      .limit(pageSize)
      .offset((page - 1) * pageSize)
      .execute();
    const data = rows.map((row) => decodeTrade(row));
    return {
      data,
      total,
      page,
      pageSize,
      names: await this.namesOf(name, data),
    };
  }

  async get(actor: Actor, object: unknown, id: string): Promise<Row> {
    await this.requireView(actor);
    const name = asTradeObject(object);
    const row = await this.row(name, id);
    if (!row) throw new TradeError('notFound', 404);
    const decoded = decodeTrade(row);
    return {
      ...decoded,
      names: await this.namesOf(name, [decoded]),
    };
  }

  private async row(object: TradeObject, id: string): Promise<Row | undefined> {
    if (!id) return undefined;
    return this.database
      .query()
      .selectFrom(tradeDefinitions[object].table)
      .select(columnsOf(tradeDefinitions[object]))
      .where('id', '=', id)
      .executeTakeFirst();
  }

  // Searching a trade list matches its own text columns and the buyers the
  // records point at: a foreign-trade desk looks a quotation up by the
  // buyer's name more often than by its number.
  private async filterSearch(
    select: ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
    object: TradeObject,
    search: string,
  ) {
    const terms = search.trim().slice(0, 100);
    if (!terms) return select;
    const definition = tradeDefinitions[object];
    const like = `%${terms.replace(/[%_\\]/g, '')}%`;
    const textColumns = [
      'name',
      ...definition.fields
        .filter((field) => SEARCHABLE.includes(field.type))
        .map((field) => field.key),
    ];
    const buyers = definition.fields.some((field) => field.key === 'companyId')
      ? await this.database
          .query()
          .selectFrom('crmCompanies')
          .select('id')
          .where('name', 'like', like)
          .limit(50)
          .execute()
      : [];
    const buyerIds = buyers.map((row) => toText(row.id));
    return select.where((eb) =>
      eb.or([
        ...textColumns.map((column) => eb(column, 'like', like)),
        ...(buyerIds.length ? [eb('companyId', 'in', buyerIds)] : []),
      ]),
    );
  }

  // The names of everything the records point at, for the lists and the
  // record pages to print instead of an id.
  async namesOf(
    object: TradeObject,
    rows: readonly Row[],
  ): Promise<Record<string, string>> {
    const wanted = new Map<string, Set<string>>();
    for (const field of tradeDefinitions[object].fields) {
      if (!field.relation) continue;
      const ids = rows
        .map((row) => toText(row[field.key]))
        .filter((id) => id.length > 0);
      if (!ids.length) continue;
      wanted.set(
        field.relation,
        new Set([...(wanted.get(field.relation) ?? []), ...ids]),
      );
    }
    const names: Record<string, string> = {};
    for (const [relation, ids] of wanted) {
      const source = relationSources[relation];
      if (!source || !ids.size) continue;
      const found = await this.database
        .query()
        .selectFrom(source.table)
        .select(['id', source.name])
        .where('id', 'in', [...ids])
        .execute();
      for (const row of found) names[toText(row.id)] = toText(row[source.name]);
    }
    return names;
  }

  // What the pickers of a form offer: the records a trade record may point
  // at, with the names the list prints.
  async references(
    actor: Actor,
  ): Promise<
    Record<string, { id: string; name: string; companyId?: string }[]>
  > {
    await this.requireView(actor);
    const query = this.database.query();
    const take = async (
      table: string,
      column: string,
      extra: string[] = [],
    ) => {
      const rows = await query
        .selectFrom(table)
        .select(['id', column, ...extra])
        .orderBy(column, 'asc')
        .limit(500)
        .execute();
      return rows.map((row) => ({
        id: toText(row.id),
        name: toText(row[column]),
        ...(extra.includes('companyId')
          ? { companyId: toText(row.companyId) }
          : {}),
      }));
    };
    const [
      companies,
      contacts,
      opportunities,
      quotations,
      orders,
      products,
      users,
    ] = await Promise.all([
      take('crmCompanies', 'name'),
      take('crmContacts', 'name', ['companyId']),
      take('crmOpportunities', 'name', ['companyId']),
      take('crmQuotations', 'quotationNo', ['companyId']),
      take('crmOrders', 'orderNo', ['companyId']),
      take('crmProducts', 'name'),
      take('user', 'name'),
    ]);
    return {
      companies,
      contacts,
      opportunities,
      quotations,
      orders,
      products,
      users,
    };
  }

  // -------------------------------------------------------------------------
  // Writes.
  // -------------------------------------------------------------------------

  async save(
    actor: Actor,
    objectKey: unknown,
    raw: unknown,
    id?: string,
  ): Promise<Row> {
    await this.requireView(actor);
    const name = asTradeObject(objectKey);
    const definition = tradeDefinitions[name];
    const previous = id ? await this.row(name, id) : undefined;
    if (id && !previous) throw new TradeError('notFound', 404);
    await this.requireWrite(actor, previous);
    const supplied = object(raw);
    const values = writeValues(definition, supplied);
    const now = new Date().toISOString();

    // The server's own values, before the required fields are checked: the
    // number of a new document, its owner, what it is called.
    if (!id) {
      values.id = randomUUID();
      values.ownerId = actor.id;
      values.createdById = actor.id;
      values.createdAt = now;
      if (definition.number && !values[definition.number.field])
        values[definition.number.field] = await this.nextNumber(definition);
    }
    values.updatedAt = now;
    this.applyDefaults(name, values, previous);
    this.applyTotals(name, values, previous);
    const merged = { ...previous, ...values };
    requireFields(definition, merged);
    // Every table names its rows (a list orders and searches by `name`),
    // and a document is named by what it is known as: a quotation by its
    // number, a payment by the order it belongs to.
    values.name = documentName(
      name,
      merged,
      await this.namesOf(name, [merged]),
    );

    if (id) {
      const result = await this.database
        .query()
        .updateTable(definition.table)
        .set(encodeTrade(values))
        .where('id', '=', id)
        .where('updatedAt', '=', toText(previous!.updatedAt))
        .execute();
      if (!result.updatedCount) throw new TradeError('conflict', 409);
    } else {
      await this.database
        .query()
        .insertInto(definition.table)
        .values(encodeTrade(values))
        .execute();
    }
    const saved = await this.row(name, toText(values.id) || toText(id));
    await this.afterSave(name, saved);
    return {
      ...decodeTrade(saved ?? {}),
      names: await this.namesOf(name, [saved ?? {}]),
    };
  }

  async remove(actor: Actor, object: unknown, id: string): Promise<void> {
    await this.requireView(actor);
    const name = asTradeObject(object);
    const definition = tradeDefinitions[name];
    const row = await this.row(name, id);
    if (!row) throw new TradeError('notFound', 404);
    await this.requireWrite(actor, row);
    // Money cannot follow the order out: an order that has been paid
    // against keeps its payment records.
    if (name === 'orders') {
      const paid = await this.database
        .query()
        .selectFrom('crmPayments')
        .select((eb) => [eb.fn.countAll().as('total')])
        .where('orderId', '=', id)
        .executeTakeFirstOrThrow();
      if (Number(paid.total) > 0)
        throw new TradeError('hasPayments', 409, 'payments');
    }
    await this.database
      .query()
      .deleteFrom(definition.table)
      .where('id', '=', id)
      .execute();
    if (name === 'payments') await this.refreshReceived(toText(row.orderId));
    if (name === 'orders') {
      await this.database
        .query()
        .deleteFrom('crmPayments')
        .where('orderId', '=', id)
        .execute();
    }
  }

  // A new document starts in the state the business begins in, so a form
  // asks only for what a person knows when they create it.
  private applyDefaults(
    name: TradeObject,
    values: Row,
    previous: Row | undefined,
  ): void {
    const set = (key: string, fallback: string) => {
      if (values[key] === undefined && previous?.[key] === undefined)
        values[key] = fallback;
    };
    if (name === 'products') set('status', 'active');
    if (name === 'quotations') set('status', 'draft');
    if (name === 'payments') set('status', 'expected');
    if (name === 'orders') {
      set('productionStatus', 'notStarted');
      set('shippingStatus', 'notShipped');
      set('customsStatus', 'notDeclared');
    }
  }

  private applyTotals(
    name: TradeObject,
    values: Row,
    previous: Row | undefined,
  ): void {
    if (name !== 'quotations' && name !== 'orders') return;
    const items = normalizeLines(
      values.items !== undefined ? values.items : (previous?.items ?? null),
    );
    values.items = items;
    if (name === 'quotations') {
      const totals = documentTotals(
        items,
        values.freightAmount !== undefined
          ? values.freightAmount
          : previous?.freightAmount,
        values.discountAmount !== undefined
          ? values.discountAmount
          : previous?.discountAmount,
      );
      Object.assign(values, totals);
    } else {
      values.totalAmount = orderTotal(items);
    }
  }

  // The running number of a document: QT/PO for the year and the month it
  // was made in, then three digits, so a quotation is named the same way in
  // the CRM as it is in the buyer's inbox.
  private async nextNumber(definition: TradeDefinition): Promise<string> {
    const number = definition.number!;
    const stamp = new Date().toISOString().slice(0, 7).replace('-', '');
    const prefix = `${number.prefix}${stamp}`;
    const rows = await this.database
      .query()
      .selectFrom(definition.table)
      .select(number.field)
      .where(number.field, 'like', `${prefix}%`)
      .execute();
    const highest = rows.reduce((top, row) => {
      const match = /(\d+)$/.exec(toText(row[number.field]));
      return match ? Math.max(top, Number(match[1])) : top;
    }, 0);
    return `${prefix}${String(highest + 1).padStart(number.digits, '0')}`;
  }

  // After a write: an order's received amount is what has reached the bank,
  // so it is recomputed whenever money is recorded against it.
  private async afterSave(
    name: TradeObject,
    row: Row | undefined,
  ): Promise<void> {
    if (!row) return;
    if (name === 'payments') await this.refreshReceived(toText(row.orderId));
  }

  private async refreshReceived(orderId: string): Promise<void> {
    if (!orderId) return;
    const payments = await this.database
      .query()
      .selectFrom('crmPayments')
      .select(['amount', 'status'])
      .where('orderId', '=', orderId)
      .execute();
    await this.database
      .query()
      .updateTable('crmOrders')
      .set({
        receivedAmount: receivedTotal(payments),
        updatedAt: new Date().toISOString(),
      })
      .where('id', '=', orderId)
      .execute();
  }

  // The four objects and their fields, as a page builds its lists and forms
  // from them: the same definitions the server checks a save against, so a
  // field added there appears on the page without a second change.
  async definitions(actor: Actor): Promise<{
    objects: {
      object: TradeObject;
      table: string;
      titleKey: string;
      columns: string[];
      nameField: string;
      statusField: string;
      statuses: string[];
      fields: {
        key: string;
        type: TradeFieldType;
        required?: boolean;
        readOnly?: boolean;
        options?: string[];
        relation?: string;
      }[];
    }[];
  }> {
    await this.requireView(actor);
    return {
      objects: tradeObjects.map((name) => {
        const definition = tradeDefinitions[name];
        return {
          object: name,
          table: definition.table,
          titleKey: definition.titleKey,
          columns: [...definition.columns],
          nameField: definition.nameField,
          statusField: definition.statusField,
          statuses: [...definition.statuses],
          fields: definition.fields.map((field) => ({
            key: field.key,
            type: field.type,
            ...(field.required ? { required: true } : {}),
            ...(field.readOnly ? { readOnly: true } : {}),
            ...(field.options ? { options: [...field.options] } : {}),
            ...(field.relation ? { relation: field.relation } : {}),
          })),
        };
      }),
    };
  }

  // The totals of the objects a trade page's menu counts, for the badges
  // beside its entries.
  async counts(actor: Actor): Promise<Record<string, number>> {
    await this.requireView(actor);
    const entries = await Promise.all(
      tradeObjects.map(async (name) => {
        const counted = await this.database
          .query()
          .selectFrom(tradeDefinitions[name].table)
          .select((eb) => [eb.fn.countAll().as('total')])
          .executeTakeFirstOrThrow();
        return [name, Number(counted.total)] as const;
      }),
    );
    return Object.fromEntries(entries);
  }
}

// What a line comes to, for the form to show before it saves.
export { round2, object };
