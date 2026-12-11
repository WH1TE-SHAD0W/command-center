import type { EventAmount, XpEntry } from "../../schema/habits";

/**
 * The points an event earns per stat (HAB-010 AC1). The calculation sits behind this interface so
 * the formula can be replaced after real use without touching the rest of the module. It gets the
 * habit's XP equation and the event's signed value, and returns the amounts to snapshot on the
 * event (HAB-007 AC2). Amounts are decimals; they are rounded only when displayed (HAB-010 AC4).
 */
export interface PointsCalculation {
  amounts(equation: readonly XpEntry[], value: number): EventAmount[];
}

/**
 * For now an event's points for a stat are that stat's weight, times the event's value, and
 * nothing else (HAB-010 AC2). A tick is +1, so it earns the weight; an untick is -1, so it earns
 * the negative weight (HAB-010 AC4). There is no weekly scaling and no fixed points (HAB-010 AC5).
 */
export const weightPoints: PointsCalculation = {
  amounts: (equation, value) =>
    equation.map((entry) => ({ stat: entry.stat, amount: entry.weight * value })),
};

/** The calculation in use. Replace it here to change the formula; nothing else changes (HAB-010 AC1). */
export const pointsCalculation: PointsCalculation = weightPoints;
