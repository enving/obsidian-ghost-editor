"use strict";
const {
  Plugin,
  Modal,
  Notice,
  Setting,
  PluginSettingTab,
  EditorSuggest,
  TFile,
  parseYaml,
  stringifyYaml,
  requestUrl,
} = require("obsidian");
const C = require("./core");
const enc = new TextEncoder();
const digest = async (data) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        typeof data === "string" ? enc.encode(data) : data,
      ),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
const LABEL = {
  feature_image: "Titelbild",
  feature_image_alt: "Alternativtext zum Titelbild",
  feature_image_caption: "Titelbild-Beschriftung",
  custom_excerpt: "Kurzbeschreibung",
  ghost_tags: "Ghost-Schlagwörter",
  ghost_tiers: "Mitgliedschaftsstufen",
  meta_title: "SEO-Titel",
  meta_description: "SEO-Beschreibung",
  og_title: "Social-Titel",
  og_description: "Social-Beschreibung",
  twitter_title: "Twitter-Titel",
  twitter_description: "Twitter-Beschreibung",
  width: "Breite",
  height: "Höhe",
  href: "Verlinkung des Bildes",
  src: "Datei / URL",
  alt: "Alternativtext",
  caption: "Bildunterschrift",
  buttonText: "Buttontext",
  buttonUrl: "Zieladresse",
  alignment: "Ausrichtung",
  url: "Adresse",
  metadata: "Vorschaudaten",
  images: "Bilder",
  markdown: "Markdown-Inhalt",
  html: "HTML-Inhalt",
  visibility: "Sichtbarkeit der Karte",
  textValue: "Text",
  showButton: "Button anzeigen",
  showDividers: "Trennlinien anzeigen",
  hasSponsorLabel: "Sponsorhinweis anzeigen",
  sponsorLabel: "Sponsorhinweis",
  calloutText: "Hinweistext",
  calloutEmoji: "Symbol",
  backgroundColor: "Hintergrundfarbe",
  heading: "Überschrift",
  content: "Inhalt",
  title: "Titel",
  duration: "Dauer in Sekunden",
  thumbnailSrc: "Vorschaubild",
  customThumbnailSrc: "Eigenes Vorschaubild",
  fileName: "Dateiname",
  fileSize: "Dateigröße",
  fileTitle: "Downloadtitel",
  fileCaption: "Downloadbeschreibung",
  productImageSrc: "Produktbild",
  productTitle: "Produkttitel",
  productDescription: "Produktbeschreibung",
  productRatingEnabled: "Sternebewertung anzeigen",
  productStarRating: "Sterne",
  productButtonEnabled: "Produktbutton anzeigen",
  productButton: "Buttontext",
  productUrl: "Produktadresse",
  header: "Überschrift",
  subheader: "Unterzeile",
  buttonEnabled: "Button anzeigen",
  backgroundImageSrc: "Hintergrundbild",
  buttonColor: "Buttonfarbe",
  buttonTextColor: "Button-Schriftfarbe",
  textColor: "Textfarbe",
  disclaimer: "Hinweis",
  successMessage: "Bestätigungstext",
  embedType: "Art der Einbettung",
  layout: "Layout",
  cardWidth: "Darstellungsbreite",
};
function split(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
  if (!m) throw Error("Artikel-Eigenschaften fehlen.");
  return {
    meta: parseYaml(m[1]) || {},
    body: raw.slice(m[0].length).replace(/^\n/, ""),
  };
}
function join(meta, body) {
  return (
    "---\n" +
    stringifyYaml(meta).trimEnd() +
    "\n---\n\n" +
    body.trimEnd() +
    "\n"
  );
}
function safeName(s) {
  return String(s)
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")
    .slice(0, 100);
}
function error(e) {
  new Notice(e.message || String(e), 10000);
}
class TextPrompt extends Modal {
  constructor(plugin, title, label, done) {
    super(plugin.app);
    this.heading = title;
    this.label = label;
    this.done = done;
  }
  onOpen() {
    this.contentEl.createEl("h2", { text: this.heading });
    let v = "";
    new Setting(this.contentEl)
      .setName(this.label)
      .addText((t) => t.onChange((x) => (v = x)));
    new Setting(this.contentEl).addButton((b) =>
      b
        .setButtonText("Öffnen")
        .setCta()
        .onClick(() => {
          this.close();
          Promise.resolve(this.done(v)).catch(error);
        }),
    );
  }
}
class Fields extends Modal {
  constructor(
    plugin,
    title,
    value,
    fields,
    save,
    { kind = "card", remove = null } = {},
  ) {
    super(plugin.app);
    this.plugin = plugin;
    this.heading = title;
    this.value = C.copy(value);
    this.fields = fields;
    this.save = save;
    this.kind = kind;
    this.remove = remove;
    this.dirty = false;
  }
  onOpen() {
    this.contentEl.addClass("aos-ghost-form");
    this.render();
  }
  render() {
    const el = this.contentEl;
    el.empty();
    el.createEl("h2", { text: this.heading });
    for (const key of this.fields) {
      if (["type", "version"].includes(key)) continue;
      const v = this.value[key];
      if (key === "images" && Array.isArray(v)) {
        this.gallery(el);
        continue;
      }
      const s = new Setting(el).setName(LABEL[key] || key);
      const changed = (value) => {
        this.value[key] = value;
        this.dirty = true;
      };
      if (typeof v === "boolean")
        s.addToggle((t) => t.setValue(v).onChange(changed));
      else if (v && typeof v === "object")
        s.addTextArea((t) => {
          t.setValue(JSON.stringify(v, null, 2));
          t.inputEl.rows = 4;
          t.onChange((x) => {
            try {
              changed(JSON.parse(x));
              t.inputEl.setCustomValidity("");
            } catch {
              t.inputEl.setCustomValidity("Gültiges JSON erforderlich");
            }
          });
        });
      else if (
        ["visibility", "alignment", "cardWidth", "layout"].includes(key) &&
        typeof v === "string"
      ) {
        const opts =
          key === "visibility"
            ? ["public", "members", "paid"]
            : key === "alignment"
              ? ["left", "center"]
              : key === "cardWidth"
                ? ["regular", "wide", "full"]
                : ["minimal", "wide", "full", "split"];
        s.addDropdown((t) => {
          for (const x of new Set([v, ...opts])) t.addOption(x, x);
          t.setValue(v);
          t.onChange(changed);
        });
      } else if (typeof v === "number")
        s.addText((t) => {
          t.setValue(String(v));
          t.inputEl.type = "number";
          t.onChange((x) => changed(Number(x)));
        });
      else if (
        /html|markdown|content|textValue|description|caption|subheader|disclaimer/i.test(
          key,
        ) ||
        String(v || "").length > 180
      )
        s.addTextArea((t) => {
          t.setValue(v == null ? "" : String(v));
          t.inputEl.rows = 3;
          t.onChange(changed);
        });
      else
        s.addText((t) =>
          t.setValue(v == null ? "" : String(v)).onChange(changed),
        );
      if (C.ASSETS.has(key))
        s.addExtraButton((b) =>
          b
            .setIcon("folder-open")
            .setTooltip("Datei aus diesem Vault auswählen")
            .onClick(() =>
              this.plugin.chooseAsset((path) => {
                changed(path);
                this.render();
              }),
            ),
        );
    }
    if (this.kind === "card") {
      const details = el.createEl("details");
      details.createEl("summary", { text: "Alle Kartendaten" });
      const raw = details.createEl("textarea");
      raw.value = JSON.stringify(this.value, null, 2);
      raw.rows = 8;
      raw.addEventListener("change", () => {
        try {
          const n = JSON.parse(raw.value);
          if (n.type !== this.value.type || n.version !== this.value.version)
            throw Error("Kartenart und Version müssen erhalten bleiben.");
          this.value = n;
          this.dirty = true;
          raw.setCustomValidity("");
        } catch (e) {
          raw.setCustomValidity(e.message);
        }
      });
    }
    const controls = new Setting(el);
    if (this.remove)
      controls.addButton((b) =>
        b
          .setButtonText("Karte entfernen")
          .setWarning()
          .onClick(() => {
            this.close();
            Promise.resolve(this.remove()).catch(error);
          }),
      );
    controls.addButton((b) =>
      b.setButtonText("Abbrechen").onClick(() => this.close()),
    );
    controls.addButton((b) =>
      b
        .setButtonText("Lokal speichern")
        .setCta()
        .onClick(async () => {
          if (
            [...el.querySelectorAll("input,textarea")].some(
              (x) => !x.reportValidity(),
            )
          )
            return;
          try {
            await this.save(this.value);
            this.close();
            new Notice("Lokal gespeichert.");
          } catch (e) {
            error(e);
          }
        }),
    );
  }
  gallery(el) {
    el.createEl("h3", { text: "Galeriebilder" });
    this.value.images.forEach((img, i) => {
      const row = el.createDiv({ cls: "aos-ghost-gallery-edit" });
      new Setting(row)
        .setName("Bild " + (i + 1))
        .addText((t) =>
          t.setValue(img.src || "").onChange((v) => {
            img.src = v;
            this.dirty = true;
          }),
        )
        .addExtraButton((b) =>
          b
            .setIcon("trash")
            .setTooltip("Bild entfernen")
            .onClick(() => {
              this.value.images.splice(i, 1);
              this.dirty = true;
              this.render();
            }),
        );
      for (const key of ["alt", "caption"])
        new Setting(row).setName(LABEL[key]).addText((t) =>
          t.setValue(img[key] || "").onChange((v) => {
            img[key] = v;
            this.dirty = true;
          }),
        );
    });
    new Setting(el).addButton((b) =>
      b.setButtonText("Bild hinzufügen").onClick(() =>
        this.plugin.chooseAsset(async (path) => {
          const dimensions = await this.plugin.dimensions(path);
          this.value.images.push({
            src: path,
            ...dimensions,
            fileName: path.split("/").pop(),
            alt: "",
            caption: "",
            row: 0,
          });
          this.dirty = true;
          this.render();
        }),
      ),
    );
  }
}
class AssetPicker extends Modal {
  constructor(plugin, done) {
    super(plugin.app);
    this.plugin = plugin;
    this.done = done;
  }
  onOpen() {
    const el = this.contentEl;
    el.createEl("h2", { text: "Datei auswählen" });
    const q = el.createEl("input", {
      type: "search",
      placeholder: "Im Vault suchen …",
    });
    const list = el.createDiv({ cls: "aos-ghost-assets" });
    const render = () => {
      list.empty();
      for (const f of this.app.vault
        .getFiles()
        .filter(
          (f) =>
            !f.path.startsWith(".") &&
            /\.(png|jpe?g|gif|webp|svg|mp4|webm|ogv|mp3|wav|ogg|pdf|zip|txt|bpmn)$/i.test(
              f.path,
            ) &&
            f.path.toLowerCase().includes(q.value.toLowerCase()),
        )
        .slice(0, 80)) {
        const b = list.createEl("button", { text: f.path });
        b.onclick = () => {
          this.close();
          Promise.resolve(this.done(f.path)).catch(error);
        };
      }
    };
    q.oninput = render;
    render();
    const upload = el.createEl("input", { type: "file" });
    upload.onchange = async () => {
      try {
        const file = upload.files[0];
        if (!file) return;
        const path = "Anlagen/" + Date.now() + "-" + safeName(file.name);
        await this.plugin.ensure("Anlagen");
        await this.app.vault.createBinary(path, await file.arrayBuffer());
        this.close();
        await this.done(path);
      } catch (e) {
        error(e);
      }
    };
  }
}
class Settings extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const el = this.containerEl;
    el.empty();
    el.createEl("h2", { text: "Ghost-Redaktion" });
    new Setting(el).setName("Ghost-Adresse").addText((t) =>
      t.setValue(this.plugin.settings.url).onChange(async (v) => {
        this.plugin.settings.url = v.trim();
        await this.plugin.saveData(this.plugin.settings);
      }),
    );
    new Setting(el)
      .setName("Integrationsschlüssel")
      .setDesc("Wird im geräteeigenen Obsidian-Schlüsselbund gespeichert.")
      .addText((t) => {
        t.inputEl.type = "password";
        t.inputEl.autocomplete = "off";
        t.onChange((v) => {
          this.app.secretStorage.setSecret(
            this.plugin.settings.secretName,
            v.trim(),
          );
        });
      });
    el.createEl("p", {
      text: "Es werden ausschließlich Entwürfe gespeichert. Keine Veröffentlichung und kein Newsletter-Versand.",
    });
  }
}
class Slash extends EditorSuggest {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
  }
  onTrigger(cursor, editor, file) {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (fm?.ghost_format !== 2) return null;
    const m = /(?:^|\s)\/(\w*)$/.exec(
      editor.getLine(cursor.line).slice(0, cursor.ch),
    );
    return m
      ? {
          start: { line: cursor.line, ch: cursor.ch - m[1].length - 1 },
          end: cursor,
          query: m[1],
        }
      : null;
  }
  getSuggestions(ctx) {
    return Object.entries(C.LABELS).filter(([k, v]) =>
      (k + " " + v).toLowerCase().includes(ctx.query.toLowerCase()),
    );
  }
  renderSuggestion([key, label], el) {
    el.createDiv({ text: label });
  }
  selectSuggestion([type]) {
    const ctx = this.context;
    if (!ctx) return;
    const editor = ctx.editor;
    const file = this.app.workspace.getActiveFile();
    const before = editor.getValue();
    new Fields(
      this.plugin,
      C.LABELS[type],
      C.newCard(type),
      Object.keys(C.newCard(type)),
      async (node) => {
        if (editor.getValue() !== before)
          throw Error("Der Artikel wurde während der Karteneingabe geändert.");
        const id = "new-" + crypto.randomUUID();
        editor.replaceRange(
          `<!-- ghost:${id} -->\n${C.cardText(node)}\n<!-- /ghost -->\n`,
          ctx.start,
          ctx.end,
        );
        editor.focus();
      },
    ).open();
    this.close();
  }
}
module.exports = class GhostEditor extends Plugin {
  async onload() {
    this.settings = {
      url: "",
      secretName: "aos-ghost-admin",
      ...((await this.loadData()) || {}),
    };
    this.busy = new Set();
    this.addSettingTab(new Settings(this.app, this));
    this.registerEditorSuggest(new Slash(this));
    this.addCommand({
      id: "new-draft",
      name: "Neuen Ghost-Entwurf anlegen",
      callback: () =>
        new TextPrompt(this, "Neuer Artikel", "Titel", async (title) => {
          if (!title.trim()) throw Error("Bitte einen Titel eingeben.");
          const root = {
            type: "root",
            version: 1,
            direction: null,
            format: "",
            indent: 0,
            children: [{ type: "markdown", version: 1, markdown: "" }],
          };
          const result = await this.api("POST", "/posts/", {
            posts: [
              {
                title: title.trim(),
                status: "draft",
                lexical: JSON.stringify({ root }),
              },
            ],
          });
          await this.pull(result.posts[0].id);
        }).open(),
    });
    this.addCommand({
      id: "pull",
      name: "Ghost-Entwurf einlesen",
      callback: () =>
        new TextPrompt(
          this,
          "Ghost-Entwurf einlesen",
          "Post-ID oder Ghost-Editor-Adresse",
          (x) => this.pull(x),
        ).open(),
    });
    this.addCommand({
      id: "pull-page",
      name: "Ghost-Seite einlesen",
      callback: () =>
        new TextPrompt(
          this,
          "Ghost-Seite einlesen",
          "Page-ID oder Ghost-Editor-Adresse",
          (x) => this.pull(x, "pages"),
        ).open(),
    });
    this.addCommand({
      id: "save",
      name: "Als Ghost-Entwurf speichern",
      callback: () => this.saveActive().catch(error),
    });
    this.addCommand({
      id: "properties",
      name: "Titelbild und Post-Einstellungen",
      callback: () => this.properties().catch(error),
    });
    this.addCommand({
      id: "card",
      name: "Ghost-Karte einfügen",
      callback: () => this.pickCard(),
    });
    this.addCommand({
      id: "preview",
      name: "Ghost-Vorschau öffnen",
      callback: () => {
        const f = this.app.workspace.getActiveFile();
        const m = f && this.app.metadataCache.getFileCache(f)?.frontmatter;
        if (m?.ghost_id)
          window.open(
            this.settings.url.replace(/\/$/, "") +
              "/ghost/#/editor/" +
              (m.ghost_resource === "pages" ? "page/" : "post/") +
              m.ghost_id,
          );
      },
    });
    this.addRibbonIcon("file-pen-line", "Ghost-Redaktion", () =>
      this.properties().catch(error),
    );
    this.registerMarkdownCodeBlockProcessor("ghost-card", (source, el, ctx) => {
      try {
        const n = JSON.parse(source);
        this.renderCard(n, el, ctx);
      } catch (e) {
        el.createEl("p", {
          text: "Ghost-Karte konnte nicht gelesen werden: " + e.message,
        });
      }
    });
  }
  async ensure(path) {
    let part = "";
    for (const s of path.split("/")) {
      part = part ? part + "/" + s : s;
      if (!(await this.app.vault.adapter.exists(part)))
        await this.app.vault.adapter.mkdir(part);
    }
  }
  async read(file) {
    const view = this.app.workspace.activeLeaf?.view;
    if (
      view?.file?.path === file.path &&
      view.getMode?.() === "source" &&
      typeof view.save === "function"
    )
      await view.save();
    const raw = await this.app.vault.read(file);
    return { raw, ...split(raw) };
  }
  async source(meta) {
    if (!/^[a-f0-9]{24}$/i.test(meta.ghost_id || ""))
      throw Error("Ghost-ID fehlt.");
    return JSON.parse(
      await this.app.vault.adapter.read(
        ".redaktion/ghost/" + meta.ghost_id + ".json",
      ),
    );
  }
  async store(file, doc) {
    await this.app.vault.process(file, (current) => {
      if (current !== doc.raw)
        throw Error("Datei wurde zwischenzeitlich geändert.");
      return join(doc.meta, doc.body);
    });
  }
  async headers() {
    const key =
      this.runtimeKey ||
      this.app.secretStorage.getSecret(this.settings.secretName);
    if (!key)
      throw Error(
        "Bitte den Integrationsschlüssel in den Plugin-Einstellungen hinterlegen.",
      );
    const [id, secret] = key.split(":");
    if (!id || !secret || secret.length % 2 || !/^[a-f0-9]+$/i.test(secret))
      throw Error("Integrationsschlüssel hat ein ungültiges Format.");
    const base = (x) =>
      btoa(String.fromCharCode(...enc.encode(JSON.stringify(x))))
        .replace(/=/g, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_");
    const now = Math.floor(Date.now() / 1000),
      head = base({ alg: "HS256", typ: "JWT", kid: id }),
      body = base({ iat: now, exp: now + 300, aud: "/admin/" }),
      data = head + "." + body;
    const bytes = Uint8Array.from(secret.match(/../g), (x) => parseInt(x, 16));
    const k = await crypto.subtle.importKey(
      "raw",
      bytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = new Uint8Array(
      await crypto.subtle.sign("HMAC", k, enc.encode(data)),
    );
    return {
      Authorization:
        "Ghost " +
        data +
        "." +
        btoa(String.fromCharCode(...sig))
          .replace(/=/g, "")
          .replace(/\+/g, "-")
          .replace(/\//g, "_"),
      "Accept-Version": "v6.0",
    };
  }
  async api(method, route, body) {
    const url = this.settings.url.replace(/\/$/, "");
    if (!/^https?:\/\//i.test(url)) throw Error("Ghost-Adresse fehlt.");
    const r = await requestUrl({
      url: url + "/ghost/api/admin" + route,
      method,
      headers: {
        ...(await this.headers()),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      throw: false,
    });
    if (r.status >= 400)
      throw Error("Ghost-Anfrage fehlgeschlagen (HTTP " + r.status + ").");
    return r.json;
  }
  async get(id, resource = "posts") {
    resource = C.resourceKind(resource);
    return (
      await this.api(
        "GET",
        "/" + resource + "/" + id + "/?formats=lexical,html&include=tags,tiers",
      )
    )[resource][0];
  }
  async commitImported(
    file,
    post,
    extra = {},
    expectedRaw = null,
    resource = "posts",
  ) {
    const d = C.importPost(post, resource);
    d.meta = { ...d.meta, ...extra };
    const raw = join(d.meta, d.body);
    await this.ensure(".redaktion/ghost");
    const sourcePath = ".redaktion/ghost/" + post.id + ".json";
    const oldSource = (await this.app.vault.adapter.exists(sourcePath))
      ? await this.app.vault.adapter.read(sourcePath)
      : null;
    if (file) {
      await this.ensure(".redaktion/backups");
      const backup = ".redaktion/backups/" + post.id + "-" + Date.now();
      await this.app.vault.adapter.write(
        backup + ".md",
        expectedRaw ?? (await this.app.vault.read(file)),
      );
      if (oldSource)
        await this.app.vault.adapter.write(backup + ".json", oldSource);
    }
    if (file) {
      await this.app.vault.process(file, (current) => {
        if (expectedRaw !== null && current !== expectedRaw)
          throw Error("Lokale Datei wurde während des Abgleichs geändert.");
        return raw;
      });
    } else {
      const folder = resource === "pages" ? "Seiten" : "Artikel";
      await this.ensure(folder);
      file = await this.app.vault.create(
        folder + "/" + safeName(post.title) + "-" + post.id.slice(-6) + ".md",
        raw,
      );
    }
    await this.app.vault.adapter.write(
      sourcePath,
      JSON.stringify({ ...d.source, noteHash: await digest(raw) }, null, 2),
    );
    return file;
  }
  async pull(value, resource) {
    resource = C.resourceKind(
      resource || (/\/editor\/page\//.test(value) ? "pages" : "posts"),
    );
    const id = String(value).match(/[a-f0-9]{24}/i)?.[0];
    if (!id)
      throw Error("Bitte eine Post-ID oder Ghost-Editor-Adresse angeben.");
    if (this.busy.has(id)) throw Error("Abgleich läuft bereits.");
    this.busy.add(id);
    try {
      const post = await this.get(id, resource);
      const existing = this.app.vault
        .getMarkdownFiles()
        .find(
          (f) =>
            this.app.metadataCache.getFileCache(f)?.frontmatter?.ghost_id ===
            id,
        );
      let extra = {},
        expectedRaw = null;
      if (existing) {
        const doc = await this.read(existing);
        const src = await this.source(doc.meta);
        expectedRaw = doc.raw;
        if (!src.noteHash || (await digest(doc.raw)) !== src.noteHash) {
          await this.ensure(".redaktion/conflicts");
          await this.app.vault.adapter.write(
            ".redaktion/conflicts/" + id + "-" + Date.now() + ".json",
            JSON.stringify(post, null, 2),
          );
          throw Error(
            "Lokale Änderungen bleiben erhalten. Ghost-Fassung separat als Konflikt gesichert.",
          );
        }
        extra = C.editorialMeta(doc.meta);
      }
      const f = await this.commitImported(
        existing,
        post,
        extra,
        expectedRaw,
        resource,
      );
      void this.app.workspace.getLeaf().openFile(f);
      new Notice("Ghost-Entwurf vollständig eingelesen.");
      return f.path;
    } finally {
      this.busy.delete(id);
    }
  }
  async saveActive() {
    const f = this.app.workspace.getActiveFile();
    if (!f) throw Error("Bitte einen Artikel öffnen.");
    return this.save(f);
  }
  resolveLink(target, from) {
    const [dest, label] = target.split("|"),
      file = this.app.metadataCache.getFirstLinkpathDest(
        dest.split("#")[0],
        from.path,
      ),
      m = file && this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!m?.ghost_slug || m.ghost_status !== "published" || !m.publication_url)
      throw Error("Interner Link hat noch kein öffentliches Ziel: " + dest);
    return `[${label || m.title}](${m.publication_url.replace(/\/$/, "")}/${m.ghost_slug}/${dest.includes("#") ? "#" + dest.split("#")[1] : ""})`;
  }
  async save(file) {
    const doc = await this.read(file);
    if (doc.meta.ghost_format !== 2)
      throw Error(
        "Diesen Artikel zuerst auf das verlustfreie Format umstellen.",
      );
    const id = doc.meta.ghost_id;
    if (this.busy.has(id)) throw Error("Abgleich läuft bereits.");
    this.busy.add(id);
    try {
      const src = await this.source(doc.meta);
      const resource = C.resourceKind(src.resource);
      C.guardRemote(src, await this.get(id, resource));
      const payload = C.compile(doc.meta, doc.body, src, (x) =>
        this.resolveLink(x, file),
      );
      const uploads = [];
      const uploaded = await C.uploadAssets(payload, async (path, kind) => {
        const u = await this.upload(path, kind, file);
        uploads.push({ path, url: u.url });
        return u;
      });
      if ((await this.app.vault.read(file)) !== doc.raw)
        throw Error(
          "Artikel wurde während des Uploads geändert. Ghost wurde nicht überschrieben.",
        );
      C.guardRemote(src, await this.get(id, resource));
      await this.api(
        "PUT",
        "/" + resource + "/" + id + "/?save_revision=true",
        {
          [resource]: [uploaded],
        },
      );
      const saved = await this.get(id, resource);
      if (
        !C.equal(JSON.parse(saved.lexical), JSON.parse(uploaded.lexical)) ||
        saved.status !== "draft" ||
        C.META.some(
          (k) => k in uploaded && !C.equal(saved[k] ?? "", uploaded[k] ?? ""),
        )
      )
        throw Error(
          "Ghost-Rücklese weicht ab. Lokale Fassung bleibt unverändert.",
        );
      await this.ensure(".redaktion/backups");
      await this.app.vault.adapter.write(
        ".redaktion/backups/" + id + "-" + Date.now() + ".md",
        doc.raw,
      );
      if ((await this.app.vault.read(file)) !== doc.raw)
        throw Error(
          "Ghost gespeichert, neue lokale Änderung erhalten. Vor nächstem Abgleich Konflikt klären.",
        );
      const extra = C.editorialMeta(doc.meta);
      await this.commitImported(file, saved, extra, doc.raw, resource);
      new Notice("Entwurf gespeichert. Alle Karten zurückgelesen.");
      return {
        id,
        status: saved.status,
        cards: JSON.parse(saved.lexical).root.children.length,
      };
    } finally {
      this.busy.delete(id);
    }
  }
  async dimensions(path) {
    try {
      const f =
        this.app.metadataCache.getFirstLinkpathDest(path, "") ||
        this.app.vault.getFileByPath(path);
      if (!f) return {};
      const b = await this.app.vault.readBinary(f);
      const image = await createImageBitmap(new Blob([b]));
      const size = { width: image.width, height: image.height };
      image.close();
      return size;
    } catch {
      return {};
    }
  }
  async mediaMetadata(data, mime) {
    return new Promise((resolve, reject) => {
      const media = document.createElement(
        mime.startsWith("video/") ? "video" : "audio",
      );
      const url = URL.createObjectURL(new Blob([data], { type: mime }));
      const done = (value, err) => {
        clearTimeout(timer);
        media.removeAttribute("src");
        URL.revokeObjectURL(url);
        err ? reject(err) : resolve(value);
      };
      const timer = setTimeout(
        () =>
          done(null, Error("Medienmetadaten konnten nicht gelesen werden.")),
        7000,
      );
      media.preload = "metadata";
      media.onloadedmetadata = () =>
        done({
          duration: Number.isFinite(media.duration) ? media.duration : 0,
          ...(mime.startsWith("video/")
            ? { width: media.videoWidth, height: media.videoHeight }
            : {}),
        });
      media.onerror = () =>
        done(null, Error("Audio-/Videodatei konnte nicht gelesen werden."));
      media.src = url;
    });
  }
  async upload(path, kind, from) {
    const file =
      this.app.metadataCache.getFirstLinkpathDest(path, from.path) ||
      this.app.vault.getFileByPath(path);
    if (!(file instanceof TFile)) throw Error("Datei nicht gefunden: " + path);
    const data = await this.app.vault.readBinary(file);
    const hash = await digest(data);
    await this.ensure(".redaktion");
    let cache = {};
    try {
      cache = JSON.parse(
        await this.app.vault.adapter.read(".redaktion/uploads.json"),
      );
    } catch {}
    const key = this.settings.url + "|" + kind + "|" + file.path + "|" + hash;
    if (cache[key]) return cache[key];
    const ext = file.extension.toLowerCase(),
      mime =
        {
          png: "image/png",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          gif: "image/gif",
          webp: "image/webp",
          svg: "image/svg+xml",
          mp4: "video/mp4",
          webm: "video/webm",
          ogv: "video/ogg",
          mp3: "audio/mpeg",
          wav: "audio/wav",
          ogg: "audio/ogg",
          pdf: "application/pdf",
          zip: "application/zip",
          txt: "text/plain",
        }[ext] || "application/octet-stream";
    const boundary = "----aos" + crypto.randomUUID();
    const blob = new Blob([
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name.replace(/["\r\n]/g, "_")}"\r\nContent-Type: ${mime}\r\n\r\n`,
      data,
      `\r\n--${boundary}--\r\n`,
    ]);
    const r = await requestUrl({
      url:
        this.settings.url.replace(/\/$/, "") +
        "/ghost/api/admin/" +
        kind +
        "/upload/",
      method: "POST",
      headers: {
        ...(await this.headers()),
        "Content-Type": "multipart/form-data; boundary=" + boundary,
      },
      body: await blob.arrayBuffer(),
      throw: false,
    });
    if (r.status >= 400)
      throw Error(
        "Upload von " +
          file.name +
          " fehlgeschlagen (HTTP " +
          r.status +
          "). Der Artikel wurde nicht gespeichert.",
      );
    const result = {
      url: r.json[kind][0].url,
      name: file.name,
      mimeType: mime,
      size: data.byteLength,
      ...(kind === "media" ? await this.mediaMetadata(data, mime) : {}),
      ...(kind === "images" ? await this.dimensions(file.path) : {}),
    };
    cache[key] = result;
    await this.app.vault.adapter.write(
      ".redaktion/uploads.json",
      JSON.stringify(cache),
    );
    return result;
  }
  async properties() {
    const file = this.app.workspace.getActiveFile();
    if (!file) throw Error("Bitte einen Artikel öffnen.");
    const doc = await this.read(file);
    if (doc.meta.ghost_format !== 2)
      throw Error("Bitte einen Artikel im neuen Ghost-Format öffnen.");
    new Fields(
      this,
      "Titelbild und Post-Einstellungen",
      doc.meta,
      [
        "title",
        "feature_image",
        "feature_image_alt",
        "feature_image_caption",
        "custom_excerpt",
        "visibility",
        "ghost_tags",
        "ghost_tiers",
        "meta_title",
        "meta_description",
        "og_title",
        "og_description",
        "twitter_title",
        "twitter_description",
      ],
      async (m) => {
        doc.meta = m;
        await this.store(file, doc);
      },
      { kind: "post" },
    ).open();
  }
  chooseAsset(done) {
    new AssetPicker(this, done).open();
  }
  async pickCard() {
    const plugin = this;
    const file = this.app.workspace.getActiveFile(),
      editor = this.app.workspace.activeEditor?.editor;
    if (!file || !editor)
      return error(Error("Bitte einen Artikel im Bearbeitungsmodus öffnen."));
    const doc = await this.read(file);
    if (doc.meta.ghost_format !== 2)
      return error(Error("Bitte einen eingelesenen Ghost-Artikel öffnen."));
    new (class extends Modal {
      onOpen() {
        this.contentEl.createEl("h2", { text: "Ghost-Karte einfügen" });
        for (const [type, label] of Object.entries(C.LABELS)) {
          const b = this.contentEl.createEl("button", { text: label });
          b.onclick = () => {
            this.close();
            const n = C.newCard(type);
            new Fields(plugin, label, n, Object.keys(n), async (value) => {
              const id = "new-" + crypto.randomUUID();
              editor.replaceSelection(
                `\n<!-- ghost:${id} -->\n${C.cardText(value)}\n<!-- /ghost -->\n`,
              );
            }).open();
          };
        }
      }
    })(this.app).open();
  }
  async editCard(file, id, expected) {
    const doc = await this.read(file);
    const block = C.documentBlocks(doc.body).find((b) => b.id === id);
    if (!block?.node || !C.equal(block.node, expected))
      throw Error("Karte wurde zwischenzeitlich geändert.");
    new Fields(
      this,
      C.LABELS[block.node.type] || block.node.type,
      block.node,
      Object.keys(block.node),
      async (n) => {
        doc.body = C.replaceBlock(doc.body, id, C.cardText(n));
        await this.store(file, doc);
      },
      {
        remove: async () => {
          doc.meta.ghost_removed_blocks = [
            ...(doc.meta.ghost_removed_blocks || []),
            id,
          ];
          doc.body = doc.body.slice(0, block.start) + doc.body.slice(block.end);
          await this.store(file, doc);
        },
      },
    ).open();
  }
  mediaUrl(path, from) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    const f =
      this.app.metadataCache.getFirstLinkpathDest(path, from) ||
      this.app.vault.getFileByPath(path);
    return f ? this.app.vault.getResourcePath(f) : "";
  }
  renderCard(node, el, ctx) {
    el.addClass("aos-ghost-card");
    el.createDiv({
      cls: "aos-ghost-kind",
      text: C.LABELS[node.type] || node.type,
    });
    const file = this.app.vault.getFileByPath(ctx.sourcePath);
    const title =
      node.productTitle ||
      node.heading ||
      node.header ||
      node.buttonText ||
      node.fileTitle ||
      node.title ||
      node.metadata?.title;
    const value =
      node.calloutText ||
      node.textValue ||
      node.productDescription ||
      node.subheader ||
      node.caption ||
      node.fileCaption ||
      node.markdown ||
      node.html ||
      "";
    if (title)
      el.createEl("strong", { text: String(title).replace(/<[^>]*>/g, "") });
    if (node.type === "paywall")
      el.createEl("p", { text: "Ab hier beginnt der Mitgliederbereich." });
    if (node.type === "horizontalrule") el.createEl("hr");
    const images =
      node.type === "gallery"
        ? node.images || []
        : node.type === "image"
          ? [node]
          : node.productImageSrc
            ? [{ src: node.productImageSrc }]
            : [];
    if (images.length) {
      const grid = el.createDiv({ cls: "aos-ghost-gallery" });
      for (const image of images) {
        const url = this.mediaUrl(image.src, ctx.sourcePath);
        if (url)
          grid.createEl("img", {
            attr: { src: url, alt: image.alt || "", loading: "lazy" },
          });
      }
    }
    if (["audio", "video"].includes(node.type)) {
      const url = this.mediaUrl(node.src, ctx.sourcePath);
      if (url)
        el.createEl(node.type, {
          attr: { src: url, controls: "", preload: "metadata" },
        });
    }
    if (value)
      el.createEl("p", {
        text: String(value)
          .replace(/<[^>]*>/g, "")
          .slice(0, 600),
      });
    if (node.type === "signup")
      el.createEl("p", {
        text: "Anmeldeformular · Funktionsvorschau in Ghost",
      });
    const actions = el.createDiv({ cls: "aos-ghost-actions" });
    const edit = actions.createEl("button", { text: "Bearbeiten" });
    edit.onclick = async () => {
      try {
        const info = ctx.getSectionInfo(el);
        if (!info || !file) throw Error("Artikel zuerst speichern.");
        const raw = await this.app.vault.read(file);
        const found = C.documentBlocks(split(raw).body).filter(
          (b) => b.node && C.equal(b.node, node),
        );
        if (found.length !== 1) {
          const before = raw.split("\n").slice(0, info.lineStart).join("\n");
          const id = [...before.matchAll(/<!-- ghost:([^ ]+) -->/g)].at(
            -1,
          )?.[1];
          if (!id) throw Error("Karte nicht eindeutig gefunden.");
          await this.editCard(file, id, node);
        } else await this.editCard(file, found[0].id, node);
      } catch (e) {
        error(e);
      }
    };
  }
};
