import { toCents, validAmount } from './money';

export function paymentPlan(lines, amount) {
  if (!validAmount(amount)) return [];
  let remaining = toCents(amount);
  return lines.map((line, index) => ({ line, index, balance: toCents(line.balance) }))
    .filter(({ balance }) => balance > 0)
    .sort((a, b) => a.balance - b.balance || a.index - b.index)
    .flatMap(({ line, balance }) => {
      const applied = Math.min(remaining, balance);
      remaining -= applied;
      return applied > 0 ? [{ id: line.id, description: line.description, amount: applied / 100, balanceAfter: (balance - applied) / 100 }] : [];
    });
}
