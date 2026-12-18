import {
  defineMigration,
  type MigrationContext,
  type MigrationDefinition,
} from '@nocobase/db';

// Foreign-trade CRM customization: trade fields on companies, contacts and
// opportunities, the foreign-trade stage system, and the follow-up records
// table (crmFollowUps). Saving a follow-up updates its customer and deal
// (server/providers/crm/service.ts).
const migration: MigrationDefinition = defineMigration({
  name: '202612170001_crm_foreign_trade',
  async up({ builder, query }: MigrationContext): Promise<void> {
    await builder.alterCollection('crmCompanies', (c) => {
      c.string('customerLevel', { length: 8 });
      c.string('mainCategory');
      c.string('stage', { length: 32 });
      c.datetimeTz('lastContactAt', { nullable: true });
      c.datetimeTz('nextFollowUpAt', { nullable: true });
      c.string('followUpCycle', { length: 8 });
      c.text('requirementNotes');
    });
    await builder.alterCollection('crmContacts', (c) => {
      c.string('wechat');
    });
    await builder.alterCollection('crmOpportunities', (c) => {
      c.string('tradeTerm', { length: 16 });
      c.string('paymentMethod', { length: 32 });
      c.datetimeTz('lastContactAt', { nullable: true });
      c.datetimeTz('nextFollowUpAt', { nullable: true });
    });
    // The stage system before this migration (contact, qualification,
    // validation, proposal, negotiation, contract, won, lost, paused) maps
    // onto the foreign-trade stages (lead, inquiry, quotation, sampling,
    // negotiation, won, repurchase, lost).
    const map: [string, string][] = [
      ['contact', 'lead'],
      ['qualification', 'inquiry'],
      ['validation', 'quotation'],
      ['proposal', 'sampling'],
      ['contract', 'negotiation'],
      ['paused', 'negotiation'],
    ];
    for (const [from, to] of map)
      await query
        .updateTable('crmOpportunities')
        .set({ stage: to })
        .where('stage', '=', from)
        .execute();
    // A company's stage follows its status where one is known.
    await query
      .updateTable('crmCompanies')
      .set({ stage: 'won' })
      .where('status', '=', 'customer')
      .execute();
    await query
      .updateTable('crmCompanies')
      .set({ stage: 'lost' })
      .where('status', '=', 'churned')
      .execute();
    await query
      .updateTable('crmCompanies')
      .set({ stage: 'lead' })
      .where('stage', 'is', null)
      .execute();
    await builder.createCollection('crmFollowUps', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.primary('id');
      c.string('name');
      c.string('ownerId', { length: 64, nullable: false });
      c.index('ownerId');
      c.string('createdById', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.string('companyId', { length: 36, nullable: false });
      c.index('companyId');
      c.string('contactId', { length: 36 });
      c.index('contactId');
      c.string('opportunityId', { length: 36 });
      c.index('opportunityId');
      c.datetimeTz('followUpAt', { nullable: false });
      c.index('followUpAt');
      c.string('method', { length: 32, nullable: false });
      c.text('content', { nullable: false });
      c.text('feedback');
      c.text('nextPlan');
      c.string('stage', { length: 32 });
      c.datetimeTz('nextFollowUpAt', { nullable: true });
      c.index('nextFollowUpAt');
      c.json('attachments');
    });
  },
  async down({ builder }: MigrationContext): Promise<void> {
    await builder.dropCollection('crmFollowUps');
    await builder.alterCollection('crmCompanies', (c) => {
      c.dropField('requirementNotes');
      c.dropField('followUpCycle');
      c.dropField('nextFollowUpAt');
      c.dropField('lastContactAt');
      c.dropField('stage');
      c.dropField('mainCategory');
      c.dropField('customerLevel');
    });
    await builder.alterCollection('crmContacts', (c) => {
      c.dropField('wechat');
    });
    await builder.alterCollection('crmOpportunities', (c) => {
      c.dropField('nextFollowUpAt');
      c.dropField('lastContactAt');
      c.dropField('paymentMethod');
      c.dropField('tradeTerm');
    });
  },
});

export default migration;
