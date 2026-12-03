"use strict";
const C = require("./core");
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (s) => (input += s));
process.stdin.on("end", () => {
  try {
    const d = JSON.parse(input);
    const resolve = (target) => {
      const [key, label] = target.split("|");
      const m = d.links?.[key.split("#")[0]];
      if (!m?.ghost_slug || (!d.allowDrafts && m.ghost_status !== "published"))
        throw Error("Interner Link hat kein veröffentlichtes Ziel: " + key);
      return `[${label || m.title}](${m.publication_url.replace(/\/$/, "")}/${m.ghost_slug}/${key.includes("#") ? "#" + key.split("#")[1] : ""})`;
    };
    console.log(
      JSON.stringify({
        [C.resourceKind(d.source.resource)]: [
          C.compile(d.meta, d.body, d.source, resolve),
        ],
      }),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
});
