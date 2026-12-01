import { expect, it } from "vitest";
import { publishAfterImpactCheck } from "../src/publication-impact.js";

it("flags unknown and potentially result-changing changes before exposure, including removals", async () => {
  const order: string[] = [];
  const result = await publishAfterImpactCheck({
    previous: { unchanged: "a", changed: "old", removed: "old" },
    candidate: { unchanged: "a", changed: "new", added: "new" }, impact: { changed: "potentially_result_changing" },
    flagToWfi: async (changes) => {
      expect(changes).toEqual([{ id: "added", impact: "unknown" }, { id: "changed", impact: "potentially_result_changing" }, { id: "removed", impact: "unknown" }]);
      order.push("flag"); return "synthetic-receipt";
    },
    publish: async () => { order.push("publish"); return "candidate"; },
  });
  expect(order).toEqual(["flag", "publish"]); expect(result.flag_receipt).toBe("synthetic-receipt");
});
it("never exposes the candidate when flagging fails or returns no acknowledgement", async () => {
  for (const flagToWfi of [async () => { throw new Error("notification failed"); }, async () => "  "]) {
    let exposed = false;
    await expect(publishAfterImpactCheck({ previous: { x: "old" }, candidate: { x: "new" }, impact: {}, flagToWfi,
      publish: async () => { exposed = true; }, })).rejects.toThrow();
    expect(exposed).toBe(false);
  }
});
it("allows unchanged or explicitly reviewed non-result-changing edits without a new flag", async () => {
  let flags = 0;
  await publishAfterImpactCheck({ previous: { x: "old", y: "same" }, candidate: { x: "new", y: "same" }, impact: { x: "non_result_changing" },
    flagToWfi: async () => { flags++; return "unused"; }, publish: async () => "candidate" });
  expect(flags).toBe(0);
});
