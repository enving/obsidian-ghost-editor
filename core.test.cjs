const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("./core");
function fixture() {
  const children = Object.entries(C.LABELS).map(([type]) => C.newCard(type));
  children.push({
    type: "future-node",
    version: 7,
    confidential: { flags: ["unknown", false] },
    text: "Do not flatten",
  });
  return {
    id: "1234567890abcdef12345678",
    title: "Kartentest",
    url: "https://example.test/p/uuid/",
    slug: "kartentest",
    status: "draft",
    updated_at: "2026-12-03T00:00:00Z",
    visibility: "paid",
    feature_image: "https://example.test/image.png",
    feature_image_alt: "Alternativtext",
    feature_image_caption: "Bildunterschrift",
    meta_title: "SEO",
    custom_excerpt: "Kurzbeschreibung",
    tags: [{ id: "a", name: "Thema" }],
    tiers: [{ id: "b" }],
    lexical: JSON.stringify({
      root: { type: "root", version: 1, direction: null, children },
    }),
  };
}
test("all 20 menu entries plus unknown native data survive import/export exactly", () => {
  const p = fixture(),
    d = C.importPost(p),
    out = C.compile(d.meta, d.body, d.source);
  assert.deepEqual(JSON.parse(out.lexical), JSON.parse(p.lexical));
  for (const key of [
    "visibility",
    "feature_image",
    "feature_image_alt",
    "feature_image_caption",
    "meta_title",
    "custom_excerpt",
  ])
    assert.equal(out[key], p[key]);
  assert.deepEqual(out.tiers, [{ id: "b" }]);
  assert.equal(out.status, "draft");
});
test("changing button fields preserves unknown fields, visibility and all other cards", () => {
  const p = fixture();
  let root = JSON.parse(p.lexical);
  root.root.children[2].futureFlag = { scope: "private" };
  root.root.children[2].visibility = { web: { nonMember: false } };
  p.lexical = JSON.stringify(root);
  const d = C.importPost(p),
    blocks = C.documentBlocks(d.body),
    n = blocks[2].node;
  n.buttonText = "Geändert";
  d.body = C.replaceBlock(d.body, blocks[2].id, C.cardText(n));
  const out = JSON.parse(C.compile(d.meta, d.body, d.source).lexical).root
    .children;
  assert.equal(out[2].buttonText, "Geändert");
  assert.deepEqual(out[2].futureFlag, { scope: "private" });
  assert.deepEqual(out[2].visibility, { web: { nonMember: false } });
  assert.deepEqual(out.slice(3), root.root.children.slice(3));
});
test("editing a paragraph preserves protected cards and inline-data when unchanged", () => {
  const p = fixture();
  const root = JSON.parse(p.lexical);
  root.root.children.unshift({
    type: "paragraph",
    version: 1,
    children: [{ type: "text", version: 1, text: "Vorher", format: 0 }],
  });
  p.lexical = JSON.stringify(root);
  const d = C.importPost(p);
  let out = C.compile(d.meta, d.body, d.source);
  assert.deepEqual(JSON.parse(out.lexical), root);
  out = C.compile(d.meta, d.body.replace("Vorher", "Nachher"), d.source);
  assert.equal(JSON.parse(out.lexical).root.children[0].markdown, "Nachher");
  assert.deepEqual(
    JSON.parse(out.lexical).root.children.slice(1),
    root.root.children.slice(1),
  );
});
test("silently missing cards block export; intentional removal is explicit", () => {
  const d = C.importPost(fixture()),
    b = C.documentBlocks(d.body)[2];
  d.body = d.body.slice(0, b.start) + d.body.slice(b.end);
  assert.throws(
    () => C.compile(d.meta, d.body, d.source),
    /ursprüngliche Karte fehlt/,
  );
  d.meta.ghost_removed_blocks = [b.id];
  assert.doesNotThrow(() => C.compile(d.meta, d.body, d.source));
});
test("duplicate markers, damaged fences and duplicate paywalls fail closed", () => {
  const d = C.importPost(fixture());
  assert.throws(
    () =>
      C.compile(
        d.meta,
        d.body + "\n<!-- ghost:0 -->\ntext\n<!-- /ghost -->",
        d.source,
      ),
    /Doppelte/,
  );
  assert.throws(() =>
    C.compile(d.meta, d.body.replace("```ghost-card", "```broken"), d.source),
  );
  const extra =
    "\n<!-- ghost:new-one -->\n" +
    C.cardText(C.newCard("paywall")) +
    "\n<!-- /ghost -->";
  assert.throws(
    () => C.compile(d.meta, d.body + extra, d.source),
    /nur eine Mitgliedergrenze/,
  );
});
test("remote drift and already published posts cannot be overwritten", () => {
  const p = fixture(),
    d = C.importPost(p);
  C.guardRemote(d.source, p);
  assert.throws(
    () => C.guardRemote(d.source, { ...p, updated_at: "later" }),
    /geändert/,
  );
  assert.throws(
    () => C.guardRemote(d.source, { ...p, status: "published" }),
    /Entwurf/,
  );
  assert.throws(() =>
    C.compile({ ...d.meta, status: "published" }, d.body, d.source),
  );
});
test("local images, video, audio, gallery and downloads upload without losing fields", async () => {
  const p = fixture(),
    d = C.importPost(p);
  d.meta.feature_image = "Anlagen/cover.png";
  const nodes = [
    {
      ...C.newCard("image"),
      src: "Anlagen/bild.png",
      alt: "Alt",
      caption: "Caption",
    },
    { ...C.newCard("video"), src: "Anlagen/film.mp4", duration: 2 },
    { ...C.newCard("audio"), src: "Anlagen/ton.mp3", duration: 3 },
    { ...C.newCard("file"), src: "Anlagen/test.zip", fileTitle: "Download" },
    {
      ...C.newCard("gallery"),
      images: [{ src: "Anlagen/bild.png", alt: "Galerie-Alt" }],
    },
  ];
  d.body = nodes
    .map((n, i) => `<!-- ghost:new-${i} -->\n${C.cardText(n)}\n<!-- /ghost -->`)
    .join("\n\n");
  d.meta.ghost_removed_blocks = Object.keys(d.source.blocks);
  const payload = C.compile(d.meta, d.body, d.source),
    calls = [];
  const out = await C.uploadAssets(payload, async (path, kind) => {
    calls.push([path, kind]);
    return {
      url: "https://example.test/" + path,
      size: 12,
      width: 100,
      height: 50,
    };
  });
  const result = JSON.parse(out.lexical).root.children;
  assert.equal(calls.length, 5);
  assert.equal(out.feature_image, "https://example.test/Anlagen/cover.png");
  assert.equal(result[0].caption, "Caption");
  assert.equal(result[1].duration, 2);
  assert.equal(result[2].duration, 3);
  assert.equal(result[3].fileSize, 12);
  assert.equal(result[4].images[0].alt, "Galerie-Alt");
  assert.ok(calls.some((x) => x[1] === "files"));
  assert.ok(calls.some((x) => x[1] === "media"));
  assert.equal(payload.feature_image, "Anlagen/cover.png");
});
test("upload failure aborts instead of silently omitting content", async () => {
  const p = fixture();
  p.feature_image = "local.png";
  await assert.rejects(
    C.uploadAssets(p, async () => {
      throw Error("HTTP500");
    }),
    /HTTP500/,
  );
});
test("unresolved wiki links and local markdown images cannot become broken public content", () => {
  const d = C.importPost(fixture());
  assert.throws(
    () => C.compile(d.meta, d.body + "\n[[Intern]]", d.source),
    /öffentliches Ziel/,
  );
  assert.throws(
    () => C.compile(d.meta, d.body + "\n![[bild.png]]", d.source),
    /Ghost-Karte/,
  );
  assert.throws(
    () => C.compile(d.meta, d.body + "\n![Bild](bild.png)", d.source),
    /Ghost-Bildkarte/,
  );
});

test("custom provenance and ontology fields survive refresh without stale Ghost controls", () => {
  const p = fixture(),
    d = C.importPost(p);
  d.meta.id = "stable-editorial-id";
  d.meta.quellen = ["[[Quellen/beleg]]"];
  d.meta.ontologie_version = "0.2";
  d.meta.eigene_relation = ["[[Begriffe/test]]"];
  d.meta.ghost_removed_blocks = ["2"];
  const extra = C.editorialMeta(d.meta);
  assert.deepEqual(extra, {
    id: "stable-editorial-id",
    quellen: ["[[Quellen/beleg]]"],
    ontologie_version: "0.2",
    eigene_relation: ["[[Begriffe/test]]"],
  });
  const refreshed = {
    ...C.importPost({ ...p, title: "Neuer Ghost-Titel" }).meta,
    ...extra,
  };
  assert.equal(refreshed.title, "Neuer Ghost-Titel");
  assert.equal(refreshed.id, "stable-editorial-id");
  assert.equal(refreshed.ghost_removed_blocks, undefined);
});

test("Pages retain complex HTML, scripts and paid-card visibility byte-exact", () => {
  const p = fixture();
  const publicHtml =
    '<div><iframe sandbox="allow-scripts allow-downloads" srcdoc="&lt;button onclick=&quot;run()&quot;&gt;Öffnen&lt;/button&gt;"></iframe><script>window.test = "ä\\n";</script></div>';
  const protectedHtml =
    '<script>function download(){return new Blob(["# Agentenkarte"]);}</script><button onclick="download()">Datei</button>';
  const visibility = {
    web: { nonMember: false, memberSegment: "status:-free" },
    email: { memberSegment: "status:-free" },
  };
  p.lexical = JSON.stringify({
    root: {
      type: "root",
      version: 1,
      children: [
        { type: "html", version: 1, html: publicHtml },
        { type: "html", version: 1, html: protectedHtml, visibility },
      ],
    },
  });
  const d = C.importPost(p, "pages");
  assert.equal(d.meta.type, "page");
  assert.equal(d.meta.ghost_resource, "pages");
  assert.deepEqual(
    JSON.parse(C.compile(d.meta, d.body, d.source).lexical),
    JSON.parse(p.lexical),
  );
  const blocks = C.documentBlocks(d.body),
    n = blocks[1].node;
  n.html += "\n<!-- bewusste Änderung -->";
  const body = C.replaceBlock(d.body, blocks[1].id, C.cardText(n));
  const out = JSON.parse(C.compile(d.meta, body, d.source).lexical).root
    .children;
  assert.equal(out[0].html, publicHtml);
  assert.equal(out[1].html, protectedHtml + "\n<!-- bewusste Änderung -->");
  assert.deepEqual(out[1].visibility, visibility);
  assert.throws(
    () => C.compile({ ...d.meta, ghost_resource: "posts" }, body, d.source),
    /Importbasis/,
  );
  assert.throws(() => C.resourceKind("../settings"), /Ungültiger/);
  assert.equal(C.resourceKind(), "posts");
});
