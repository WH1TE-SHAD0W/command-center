import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRawSnippet } from "svelte";
import { render } from "svelte/server";
import { describe, expect, it } from "vitest";
import EmptyCard from "../src/components/ui/EmptyCard.svelte";
import ErrorCard from "../src/components/ui/ErrorCard.svelte";
import HermesLine from "../src/components/ui/HermesLine.svelte";
import Panel from "../src/components/ui/Panel.svelte";
import ProgressBar from "../src/components/ui/ProgressBar.svelte";
import SectionTitle from "../src/components/ui/SectionTitle.svelte";
import StatusPill from "../src/components/ui/StatusPill.svelte";
import TickRing from "../src/components/ui/TickRing.svelte";

const dir = fileURLToPath(new URL("../src/components/ui", import.meta.url));

describe("#133 component kit", () => {
  it("THM-001 AC2: the parts take their colours from theme variables", () => {
    const files = readdirSync(dir);
    expect(files).toHaveLength(8);
    for (const file of files) {
      const text = readFileSync(`${dir}/${file}`, "utf8");
      expect(text, file).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i);
      expect(text, file).not.toContain("@html");
    }
  });

  it("THM-002 AC1: the parts show the words and values they are given", () => {
    const children = createRawSnippet(() => ({ render: () => "<em>synthetic child</em>" }));
    expect(render(Panel, { props: { children } }).body).toContain("synthetic child");
    expect(render(SectionTitle, { props: { title: "Alpha", suffix: "beta" } }).body).toContain("// beta");
    expect(render(StatusPill, { props: { status: "fault", label: "Down" } }).body).toContain('data-status="fault"');
    expect(render(TickRing, { props: { value: 2, label: "Done" } }).body).toContain('stroke-dasharray="100 100"');
    expect(render(ProgressBar, { props: { value: 1, max: 4, label: "Done" } }).body).toContain('max="4"');
    expect(render(ErrorCard, { props: { title: "Oops", message: "<b>x</b>" } }).body).toContain("&lt;b>x");
    expect(render(EmptyCard, { props: { message: "Nothing yet" } }).body).toContain("Nothing yet");
  });

  it("THM-002 AC1: the Hermes line is hidden without a text", () => {
    expect(render(HermesLine, { props: {} }).body).not.toContain("<p");
    expect(render(HermesLine, { props: { text: "Synthetic line" } }).body).toContain("Synthetic line");
  });
});
