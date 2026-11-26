import { FormPage } from '../forms/FormPage';

/** 1-shakl with its off-balance and overdue-debts annexes. */
export const BalancePage = () => <FormPage key="balance" group="balance" />;
/** 2-shakl with the budget payments annex. */
export const IncomePage = () => <FormPage key="income" group="income" />;
/** Profit tax calculation with annexes 1–11. */
export const TaxPage = () => <FormPage key="tax" group="tax" />;
