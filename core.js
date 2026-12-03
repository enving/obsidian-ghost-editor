"use strict";
// Lossless transport. Ghost's Lexical data never passes through rendered HTML.
const copy = (x) => JSON.parse(JSON.stringify(x));
const equal = (a, b) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
function canonical(x) {
  if (Array.isArray(x)) return x.map(canonical);
  if (x && typeof x === "object")
    return Object.fromEntries(
      Object.keys(x)
        .sort()
        .map((k) => [k, canonical(x[k])]),
    );
  return x;
}
const META = [
  "slug",
  "visibility",
  "feature_image",
  "feature_image_alt",
  "feature_image_caption",
  "custom_excerpt",
  "meta_title",
  "meta_description",
  "og_image",
  "og_title",
  "og_description",
  "twitter_image",
  "twitter_title",
  "twitter_description",
  "canonical_url",
  "custom_template",
  "codeinjection_head",
  "codeinjection_foot",
  "email_subject",
  "featured",
];
const defaults = {
  image: {
    src: "",
    alt: "",
    caption: "",
    cardWidth: "regular",
    width: null,
    height: null,
    href: "",
    title: "",
  },
  horizontalrule: {},
  button: { buttonText: "Weiterlesen", buttonUrl: "", alignment: "left" },
  bookmark: {
    url: "",
    metadata: {
      title: "",
      description: "",
      publisher: "",
      author: "",
      thumbnail: "",
      icon: "",
    },
    caption: "",
  },
  gallery: { images: [], caption: "" },
  markdown: { markdown: "" },
  html: {
    html: "",
    visibility: {
      web: { nonMember: true, memberSegment: "all" },
      email: { memberSegment: "all" },
    },
  },
  email: { html: "" },
  "call-to-action": {
    layout: "minimal",
    alignment: "left",
    textValue: "",
    showButton: true,
    showDividers: true,
    buttonText: "Weiterlesen",
    buttonUrl: "",
    buttonColor: "#000000",
    buttonTextColor: "#ffffff",
    hasSponsorLabel: false,
    sponsorLabel: "",
    backgroundColor: "grey",
    linkColor: "text",
    imageUrl: "",
    imageWidth: null,
    imageHeight: null,
  },
  callout: { calloutText: "", calloutEmoji: "💡", backgroundColor: "blue" },
  toggle: { heading: "", content: "" },
  audio: {
    src: "",
    title: "",
    duration: 0,
    mimeType: "audio/mpeg",
    thumbnailSrc: "",
  },
  video: {
    src: "",
    caption: "",
    fileName: "",
    mimeType: "video/mp4",
    width: null,
    height: null,
    duration: 0,
    thumbnailSrc: "",
    customThumbnailSrc: "",
    thumbnailWidth: null,
    thumbnailHeight: null,
    cardWidth: "regular",
    loop: false,
  },
  file: { src: "", fileTitle: "", fileCaption: "", fileName: "", fileSize: 0 },
  product: {
    productImageSrc: "",
    productImageWidth: null,
    productImageHeight: null,
    productTitle: "",
    productDescription: "",
    productRatingEnabled: false,
    productStarRating: 5,
    productButtonEnabled: true,
    productButton: "Weiterlesen",
    productUrl: "",
  },
  header: {
    size: "small",
    style: "dark",
    header: "",
    subheader: "",
    buttonEnabled: false,
    buttonUrl: "",
    buttonText: "",
    backgroundImageSrc: "",
    accentColor: "#000000",
    alignment: "center",
    backgroundColor: "#000000",
    textColor: "#ffffff",
    buttonColor: "#ffffff",
    buttonTextColor: "#000000",
    layout: "full",
    swapped: false,
  },
  embed: { url: "", embedType: "", html: "", metadata: {}, caption: "" },
  signup: {
    alignment: "left",
    backgroundColor: "#F0F0F0",
    backgroundImageSrc: "",
    backgroundSize: "cover",
    textColor: "#000000",
    buttonColor: "accent",
    buttonTextColor: "#ffffff",
    buttonText: "Anmelden",
    disclaimer: "",
    header: "",
    layout: "wide",
    subheader: "",
    successMessage: "Bitte das E-Mail-Postfach prüfen.",
    swapped: false,
    labels: [],
  },
  paywall: {},
};
const LABELS = {
  image: "Bild",
  horizontalrule: "Trennlinie",
  button: "Button",
  bookmark: "Lesezeichen",
  gallery: "Galerie",
  markdown: "Markdown",
  html: "HTML",
  email: "Nur im Newsletter",
  "call-to-action": "Call to action",
  callout: "Hinweiskasten",
  gif: "GIF",
  toggle: "Aufklappbarer Abschnitt",
  audio: "Audio",
  video: "Video",
  file: "Datei",
  product: "Produkt",
  header: "Banner",
  embed: "Einbettung",
  signup: "Anmeldung",
  paywall: "Mitgliedergrenze",
};
const ASSETS = new Set([
  "src",
  "feature_image",
  "productImageSrc",
  "backgroundImageSrc",
  "thumbnailSrc",
  "customThumbnailSrc",
  "imageUrl",
  "og_image",
  "twitter_image",
]);
const blockPattern = () =>
  /<!-- ghost:([A-Za-z0-9_-]+) -->\r?\n([\s\S]*?)\r?\n<!-- \/ghost -->/g;
function cardText(node) {
  return "```ghost-card\n" + JSON.stringify(node, null, 2) + "\n```";
}
function parseCard(text) {
  const m = /^```ghost-card\r?\n([\s\S]*?)\r?\n```\s*$/.exec(text.trim());
  if (!m) return null;
  const n = JSON.parse(m[1]);
  if (
    !n ||
    Array.isArray(n) ||
    typeof n.type !== "string" ||
    !Number.isInteger(n.version)
  )
    throw Error("Ungültige Ghost-Karte");
  return n;
}
function inline(n) {
  if ("text" in n) {
    let s = n.text;
    const f = n.format || 0;
    if (f & 16) s = "`" + s + "`";
    if (f & 1) s = "**" + s + "**";
    if (f & 2) s = "*" + s + "*";
    if (f & 4) s = "~~" + s + "~~";
    return s;
  }
  if (n.type === "linebreak") return "  \n";
  const s = (n.children || []).map(inline).join("");
  return ["link", "autolink"].includes(n.type) ? `[${s}](${n.url})` : s;
}
function plain(n) {
  if (n.type === "markdown") return n.markdown;
  if (n.type === "list") {
    const render = (list, depth = 0) =>
      (list.children || [])
        .map((item, i) => {
          const marker =
            list.listType === "number"
              ? String((list.start || 1) + i) + ". "
              : list.listType === "check"
                ? item.checked
                  ? "- [x] "
                  : "- [ ] "
                : "- ";
          const content = (item.children || [])
            .filter((c) => c.type !== "list")
            .map(inline)
            .join("");
          const nested = (item.children || [])
            .filter((c) => c.type === "list")
            .map((c) => render(c, depth + 1))
            .join("\n");
          return (
            "  ".repeat(depth) +
            marker +
            content +
            (nested ? "\n" + nested : "")
          );
        })
        .join("\n");
    return render(n);
  }
  if (n.type === "paragraph") return inline(n);
  if (["heading", "extended-heading"].includes(n.type))
    return "#".repeat(Number(n.tag?.slice(1)) || 2) + " " + inline(n);
  if (["quote", "extended-quote"].includes(n.type))
    return "> " + inline(n).replace(/\n/g, "\n> ");
  return null;
}
function resourceKind(value = "posts") {
  if (!["posts", "pages"].includes(value))
    throw Error("Ungültiger Ghost-Inhaltstyp");
  return value;
}
function importPost(post, resource = "posts") {
  resource = resourceKind(resource);
  const root = JSON.parse(post.lexical).root;
  if (!Array.isArray(root.children)) throw Error("Ghost-Inhalt fehlt");
  const source = { post: copy(post), blocks: {} };
  const chunks = [];
  root.children.forEach((node, i) => {
    const rendered = plain(node);
    const value = rendered === null ? cardText(node) : rendered;
    source.blocks[String(i)] = {
      text: value,
      node: copy(node),
      protected: rendered === null,
    };
    chunks.push(`<!-- ghost:${i} -->\n${value}\n<!-- /ghost -->`);
  });
  source.resource = resource;
  const meta = {
    id: (resource === "pages" ? "page-" : "post-") + post.id,
    type: resource === "pages" ? "page" : "article",
    title: post.title,
    status: "entwurf",
    ghost_id: post.id,
    ghost_slug: post.slug,
    ghost_status: post.status,
    ghost_updated_at: post.updated_at,
    publication_url: new URL(post.url).origin,
    ghost_format: 2,
    ghost_resource: resource,
  };
  for (const field of META) if (field in post) meta[field] = copy(post[field]);
  meta.ghost_tags = (post.tags || []).map((t) => t.name || t.slug);
  meta.ghost_tiers = (post.tiers || []).map((t) => t.id || t.slug);
  return { meta, body: chunks.join("\n\n") + "\n", source };
}
function editorialMeta(meta) {
  const owned = new Set([
    ...META,
    "type",
    "title",
    "status",
    "ghost_id",
    "ghost_slug",
    "ghost_status",
    "ghost_updated_at",
    "publication_url",
    "ghost_format",
    "ghost_resource",
    "ghost_tags",
    "ghost_tiers",
    "ghost_removed_blocks",
  ]);
  return copy(
    Object.fromEntries(Object.entries(meta).filter(([k]) => !owned.has(k))),
  );
}
function documentBlocks(body) {
  return [...body.matchAll(blockPattern())].map((m) => ({
    id: m[1],
    text: m[2],
    start: m.index,
    end: m.index + m[0].length,
    node: parseCard(m[2]),
  }));
}
function replaceBlock(body, id, text) {
  let count = 0;
  const out = body.replace(blockPattern(), (full, key) => {
    if (key !== String(id)) return full;
    count++;
    return `<!-- ghost:${id} -->\n${text}\n<!-- /ghost -->`;
  });
  if (count !== 1)
    throw Error("Karte wurde zwischenzeitlich geändert oder entfernt");
  return out;
}
function safeMarkdown(text, resolve) {
  if (/!\[[^\]]*\]\((?!https?:)[^)]*\)/i.test(text))
    throw Error("Lokale Bilder bitte als Ghost-Bildkarte einfügen.");
  if (/```ghost-card|<!--\s*\/?ghost[:\s>]/.test(text))
    throw Error("Beschädigte Kartenmarkierung");
  return text.replace(/(!?)\[\[([^\]]+)\]\]/g, (_, embed, target) => {
    if (embed) throw Error("Lokale Einbettung bitte als Ghost-Karte einfügen.");
    if (!resolve)
      throw Error("Interner Link ohne öffentliches Ziel: " + target);
    return resolve(target);
  });
}
function compile(meta, body, source, resolve) {
  if (meta.status !== "entwurf" || source.post.status !== "draft")
    throw Error("Nur Ghost-Entwürfe können gespeichert werden.");
  if (
    meta.ghost_id !== source.post.id ||
    meta.ghost_updated_at !== source.post.updated_at ||
    resourceKind(meta.ghost_resource) !== resourceKind(source.resource)
  )
    throw Error("Importbasis stimmt nicht mit der Arbeitsfassung überein.");
  const nodes = [],
    used = new Set();
  let cursor = 0;
  function extra(value) {
    if (value.trim())
      nodes.push({
        type: "markdown",
        version: 1,
        markdown: safeMarkdown(value.trim(), resolve),
      });
  }
  for (const b of documentBlocks(body)) {
    extra(body.slice(cursor, b.start));
    if (used.has(b.id)) throw Error("Doppelte Blockkennung");
    used.add(b.id);
    const original = source.blocks[b.id];
    if (original?.protected && !b.node)
      throw Error(
        "Ursprüngliche Karte darf nicht versehentlich in Text umgewandelt werden.",
      );
    if (b.node) nodes.push(copy(b.node));
    else if (original && b.text === original.text)
      nodes.push(copy(original.node));
    else extra(b.text);
    cursor = b.end;
  }
  extra(body.slice(cursor));
  for (const [id, b] of Object.entries(source.blocks))
    if (
      b.protected &&
      !used.has(id) &&
      !(meta.ghost_removed_blocks || []).includes(id)
    )
      throw Error(
        "Eine ursprüngliche Karte fehlt. Bitte bewusst über „Entfernen“ löschen.",
      );
  if (nodes.filter((n) => n.type === "paywall").length > 1)
    throw Error("Es darf nur eine Mitgliedergrenze geben.");
  const post = {
    id: source.post.id,
    title: meta.title,
    status: "draft",
    updated_at: source.post.updated_at,
  };
  for (const field of META) {
    if (field in meta) post[field] = copy(meta[field]);
    else if (field in source.post) post[field] = copy(source.post[field]);
  }
  post.tags =
    meta.ghost_tags === undefined
      ? (source.post.tags || []).map((t) =>
          t.id ? { id: t.id } : { slug: t.slug },
        )
      : meta.ghost_tags.map((name) => ({ name }));
  post.tiers =
    meta.ghost_tiers === undefined
      ? (source.post.tiers || []).map((t) => ({ id: t.id }))
      : meta.ghost_tiers.map((id) => ({ id }));
  const root = copy(JSON.parse(source.post.lexical));
  root.root.children = nodes;
  post.lexical = JSON.stringify(root);
  return post;
}
function guardRemote(source, remote) {
  if (remote.id !== source.post.id || remote.status !== "draft")
    throw Error("Ghost-Ziel ist kein passender Entwurf.");
  if (
    remote.updated_at !== source.post.updated_at ||
    !equal(JSON.parse(remote.lexical), JSON.parse(source.post.lexical))
  )
    throw Error(
      "Ghost wurde seit dem Einlesen geändert. Beide Fassungen bleiben erhalten.",
    );
}
function newCard(type) {
  const actual = type === "gif" ? "image" : type;
  if (!defaults[actual]) throw Error("Unbekannter Kartentyp");
  return { type: actual, version: 1, ...copy(defaults[actual]) };
}
function localAsset(value) {
  return (
    typeof value === "string" && value !== "" && !/^https?:\/\//i.test(value)
  );
}
async function uploadAssets(post, upload) {
  const out = copy(post),
    memo = new Map();
  const get = async (path, kind) => {
    const key = kind + "|" + path;
    if (!memo.has(key)) memo.set(key, await upload(path, kind));
    return memo.get(key);
  };
  for (const k of ["feature_image", "og_image", "twitter_image"])
    if (localAsset(out[k])) out[k] = (await get(out[k], "images")).url;
  const doc = JSON.parse(out.lexical);
  async function walk(value, nodeType) {
    if (!value || typeof value !== "object") return;
    for (const [k, v] of Object.entries(value)) {
      if (ASSETS.has(k) && localAsset(v)) {
        const kind =
          k === "src"
            ? nodeType === "file"
              ? "files"
              : ["audio", "video"].includes(nodeType)
                ? "media"
                : "images"
            : "images";
        const a = await get(v, kind);
        value[k] = a.url;
        if (k === "src" && a.name && "fileName" in value && !value.fileName)
          value.fileName = a.name;
        if (k === "src" && a.duration) value.duration = a.duration;
        if (k === "src" && a.mimeType && "mimeType" in value)
          value.mimeType = a.mimeType;
        if (k === "src" && a.width) {
          value.width = a.width;
          value.height = a.height;
        }
        if (k === "src" && a.size && nodeType === "file")
          value.fileSize = a.size;
      } else if (v && typeof v === "object") {
        if (Array.isArray(v))
          for (const item of v)
            await walk(item, k === "images" ? "image" : nodeType);
        else await walk(v, nodeType);
      }
    }
  }
  for (const n of doc.root.children) await walk(n, n.type);
  out.lexical = JSON.stringify(doc);
  return out;
}
module.exports = {
  META,
  resourceKind,
  LABELS,
  ASSETS,
  copy,
  equal,
  canonical,
  cardText,
  parseCard,
  plain,
  importPost,
  editorialMeta,
  documentBlocks,
  replaceBlock,
  compile,
  guardRemote,
  newCard,
  uploadAssets,
};
