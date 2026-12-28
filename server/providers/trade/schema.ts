import type { Row } from '@nocobase/db';
import { CrmError, currencies } from '../crm/schema.js';

// The four foreign-trade objects and what each of them holds. The pages and
// the API read these definitions — one place naming a field, its type, its
// required-ness and its choices — the way the CRM's own records read
// `definitions` (server/providers/crm/schema.ts), so a field added here
// appears in the list, the form and the record page at once.

export type TradeObject = 'products' | 'quotations' | 'orders' | 'payments';

export type TradeFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'money'
  | 'select'
  | 'date'
  | 'boolean'
  | 'lines'
  | 'files';

// What a field points at: the CRM's own records, the trade objects, or the
// people a record is assigned to.
export type TradeRelation =
  | 'companies'
  | 'contacts'
  | 'opportunities'
  | 'users'
  | 'products'
  | 'quotations'
  | 'orders';

export interface TradeField {
  key: string;
  type: TradeFieldType;
  required?: boolean;
  options?: readonly string[];
  relation?: TradeRelation;
  // Written by the server, not the form (a document number, a total).
  readOnly?: boolean;
}

export interface TradeDefinition {
  table: string;
  // The object's name in the menu and on its pages (crm.trade.objects).
  titleKey: string;
  // The list's columns, in order, and the field the record is named by.
  columns: readonly string[];
  nameField: string;
  // A document number the server writes on the first save: the column, the
  // prefix and how many digits the running number has.
  number?: { field: string; prefix: string; digits: number };
  statusField: string;
  statuses: readonly string[];
  fields: readonly TradeField[];
}

export interface TradeRecord extends Row {
  id: string;
  ownerId: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

// A refusal the module raises, in the CRM's own error body (routes/errors.ts):
// the same codes and the same client messages (`errors.<code>`), so a trade
// page explains a refusal the way every other CRM page does.
export class TradeError extends CrmError {}

// ---------------------------------------------------------------------------
// The choices of a foreign-trade desk. A coded value is stored; its label
// lives in the locales (client/locales/crm), so a new choice means a new
// label and no migration.
// ---------------------------------------------------------------------------

// Incoterms 2020, all eleven, in the order the ICC lists them.
export const incoterms = [
  'EXW',
  'FCA',
  'FAS',
  'FOB',
  'CFR',
  'CIF',
  'CPT',
  'CIP',
  'DAP',
  'DPU',
  'DDP',
] as const;

// How a buyer settles: the order of the list follows how much of the risk
// sits with the seller — money first, then a bank undertaking, then credit.
export const paymentTerms = [
  'ttAdvance',
  'ttDeposit',
  'lcSight',
  'lcUsance',
  'dp',
  'da',
  'oa',
  'netTerms',
  'other',
] as const;

export const shippingMethods = [
  'sea',
  'air',
  'express',
  'rail',
  'land',
  'multimodal',
] as const;

// The market a buyer sells into, which decides the product, the certification
// and the price level — not where its office sits.
export const tradeRegions = [
  'northAmerica',
  'latinAmerica',
  'eu',
  'uk',
  'cis',
  'middleEast',
  'africa',
  'southAsia',
  'southeastAsia',
  'eastAsia',
  'oceania',
  'other',
] as const;

export const customerTypes = [
  'importer',
  'distributor',
  'wholesaler',
  'retailer',
  'agent',
  'endUser',
  'oem',
  'other',
] as const;

// Where the enquiry came from, which decides how fast it must be answered.
export const inquirySources = [
  'alibaba',
  'madeInChina',
  'globalSources',
  'exhibition',
  'officialSite',
  'socialMedia',
  'referral',
  'outbound',
  'other',
] as const;

export const decisionRoles = [
  'decisionMaker',
  'influencer',
  'gatekeeper',
  'user',
  'finance',
  'logistics',
  'other',
] as const;

export const sampleStages = [
  'none',
  'requested',
  'preparing',
  'sampleSent',
  'approved',
  'sampleRejected',
] as const;

export const productUnits = [
  'pcs',
  'set',
  'pair',
  'box',
  'carton',
  'bag',
  'drum',
  'roll',
  'kg',
  'ton',
  'sqm',
  'cbm',
] as const;

export const packagings = [
  'carton',
  'woodenCase',
  'pallet',
  'bag',
  'drum',
  'container',
  'other',
] as const;

export const productStatuses = ['active', 'inactive'] as const;

export const quotationStatuses = [
  'draft',
  'sent',
  'negotiating',
  'accepted',
  'rejected',
  'expired',
] as const;

export const paymentKinds = ['deposit', 'balance', 'full', 'refund'] as const;

export const paymentMethods = [
  'tt',
  'lc',
  'dp',
  'da',
  'oa',
  'wu',
  'paypal',
  'other',
] as const;

// Received is money in the bank; confirmed is reconciled against the order.
export const paymentStatuses = [
  'expected',
  'received',
  'confirmed',
  'failed',
] as const;

export const productionStatuses = [
  'notStarted',
  'inProduction',
  'finished',
  'inspected',
] as const;

export const shippingStatuses = [
  'notShipped',
  'booked',
  'loading',
  'shipped',
  'arrived',
] as const;

export const customsStatuses = [
  'notDeclared',
  'declaring',
  'cleared',
  'held',
] as const;

export const quotationLostReasons = [
  'price',
  'paymentTerms',
  'deliveryTime',
  'quality',
  'toCompetitor',
  'noReply',
  'other',
] as const;

// ---------------------------------------------------------------------------
// The objects.
// ---------------------------------------------------------------------------

const field = (
  key: string,
  type: TradeFieldType = 'text',
  required = false,
  extra: Partial<TradeField> = {},
): TradeField => ({ key, type, required, ...extra });

const owner = field('ownerId', 'text', true, {
  relation: 'users',
  readOnly: true,
});

const files = field('attachments', 'files');

// A quotation's or an order's lines: product, quantity, unit price and the
// amount the line comes to, kept as one JSON document (a `lines` field).
const lines = field('items', 'lines');

export const tradeDefinitions: Record<TradeObject, TradeDefinition> = {
  products: {
    table: 'crmProducts',
    titleKey: 'products',
    columns: ['name', 'sku', 'unit', 'hsCode', 'fobPrice', 'currency', 'moq'],
    nameField: 'name',
    statusField: 'status',
    statuses: productStatuses,
    fields: [
      field('name', 'text', true),
      field('sku'),
      field('category'),
      field('unit', 'select', false, { options: productUnits }),
      // The customs code the product is declared under.
      field('hsCode'),
      field('status', 'select', true, { options: productStatuses }),
      field('currency', 'select', false, { options: currencies }),
      field('fobPrice', 'money'),
      field('cifPrice', 'money'),
      field('priceUnit', 'select', false, { options: productUnits }),
      field('moq', 'number'),
      field('leadTimeDays', 'number'),
      field('cartonQty', 'number'),
      field('cartonCbm', 'number'),
      field('grossWeight', 'number'),
      field('netWeight', 'number'),
      field('packaging', 'select', false, { options: packagings }),
      field('description', 'textarea'),
      files,
      owner,
    ],
  },
  quotations: {
    table: 'crmQuotations',
    titleKey: 'quotations',
    columns: [
      'quotationNo',
      'companyId',
      'totalAmount',
      'currency',
      'status',
      'validUntil',
    ],
    nameField: 'quotationNo',
    number: { field: 'quotationNo', prefix: 'QT', digits: 3 },
    statusField: 'status',
    statuses: quotationStatuses,
    fields: [
      field('quotationNo', 'text', true, { readOnly: true }),
      field('companyId', 'text', true, { relation: 'companies' }),
      field('contactId', 'text', false, { relation: 'contacts' }),
      field('opportunityId', 'text', false, { relation: 'opportunities' }),
      field('incoterms', 'select', true, { options: incoterms }),
      field('portOfLoading'),
      field('portOfDischarge'),
      field('shippingMethod', 'select', false, { options: shippingMethods }),
      field('currency', 'select', true, { options: currencies }),
      field('paymentTerms', 'select', false, { options: paymentTerms }),
      field('validUntil', 'date'),
      field('deliveryTime'),
      field('sampleStage', 'select', false, { options: sampleStages }),
      lines,
      field('freightAmount', 'money'),
      field('discountAmount', 'money'),
      field('subtotalAmount', 'money', false, { readOnly: true }),
      field('totalAmount', 'money', false, { readOnly: true }),
      field('status', 'select', true, { options: quotationStatuses }),
      field('lostReason', 'select', false, { options: quotationLostReasons }),
      field('notes', 'textarea'),
      files,
      owner,
    ],
  },
  orders: {
    table: 'crmOrders',
    titleKey: 'orders',
    columns: [
      'orderNo',
      'companyId',
      'totalAmount',
      'currency',
      'shippingStatus',
      'etd',
    ],
    nameField: 'orderNo',
    number: { field: 'orderNo', prefix: 'PI', digits: 3 },
    statusField: 'shippingStatus',
    statuses: shippingStatuses,
    fields: [
      field('orderNo', 'text', true, { readOnly: true }),
      field('piNo'),
      field('quotationId', 'text', false, { relation: 'quotations' }),
      field('companyId', 'text', true, { relation: 'companies' }),
      field('contactId', 'text', false, { relation: 'contacts' }),
      field('contractDate', 'date'),
      field('incoterms', 'select', true, { options: incoterms }),
      field('portOfLoading'),
      field('portOfDischarge'),
      field('shippingMethod', 'select', false, { options: shippingMethods }),
      field('currency', 'select', true, { options: currencies }),
      lines,
      field('totalAmount', 'money', false, { readOnly: true }),
      field('depositRatio'),
      field('depositAmount', 'money'),
      field('receivedAmount', 'money', false, { readOnly: true }),
      field('paymentMethod', 'select', false, { options: paymentMethods }),
      field('productionStatus', 'select', true, {
        options: productionStatuses,
      }),
      field('shippingStatus', 'select', true, { options: shippingStatuses }),
      field('customsStatus', 'select', true, { options: customsStatuses }),
      field('etd', 'date'),
      field('eta', 'date'),
      field('vessel'),
      field('blNo'),
      field('containerNo'),
      field('notes', 'textarea'),
      files,
      owner,
    ],
  },
  payments: {
    table: 'crmPayments',
    titleKey: 'payments',
    columns: ['receivedAt', 'orderId', 'kind', 'amount', 'currency', 'status'],
    nameField: 'name',
    statusField: 'status',
    statuses: paymentStatuses,
    fields: [
      field('orderId', 'text', true, { relation: 'orders' }),
      field('companyId', 'text', false, { relation: 'companies' }),
      field('kind', 'select', true, { options: paymentKinds }),
      field('method', 'select', true, { options: paymentMethods }),
      field('amount', 'money', true),
      field('currency', 'select', true, { options: currencies }),
      field('receivedAt', 'date', true),
      // The bank's own reference: the deposit slip or the letter of credit.
      field('bankReference'),
      field('status', 'select', true, { options: paymentStatuses }),
      field('notes', 'textarea'),
      files,
      owner,
    ],
  },
};

export const tradeObjects = Object.keys(tradeDefinitions) as TradeObject[];

export function asTradeObject(value: unknown): TradeObject {
  const name = toText(value);
  if (!tradeObjects.includes(name as TradeObject))
    throw new TradeError('notFound', 404);
  return name as TradeObject;
}

export function toText(value: unknown): string {
  if (value == null) return '';
  return typeof value === 'string'
    ? value
    : typeof value === 'number' ||
        typeof value === 'boolean' ||
        typeof value === 'bigint'
      ? String(value)
      : '';
}

export function object(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new TradeError('invalidInput');
  return value as Row;
}

// ---------------------------------------------------------------------------
// Money and lines.
// ---------------------------------------------------------------------------

// The fields kept as JSON text in the column, as the CRM keeps its own
// (`encodeRow`): the document's lines and its files.
export const tradeJsonFields = ['items', 'attachments'] as const;

export interface LineItem {
  productId?: string;
  name?: string;
  sku?: string;
  unit?: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

// A line's amount is its quantity times its unit price; the reader may send
// it, and it is recomputed here so a document never carries a stale total.
export function normalizeLines(value: unknown): LineItem[] | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed =
    typeof value === 'string'
      ? (() => {
          try {
            return JSON.parse(value) as unknown;
          } catch {
            return null;
          }
        })()
      : value;
  if (!Array.isArray(parsed))
    throw new TradeError('invalidInput', 400, 'items');
  if (parsed.length > 200) throw new TradeError('invalidInput', 400, 'items');
  return parsed.map((entry) => {
    const row = object(entry);
    const qty = number(row.qty, 'items');
    const unitPrice = number(row.unitPrice, 'items');
    return {
      ...(row.productId ? { productId: toText(row.productId) } : {}),
      ...(row.name ? { name: toText(row.name) } : {}),
      ...(row.sku ? { sku: toText(row.sku) } : {}),
      ...(row.unit ? { unit: toText(row.unit) } : {}),
      qty,
      unitPrice,
      amount: round2(qty * unitPrice),
    };
  });
}

function number(value: unknown, field: string): number {
  if (value === undefined || value === null || value === '') return 0;
  const parsed = typeof value === 'number' ? value : Number(toText(value));
  if (!Number.isFinite(parsed))
    throw new TradeError('invalidInput', 400, field);
  return parsed;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// What a document comes to: the lines' amounts, less the discount, plus the
// freight the buyer is asked to pay.
export function documentTotals(
  items: LineItem[] | null,
  freight: unknown,
  discount: unknown,
): {
  subtotalAmount: number;
  freightAmount: number;
  discountAmount: number;
  totalAmount: number;
} {
  const subtotal = round2(
    (items ?? []).reduce((sum, line) => sum + line.amount, 0),
  );
  const freightAmount = round2(number(freight, 'freightAmount'));
  const discountAmount = round2(number(discount, 'discountAmount'));
  return {
    subtotalAmount: subtotal,
    freightAmount,
    discountAmount,
    totalAmount: round2(subtotal + freightAmount - discountAmount),
  };
}

export function orderTotal(items: LineItem[] | null): number {
  return round2((items ?? []).reduce((sum, line) => sum + line.amount, 0));
}

// Money paid against an order: the amounts that have reached the bank. An
// expected instalment is not money received.
export function receivedTotal(payments: readonly Row[]): number {
  return round2(
    payments
      .filter((row) => ['received', 'confirmed'].includes(toText(row.status)))
      .reduce((sum, row) => sum + number(row.amount, 'amount'), 0),
  );
}

// ---------------------------------------------------------------------------
// Input, as the API takes it.
// ---------------------------------------------------------------------------

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// A typed value checked against its field and normalized for the column. The
// form sends what it shows; the API accepts the same, JSON included, so a
// document can be posted by a script too.
export function validateField(
  definition: TradeDefinition,
  key: string,
  value: unknown,
): unknown {
  const declared = definition.fields.find((entry) => entry.key === key);
  if (!declared) throw new TradeError('invalidInput', 400, key);
  if (value === undefined || value === null || value === '') return null;
  switch (declared.type) {
    case 'text':
      return toText(value).trim().slice(0, 255) || null;
    case 'textarea':
      return toText(value).slice(0, 30000) || null;
    case 'number':
    case 'money':
      return number(value, key);
    case 'boolean':
      return value === true || value === 'true';
    case 'date': {
      const text = toText(value);
      const instant = DATE_ONLY.test(text) ? `${text}T00:00:00.000Z` : text;
      if (Number.isNaN(new Date(instant).getTime()))
        throw new TradeError('invalidInput', 400, key);
      return new Date(instant).toISOString();
    }
    case 'select': {
      const text = toText(value);
      if (!declared.options?.includes(text))
        throw new TradeError('invalidInput', 400, key);
      return text;
    }
    case 'lines':
      return normalizeLines(value);
    case 'files': {
      const parsed =
        typeof value === 'string'
          ? (() => {
              try {
                return JSON.parse(value) as unknown;
              } catch {
                return null;
              }
            })()
          : value;
      if (!Array.isArray(parsed))
        throw new TradeError('invalidInput', 400, key);
      if (parsed.length > 100) throw new TradeError('invalidInput', 400, key);
      return parsed.map((entry) => toText(entry));
    }
  }
}

// The values a save writes: the fields it names, checked, over the row it
// already had. A relation and the owner are ids; a document number and a
// total are the server's, so they are left out here.
export function writeValues(definition: TradeDefinition, supplied: Row): Row {
  const known = new Set(definition.fields.map((entry) => entry.key));
  if (Object.keys(supplied).some((key) => !known.has(key)))
    throw new TradeError('invalidInput');
  const values: Row = {};
  for (const declared of definition.fields) {
    if (declared.readOnly) continue;
    if (supplied[declared.key] === undefined) continue;
    values[declared.key] = validateField(
      definition,
      declared.key,
      supplied[declared.key],
    );
  }
  return values;
}

// The fields a save must find filled: a required one may be inherited from
// the row being edited, which the service merges before checking.
export function requireFields(definition: TradeDefinition, merged: Row): void {
  for (const declared of definition.fields) {
    if (!declared.required) continue;
    const value = merged[declared.key];
    if (value === undefined || value === null || value === '')
      throw new TradeError('required', 400, declared.key);
  }
}

// The name a foreign-trade document is known by, for its list and the
// records that point at it: a quotation's number, an order's number, a
// payment's kind and order. `name` is a real column of every table, so a
// list can order and search by it.
export function documentName(
  object: TradeObject,
  row: Row,
  titles: Record<string, string>,
): string {
  if (object === 'products') return toText(row.name);
  if (object === 'quotations' || object === 'orders')
    return toText(row[object === 'quotations' ? 'quotationNo' : 'orderNo']);
  return `${
    titles[toText(row.orderId)] || toText(row.bankReference) || 'Payment'
  } · ${toText(row.kind)}`;
}
