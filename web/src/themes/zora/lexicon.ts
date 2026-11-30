import type { Lexicon } from "../types";

export const lexicon: Lexicon = {
  agent: "Zora",
  nav: {
    bridge: "Bridge",
    routines: "Routines",
    record: "Captain's Record",
    eveningLog: "Evening Log",
    replicator: "Replicator",
    systems: "Systems",
    tasks: "Tasks",
    starChart: "Star Chart",
  },
  navLabel: "Main",
  documentTitle: (page) => `${page} · command-center`,
  footer: (page) => `Zora command center // ${page}`,
  version: (version) => `Sys.ver ${version}`,
  online: "Online",
  health: {
    ok: "API ok",
    errorTitle: "API error",
    status: (status) => `The API answered with status ${status}.`,
    notOk: "The API reported it is not ok.",
    unreachable: "The API could not be reached.",
  },
};
