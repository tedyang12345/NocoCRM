import { z } from 'zod';
import { JsonObject, PageQuery } from './common.js';

// The trade module's routes (server/routes/trade.ts): the four objects a
// foreign-trade desk works in, addressed by the object's name in the path.
// The bodies carry a whole record whose fields depend on the object, so the
// shape is checked by the module's own definitions (providers/trade/schema.ts)
// rather than by a schema per object here; a call the reader may not make is
// refused before the body is looked at.

export const TradeObject = z.string().meta({
  description:
    'The trade object: `products`, `quotations`, `orders` or `payments`.',
});

export const TradeParams = z.object({ object: TradeObject });

export const TradeRecordParams = z.object({
  object: TradeObject,
  id: z.string().meta({ description: 'The record to change.' }),
});

// The list's query: paging, the desk's search, and the filters its own
// columns answer (a stage, an order's money, a buyer).
export const TradeListQuery = PageQuery.extend({
  search: z
    .string()
    .optional()
    .meta({ description: 'Text matched against the record and its buyer.' }),
  status: z.string().optional().meta({ description: "The record's stage." }),
  companyId: z
    .string()
    .optional()
    .meta({ description: 'Only the records of this buyer.' }),
  orderId: z
    .string()
    .optional()
    .meta({ description: 'Only the payments received against this order.' }),
  ids: z
    .string()
    .optional()
    .meta({ description: 'A comma-separated list of record ids.' }),
});

// What a save sends: the record's own fields, in the object's own terms. A
// field the object does not have is refused, not ignored.
export const TradeInput = JsonObject;

// A record as the API answers it, beside the names of what it points at.
export const TradeRecordSchema = JsonObject.meta({
  description: 'The record, with `names` resolving the records it refers to.',
});

export const TradeListSchema = z.object({
  data: z.array(JsonObject),
  total: z.number().meta({ description: 'Records the query matches.' }),
  page: z.number(),
  pageSize: z.number(),
  names: z
    .record(z.string(), z.string())
    .meta({ description: 'The name of each record referred to, by id.' }),
});

// A field of an object, as a form needs it: its key, its type, whether the
// server writes it and the choices a select offers (option labels are the
// client's, in `crm.trade.options`).
export const TradeFieldSchema = z.object({
  key: z.string(),
  type: z.string(),
  required: z.boolean().optional(),
  readOnly: z.boolean().optional(),
  options: z.array(z.string()).optional(),
  relation: z.string().optional(),
});

export const TradeDefinitionsSchema = z.object({
  objects: z.array(
    z.object({
      object: z
        .string()
        .meta({ description: 'The object as its path names it.' }),
      table: z.string(),
      titleKey: z.string(),
      columns: z.array(z.string()),
      nameField: z.string(),
      statusField: z.string(),
      statuses: z.array(z.string()),
      fields: z.array(TradeFieldSchema),
    }),
  ),
});

export const TradeReferencesSchema = z.record(
  z.string(),
  z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      companyId: z.string().optional(),
    }),
  ),
);

export const TradeCountsSchema = z.record(z.string(), z.number());
