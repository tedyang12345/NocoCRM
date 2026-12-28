import {
  defineMigration,
  type MigrationContext,
  type MigrationDefinition,
} from '@nocobase/db';

// The four objects a foreign-trade desk lives in, which the CRM's own
// records point at instead of holding: the product library (what is sold,
// with its customs code, its packing data and its price), the quotation
// (terms offered to one buyer, and the lines it is made of), the order (the
// contract that follows an accepted quotation, with its production, its
// shipment and its money) and the payment (each instalment received against
// an order).
//
// Their own tables rather than the CRM's generic records: they are read and
// written by their own pages and API (server/routes/trade.ts), and a
// quotation's lines live in one JSON column — a document, not a set of
// relations to browse.
//
// Money is a decimal of 18 digits, 2 after the point, with a three-letter
// currency code, as an opportunity's amount is; a weight and a volume keep
// more digits, since a carton's gross weight and a shipment's cubic metres
// are written that way.
const migration: MigrationDefinition = defineMigration({
  name: '202612280002_crm_trade_objects',
  async up({ builder }: MigrationContext): Promise<void> {
    await builder.createCollection('crmProducts', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.primary('id');
      c.string('name', { nullable: false });
      c.string('sku');
      c.unique('sku');
      c.string('category');
      c.string('unit');
      c.string('hsCode');
      c.string('currency', { length: 3 }).nullable();
      c.decimal('fobPrice', { precision: 18, scale: 2 }).nullable();
      c.decimal('cifPrice', { precision: 18, scale: 2 }).nullable();
      c.string('priceUnit');
      c.decimal('moq', { precision: 18, scale: 2 }).nullable();
      c.integer('leadTimeDays').nullable();
      c.decimal('cartonCbm', { precision: 18, scale: 4 }).nullable();
      c.decimal('grossWeight', { precision: 18, scale: 3 }).nullable();
      c.decimal('netWeight', { precision: 18, scale: 3 }).nullable();
      c.integer('cartonQty').nullable();
      c.string('packaging');
      c.string('status', { nullable: false });
      c.text('description');
      c.json('attachments');
      c.string('ownerId', { length: 64, nullable: false });
      c.index('ownerId');
      c.string('createdById', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    await builder.createCollection('crmQuotations', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.primary('id');
      c.string('name', { nullable: false });
      c.string('quotationNo', { nullable: false });
      c.unique('quotationNo');
      c.string('companyId', { length: 36, nullable: false });
      c.index('companyId');
      c.string('contactId', { length: 36 }).nullable();
      c.index('contactId');
      c.string('opportunityId', { length: 36 }).nullable();
      c.index('opportunityId');
      c.string('incoterms', { nullable: false });
      c.string('portOfLoading');
      c.string('portOfDischarge');
      c.string('shippingMethod');
      c.string('currency', { length: 3, nullable: false });
      c.string('paymentTerms');
      c.datetimeTz('validUntil').nullable();
      c.string('deliveryTime');
      c.string('sampleStage');
      c.json('items');
      c.decimal('subtotalAmount', { precision: 18, scale: 2 }).nullable();
      c.decimal('freightAmount', { precision: 18, scale: 2 }).nullable();
      c.decimal('discountAmount', { precision: 18, scale: 2 }).nullable();
      c.decimal('totalAmount', { precision: 18, scale: 2 }).nullable();
      c.string('status', { nullable: false });
      c.string('lostReason');
      c.text('notes');
      c.json('attachments');
      c.string('ownerId', { length: 64, nullable: false });
      c.index('ownerId');
      c.string('createdById', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    await builder.createCollection('crmOrders', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.primary('id');
      c.string('name', { nullable: false });
      c.string('orderNo', { nullable: false });
      c.unique('orderNo');
      c.string('piNo');
      c.string('quotationId', { length: 36 }).nullable();
      c.index('quotationId');
      c.string('companyId', { length: 36, nullable: false });
      c.index('companyId');
      c.string('contactId', { length: 36 }).nullable();
      c.index('contactId');
      c.datetimeTz('contractDate').nullable();
      c.string('incoterms', { nullable: false });
      c.string('portOfLoading');
      c.string('portOfDischarge');
      c.string('shippingMethod');
      c.string('currency', { length: 3, nullable: false });
      c.json('items');
      c.decimal('totalAmount', { precision: 18, scale: 2 }).nullable();
      c.string('depositRatio');
      c.decimal('depositAmount', { precision: 18, scale: 2 }).nullable();
      c.decimal('receivedAmount', { precision: 18, scale: 2 }).nullable();
      c.string('paymentMethod');
      c.string('productionStatus', { nullable: false });
      c.string('shippingStatus', { nullable: false });
      c.string('customsStatus', { nullable: false });
      c.datetimeTz('etd').nullable();
      c.datetimeTz('eta').nullable();
      c.string('vessel');
      c.string('blNo');
      c.string('containerNo');
      c.text('notes');
      c.json('attachments');
      c.string('ownerId', { length: 64, nullable: false });
      c.index('ownerId');
      c.string('createdById', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    await builder.createCollection('crmPayments', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.primary('id');
      c.string('name', { nullable: false });
      c.string('orderId', { length: 36, nullable: false });
      c.index('orderId');
      c.string('companyId', { length: 36 }).nullable();
      c.index('companyId');
      c.string('kind', { nullable: false });
      c.string('method', { nullable: false });
      c.decimal('amount', { precision: 18, scale: 2 }).nullable();
      c.string('currency', { length: 3, nullable: false });
      c.datetimeTz('receivedAt').nullable();
      c.string('bankReference');
      c.string('status', { nullable: false });
      c.text('notes');
      c.json('attachments');
      c.string('ownerId', { length: 64, nullable: false });
      c.index('ownerId');
      c.string('createdById', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }: MigrationContext): Promise<void> {
    for (const table of [
      'crmPayments',
      'crmOrders',
      'crmQuotations',
      'crmProducts',
    ])
      await builder.dropCollection(table);
  },
});

export default migration;
