/** Prototype integration seam: flag changes BEFORE invoking publication.
 * This does not classify scientific impact or authenticate a WFI reviewer.
 * A real publisher must provide trusted manifests, decisions and flag receipt.
 */
export type PublicationManifest = Record<string, string>;
export type Impact = "non_result_changing" | "potentially_result_changing";

export async function publishAfterImpactCheck<T>(opts: {
  previous: PublicationManifest;
  candidate: PublicationManifest;
  impact: Record<string, Impact | undefined>;
  flagToWfi: (changes: Array<{ id: string; impact: Impact | "unknown" }>) => Promise<string>;
  publish: () => Promise<T>;
}): Promise<{ publication: T; flag_receipt: string | null }> {
  const ids = new Set([...Object.keys(opts.previous), ...Object.keys(opts.candidate)]);
  const flagged = [...ids].sort().filter((id) => opts.previous[id] !== opts.candidate[id])
    .filter((id) => opts.impact[id] !== "non_result_changing")
    .map((id) => ({ id, impact: opts.impact[id] ?? "unknown" as const }));
  let receipt: string | null = null;
  if (flagged.length) {
    receipt = await opts.flagToWfi(flagged);
    if (typeof receipt !== "string" || !receipt.trim()) {
      throw new Error("WFI flag acknowledgement is required before publication");
    }
  }
  return { publication: await opts.publish(), flag_receipt: receipt };
}
