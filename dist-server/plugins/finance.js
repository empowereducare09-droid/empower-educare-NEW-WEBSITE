import { createDrizzleFinanceRepository, } from '../finance/financeRepository.js';
async function financePluginImpl(app, options) {
    const repo = options.financeRepository !== undefined
        ? options.financeRepository
        : app.db.orm
            ? createDrizzleFinanceRepository(app.db.orm)
            : null;
    app.decorate('finance', Object.freeze({ repo }));
}
financePluginImpl[Symbol.for('skip-override')] = true;
export const financePlugin = financePluginImpl;
//# sourceMappingURL=finance.js.map