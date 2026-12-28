import type { Application } from '@nocobase/app-server/application';
import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import type { Hono } from 'hono';
import { TradeService } from '../providers/trade/service.js';
import { agentReadOptOut, type CrmEnv } from './context.js';
import {
  TradeCountsSchema,
  TradeDefinitionsSchema,
  TradeInput,
  TradeListQuery,
  TradeListSchema,
  TradeParams,
  TradeRecordParams,
  TradeRecordSchema,
  TradeReferencesSchema,
} from './schemas/trade.js';

// The foreign-trade desk's own API, at `/trade`: the product library, the
// quotations offered to a buyer, the orders that follow an accepted one and
// the payments received against them. One route per operation with the
// object in the path — the object's fields differ, and its own definitions
// (providers/trade/schema.ts) name them, so a form is built from the
// definitions rather than from a schema per object here.
//
// Permission is the service's: every call reads or writes as the signed-in
// user on the module's own resource, which refuses a reader whose set holds
// no `crm.trade` view and a caller who may not change the record in hand.
// The guard (context.ts) is installed on these paths because 'trade' is one
// of CRM_PATHS (crm-paths.ts).
export function registerTradeRoutes(
  app: Application,
  router: Hono<CrmEnv>,
): void {
  // The database manager is resolved per request rather than here: the CRM
  // server tests build this router before the application has registered its
  // services, and resolving it at registration would make the router fail to
  // load there (tests/helpers/crm-server.ts).
  const service = () =>
    new TradeService(app.container.resolve(databaseManagerToken));
  const tags = ['Trade'];
  const read = "Returns only what the reader's permission set lets them read.";
  const notFound = apiErrorResponse(
    404,
    'The record does not exist or the reader may not see it.',
  );
  const refused = apiErrorResponse(
    403,
    'The reader may not see trade documents, or may not change this one.',
  );

  // The objects and their fields, so a page builds its lists and forms from
  // the same definitions the server checks a save against.
  router.get(
    '/trade/definitions',
    describeRoute({
      ...agentReadOptOut(
        'The trade module’s own pages read these definitions; no agent command reads trade documents yet.',
      ),
      tags,
      summary: 'Get the trade objects',
      operationId: 'getTradeDefinitions',
      description: `The four objects, their fields, their choices and the columns each list shows. ${read}`,
      responses: {
        '200': dataResponse(
          TradeDefinitionsSchema,
          'The objects and their fields.',
        ),
        ...apiErrorResponses,
        '403': refused,
      },
    }),
    async (c) => c.json({ data: await service().definitions(c.get('actor')) }),
  );

  // The records a form may point at: a buyer, its people, its deals, its
  // earlier quotations and orders, the products and the colleagues.
  router.get(
    '/trade/references',
    describeRoute({
      ...agentReadOptOut(
        'Pickers of the trade module’s forms; an agent reads the CRM’s own records through the crm commands.',
      ),
      tags,
      summary: 'List what a trade record may point at',
      operationId: 'listTradeReferences',
      description: `The companies, contacts, deals, quotations, orders, products and users a form offers. ${read}`,
      responses: {
        '200': dataResponse(TradeReferencesSchema, 'The pickers, by kind.'),
        ...apiErrorResponses,
        '403': refused,
      },
    }),
    async (c) => c.json({ data: await service().references(c.get('actor')) }),
  );

  // How many records each object holds, for the tabs' badges.
  router.get(
    '/trade/counts',
    describeRoute({
      ...agentReadOptOut(
        'The trade module’s own tab badges; an agent reads counts through the crm commands.',
      ),
      tags,
      summary: 'Count the trade records',
      operationId: 'countTradeRecords',
      description: `How many records each object holds. ${read}`,
      responses: {
        '200': dataResponse(TradeCountsSchema, 'A count per object.'),
        ...apiErrorResponses,
        '403': refused,
      },
    }),
    async (c) => c.json({ data: await service().counts(c.get('actor')) }),
  );

  router.get(
    '/trade/:object',
    describeRoute({
      ...agentReadOptOut(
        'The trade lists; an agent reads trade documents through the CRM commands.',
      ),
      tags,
      summary: 'List trade records',
      operationId: 'listTradeRecords',
      description: `A page of the object's records, newest first, with the names of the records they point at. ${read}`,
      responses: {
        '200': dataResponse(TradeListSchema, 'A page of records.'),
        ...apiErrorResponses,
        '403': refused,
      },
    }),
    apiValidator('param', TradeParams),
    apiValidator('query', TradeListQuery),
    async (c) =>
      c.json({
        data: await service().list(
          c.get('actor'),
          c.req.valid('param').object,
          c.req.valid('query'),
        ),
      }),
  );

  router.post(
    '/trade/:object',
    describeRoute({
      ...agentReadOptOut(
        'A trade document is written on its own page; an agent proposes CRM changes as a plan.',
      ),
      tags,
      summary: 'Create a trade record',
      operationId: 'createTradeRecord',
      description:
        'Writes the record from the fields posted, numbering a document and computing its totals server-side.',
      responses: {
        '201': dataResponse(TradeRecordSchema, 'The record as saved.'),
        ...apiErrorResponses,
        '403': refused,
      },
    }),
    apiValidator('param', TradeParams),
    apiValidator('json', TradeInput),
    async (c) =>
      c.json(
        {
          data: await service().save(
            c.get('actor'),
            c.req.valid('param').object,
            c.req.valid('json'),
          ),
        },
        201,
      ),
  );

  router.get(
    '/trade/:object/:id',
    describeRoute({
      ...agentReadOptOut(
        'A trade document is read on its own page; an agent reads trade documents through the CRM commands.',
      ),
      tags,
      summary: 'Get a trade record',
      operationId: 'getTradeRecord',
      description: `The record with its fields, its lines and the names of what it points at. ${read}`,
      responses: {
        '200': dataResponse(TradeRecordSchema, 'The record.'),
        ...apiErrorResponses,
        '404': notFound,
        '403': refused,
      },
    }),
    apiValidator('param', TradeRecordParams),
    async (c) =>
      c.json({
        data: await service().get(
          c.get('actor'),
          c.req.valid('param').object,
          c.req.valid('param').id,
        ),
      }),
  );

  router.patch(
    '/trade/:object/:id',
    describeRoute({
      ...agentReadOptOut(
        'A trade document is changed on its own page; an agent proposes CRM changes as a plan.',
      ),
      tags,
      summary: 'Change a trade record',
      operationId: 'updateTradeRecord',
      description:
        'Rewrites the fields posted over the record; the totals and the running numbers stay the server’s.',
      responses: {
        '200': dataResponse(TradeRecordSchema, 'The record as saved.'),
        ...apiErrorResponses,
        '404': notFound,
        '403': refused,
        '409': apiErrorResponse(
          409,
          'Another change reached the record first, or the record may not be changed.',
        ),
      },
    }),
    apiValidator('param', TradeRecordParams),
    apiValidator('json', TradeInput),
    async (c) =>
      c.json({
        data: await service().save(
          c.get('actor'),
          c.req.valid('param').object,
          c.req.valid('json'),
          c.req.valid('param').id,
        ),
      }),
  );

  router.delete(
    '/trade/:object/:id',
    describeRoute({
      ...agentReadOptOut(
        'A trade document is removed on its own page; an agent proposes CRM changes as a plan.',
      ),
      tags,
      summary: 'Delete a trade record',
      operationId: 'deleteTradeRecord',
      description:
        'Removes the record. An order that has been paid against keeps its payments and is refused.',
      responses: {
        '204': emptyResponse(),
        ...apiErrorResponses,
        '404': notFound,
        '403': refused,
        '409': apiErrorResponse(
          409,
          'The record still has payments against it.',
        ),
      },
    }),
    apiValidator('param', TradeRecordParams),
    async (c) => {
      await service().remove(
        c.get('actor'),
        c.req.valid('param').object,
        c.req.valid('param').id,
      );
      return c.body(null, 204);
    },
  );
}
