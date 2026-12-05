/**
 * The archive button's decision (KIT-019 AC2): archiving asks first and sends nothing when the owner
 * cancels; unarchiving needs no confirmation. The callbacks keep this free of the DOM, so it is
 * testable on its own. The confirm itself is window.confirm, required by KIT-019 AC2: an
 * owner-approved exception to .claude/rules/web.md rule 3.
 */
export type ArchiveOutcome = "cancelled" | "sent" | "failed";

export async function archiveWithConfirm(
  archive: boolean,
  confirm: () => boolean,
  send: () => Promise<boolean>,
): Promise<ArchiveOutcome> {
  if (archive && !confirm()) return "cancelled";
  return (await send()) ? "sent" : "failed";
}
