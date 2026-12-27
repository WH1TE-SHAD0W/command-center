import type { RecipeTag } from "../../../api/src/enums/recipe-tag";
import type { HabitScheduleKind } from "../../../api/src/enums/habit-schedule-kind";
import type { RecipeType } from "../../../api/src/enums/recipe-type";
import type { Night } from "../lib/checkins";

/** What every theme supplies (THM-001). Pages and widgets give meaning; the theme gives the rest. */

/** The pages of the app, in navigation order (THM-008 AC3). */
export const NAV_KEYS = [
  "bridge",
  "routines",
  "record",
  "eveningLog",
  "replicator",
  "systems",
  "tasks",
  "starChart",
] as const;
export type NavKey = (typeof NAV_KEYS)[number];

export interface Lexicon {
  /** The ship's intelligence, as the header shows it. */
  agent: string;
  nav: Record<NavKey, string>;
  navLabel: string;
  documentTitle: (page: string) => string;
  footer: (page: string) => string;
  version: (version: string) => string;
  online: string;
  kitchen: {
    title: string;
    subtitle: (dishes: number) => string;
    search: string;
    searchHint: string;
    courseLabel: string;
    allCourses: string;
    courses: Record<`${RecipeType}`, string>;
    tags: Record<`${RecipeTag}`, string>;
    serves: (servings: number) => string;
    empty: string;
    noMatch: string;
    errorTitle: string;
    recipe: {
      back: string;
      overview: string;
      overviewSubtitle: string;
      archived: string;
      variant: (label: string) => string;
      servings: string;
      source: string;
      photo: (index: number, total: number) => string;
      showPhoto: (index: number) => string;
      notFoundTitle: string;
      notFound: string;
      ingredients: string;
      ingredientsSubtitle: string;
      columns: { amount: string; unit: string; name: string; note: string };
      steps: string;
      stepsSubtitle: string;
      actions: string;
      actionsSubtitle: string;
      archive: string;
      unarchive: string;
      archiveConfirm: string;
      actionFailed: string;
    };
  };
  routines: {
    title: string;
    subtitle: string;
    complete: (done: number, total: number) => string;
    empty: string;
    errorTitle: string;
    notDue: string;
    schedule: Record<`${HabitScheduleKind}`, string>;
    counted: (count: number, target: number, unit?: string) => string;
    tick: string;
    untick: string;
    increase: string;
    decrease: string;
    increaseSymbol: string;
    decreaseSymbol: string;
    actionFailed: string;
    integrity: string;
    harvest: string;
    cardsEmpty: string;
    versus: (change: string) => string;
    points: string;
    cardsErrorTitle: string;
  };
  eveningLog: {
    /** The panel's title: tonight's check-in, last night's, or an older one. */
    night: Record<Night, string>;
    submitted: (when: string) => string;
    dayClosed: string;
    /** Stands in for an answer the owner left empty. */
    noAnswer: string;
    empty: string;
    errorTitle: string;
  };
  bridge: {
    /** The accessible name of the ring of module nodes around the centre (THM-005). */
    field: string;
    /** The fixed greeting above the centre (THM-005 AC4). Not a line from Hermes. */
    greeting: string;
    /** The habits widget beside the orb (HAB-018). */
    routines: {
      title: string;
      /** The mark for a habit already done today. */
      done: string;
      /** Shown when no habit is due or done today. */
      empty: string;
    };
  };
  health: {
    ok: string;
    errorTitle: string;
    status: (status: number) => string;
    notOk: string;
    unreachable: string;
  };
}

export interface Glyphs {
  ornament: string;
}

export interface Theme {
  lexicon: Lexicon;
  glyphs: Glyphs;
  /** The frame around every page: an Astro component taking `page: NavKey` and a slot. */
  Shell: (props: any) => any;
  /** The theme's way of writing a moment, shown next to the real date and time. */
  stardate: (date: Date) => string;
}
