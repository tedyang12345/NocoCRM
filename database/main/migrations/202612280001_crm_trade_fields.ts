import {
  defineMigration,
  type MigrationContext,
  type MigrationDefinition,
} from '@nocobase/db';

// The foreign-trade profile, the fields a B2B export business keeps beside
// the standard CRM ones: the buyer's trade profile on the company (the
// region it buys from, the terms it buys on, the credit it was granted), the
// enquiry as it arrived on the lead (its channel, the product asked for, the
// quantity and price it named), the channels and the language a person
// writes in, and the shipment a deal is heading for.
//
// Coded choices, like the rest of the CRM's: the option lists and their
// labels live in the settings (server/providers/crm/schema.ts) and the
// locales, so an administrator can extend them without a migration.
const migration: MigrationDefinition = defineMigration({
  name: '202612280001_crm_trade_fields',
  async up({ builder }: MigrationContext): Promise<void> {
    await builder.alterCollection('crmCompanies', (c) => {
      // The market it buys for, not where it is: a German distributor
      // sourcing for South America is a South American customer.
      c.string('tradeRegion').nullable();
      c.string('customerType').nullable();
      c.string('incoterms').nullable();
      c.string('paymentTerms').nullable();
      c.string('settlementCurrency', { length: 3 }).nullable();
      c.decimal('creditLimit', { precision: 18, scale: 2 }).nullable();
      c.integer('creditDays').nullable();
      c.string('taxId').nullable();
      c.string('portOfDischarge').nullable();
      c.string('language').nullable();
      c.string('timezone').nullable();
      c.text('mainProducts').nullable();
      c.text('tradeNotes').nullable();
    });
    await builder.alterCollection('crmLeads', (c) => {
      c.string('tradeRegion').nullable();
      c.string('inquirySource').nullable();
      c.text('productInterest').nullable();
      c.string('inquiryQty').nullable();
      c.string('targetPrice').nullable();
      c.string('incoterms').nullable();
      c.string('targetMarket').nullable();
    });
    await builder.alterCollection('crmContacts', (c) => {
      c.string('whatsapp').nullable();
      c.string('wechat').nullable();
      c.string('language').nullable();
      c.string('timezone').nullable();
      c.string('decisionRole').nullable();
    });
    await builder.alterCollection('crmOpportunities', (c) => {
      c.string('incoterms').nullable();
      c.string('paymentTerms').nullable();
      c.string('portOfLoading').nullable();
      c.string('portOfDischarge').nullable();
      c.string('shippingMethod').nullable();
      c.string('orderQty').nullable();
      c.string('depositRatio').nullable();
      c.integer('productionLeadTimeDays').nullable();
      c.datetimeTz('expectedShipAt').nullable();
      c.string('sampleStage').nullable();
    });
  },
  async down({ builder }: MigrationContext): Promise<void> {
    await builder.alterCollection('crmOpportunities', (c) => {
      for (const field of [
        'sampleStage',
        'expectedShipAt',
        'productionLeadTimeDays',
        'depositRatio',
        'orderQty',
        'shippingMethod',
        'portOfDischarge',
        'portOfLoading',
        'paymentTerms',
        'incoterms',
      ])
        c.dropField(field);
    });
    await builder.alterCollection('crmContacts', (c) => {
      for (const field of [
        'decisionRole',
        'timezone',
        'language',
        'wechat',
        'whatsapp',
      ])
        c.dropField(field);
    });
    await builder.alterCollection('crmLeads', (c) => {
      for (const field of [
        'targetMarket',
        'incoterms',
        'targetPrice',
        'inquiryQty',
        'productInterest',
        'inquirySource',
        'tradeRegion',
      ])
        c.dropField(field);
    });
    await builder.alterCollection('crmCompanies', (c) => {
      for (const field of [
        'tradeNotes',
        'mainProducts',
        'timezone',
        'language',
        'portOfDischarge',
        'taxId',
        'creditDays',
        'creditLimit',
        'settlementCurrency',
        'paymentTerms',
        'incoterms',
        'customerType',
        'tradeRegion',
      ])
        c.dropField(field);
    });
  },
});

export default migration;
