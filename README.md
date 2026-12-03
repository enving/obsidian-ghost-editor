# Ghost-Redaktion: Obsidian Ghost Editor

Edit Ghost drafts in Obsidian without losing native cards. The plugin reads a draft's
Lexical data directly, keeps every card (image, gallery, callout, paywall, HTML, signup,
video, audio, file, product, header, embed, toggle, button, bookmark, CTA) as an editable
block in the note, uploads local media and writes the result back as a draft. It never
publishes and never sends a newsletter. The interface is in German.

Ghost-Redaktion ist ein Obsidian-Plugin zum lokalen Bearbeiten von Ghost-Entwürfen.
Beiträge und Seiten liegen als Markdown-Notizen im Vault, native Ghost-Karten bleiben als
editierbare Blöcke erhalten. Gespeichert wird ausschließlich als Entwurf.

## Warum verlustfrei

Übliche Markdown-Exporte nehmen Ghosts gerendertes HTML und verlieren dabei Karten,
Sichtbarkeitsregeln und unbekannte Felder. Dieses Plugin geht einen anderen Weg:

- Einlesen und Speichern verwenden die **Lexical-Daten** des Posts, nie das gerenderte HTML.
- Jeder Inhaltsblock bekommt eine unsichtbare Kennung (`<!-- ghost:12 -->`). Ein unveränderter
  Block wird beim Speichern mit seiner originalen Datenstruktur zurückgeschrieben.
- Sonderkarten stehen als `ghost-card`-Codeblöcke mit allen Feldern in der Notiz. Unbekannte
  Felder bleiben darin sichtbar und erhalten.
- Nach jedem Speichern liest das Plugin den Post zurück und vergleicht ihn mit dem,
  was es geschickt hat. Weicht etwas ab, bleibt die lokale Fassung unverändert.

## Voraussetzungen

- Obsidian ab 1.11.4 (Desktop und mobile, siehe [Grenzen](#grenzen))
- Ghost mit Lexical-Editor und aktivierter Admin-API (`Accept-Version: v6.0`)
- Ein Admin-API-Schlüssel einer benutzerdefinierten Integration
- Python 3 nur für das Installationsskript

## Installation

Das Plugin ist nicht im offiziellen Community-Verzeichnis. Es wird manuell installiert.

```sh
git clone https://github.com/enving/obsidian-ghost-editor.git
cd obsidian-ghost-editor
python3 install.py --vault "/pfad/zum/vault" --url https://dein-ghost.example --enable
```

Das Skript kopiert `main.js`, `manifest.json` und `styles.css` nach
`.obsidian/plugins/obsidian-ghost-editor/`, trägt die Ghost-Adresse ein und aktiviert das
Plugin. Vorhandene Dateien werden vor dem Ersetzen unter `.redaktion/plugin-backups/`
gesichert. Andere Plugins werden nicht verändert. Ohne `--enable` aktivierst du das Plugin
selbst unter Einstellungen → Community-Plugins.

Wer nicht klonen möchte, lädt `dist/main.js` (als `main.js`), `manifest.json` und `styles.css`
aus diesem Repo und legt sie in einem neuen Ordner `.obsidian/plugins/obsidian-ghost-editor/`
ab. Danach Ghost-Adresse und Schlüssel in den Plugin-Einstellungen eintragen.

### Integrationsschlüssel einrichten

1. In Ghost: Einstellungen → Advanced → Integrations → benutzerdefinierte Integration hinzufügen.
2. Den **Admin API Key** kopieren (Format `id:secret`).
3. In Obsidian: Einstellungen → Ghost-Redaktion → Integrationsschlüssel eintragen.

Der Schlüssel liegt im geräteeigenen Obsidian-Schlüsselbund, nicht in der synchronisierten
Plugin-Konfiguration. Auf jedem weiteren Gerät ist er einmal erneut einzutragen.

## Bedienung

| Befehl                               | Wirkung                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| **Ghost-Entwurf einlesen**           | Post-ID oder Ghost-Editor-Adresse eingeben; der Entwurf wird als Notiz unter `Artikel/` angelegt oder aktualisiert       |
| **Ghost-Seite einlesen**             | Page-ID oder Seiten-Editor-Adresse eingeben; die Seite wird als Notiz unter `Seiten/` angelegt oder aktualisiert         |
| **Neuen Ghost-Entwurf anlegen**      | Legt in Ghost einen leeren Entwurf mit Titel an und liest ihn ein                                                        |
| **Ghost-Karte einfügen**             | Fügt eine der 20 Karten des Ghost-Kartenmenüs ein                                                                        |
| **Titelbild und Post-Einstellungen** | Titelbild, Alttext, Bildunterschrift, Excerpt, Sichtbarkeit, Schlagwörter, Mitgliedschaftsstufen, SEO- und Social-Felder |
| **Als Ghost-Entwurf speichern**      | Lädt neue Medien hoch, schreibt den Entwurf und liest ihn zurück                                                         |
| **Ghost-Vorschau öffnen**            | Öffnet den Entwurf im Ghost-Editor                                                                                       |

Weiteres:

- Im Artikel `/` tippen, um eine Karte über das Vorschlagsmenü einzufügen.
- In der Leseansicht **Bearbeiten** auf einer Karte klicken. Häufige Felder stehen im
  Formular, alle Daten unter **Alle Kartendaten**. Eine Karte wird nur über
  **Karte entfernen** gelöscht, nie durch einfaches Weglassen.
- Mit dem Ordnersymbol neben einem Bild- oder Dateifeld eine Datei aus dem Vault wählen
  oder eine neue hochladen; sie landet unter `Anlagen/`.

## Dateiformat

Eine eingelesene Notiz sieht so aus (vollständiges Beispiel: [`examples/artikel-beispiel.md`](examples/artikel-beispiel.md)):

````markdown
---
id: post-651a1b2c3d4e5f60718293a4
title: Beispielartikel
status: "entwurf"
ghost_id: 651a1b2c3d4e5f60718293a4
ghost_slug: beispielartikel
ghost_status: draft
ghost_updated_at: 2026-12-03T10:00:00.000Z
publication_url: https://example.org
ghost_format: 2
---

<!-- ghost:0 -->

Ein Absatz mit **fettem** Text.

<!-- /ghost -->

<!-- ghost:1 -->

```ghost-card
{ "type": "paywall", "version": 1 }
```

<!-- /ghost -->
````

- Kennungen und Marker nicht von Hand ändern. Text zwischen den Markern darfst du frei
  bearbeiten; ein veränderter Absatz wird beim Speichern zu einer Markdown-Karte.
- `ghost_resource` legt fest, ob die Notiz ein Beitrag (`posts`) oder eine Seite (`pages`) ist.
  Beim Speichern muss es mit der Importbasis übereinstimmen. Notizen ohne dieses Feld
  gelten als Beitrag; ältere Notizen bleiben damit verwendbar.
- Eigene Frontmatter-Felder (Herkunft, Begriffe, Relationen) bleiben beim Einlesen und
  Speichern erhalten und werden nicht nach Ghost gesendet.
- `[[Wikilinks]]` werden beim Speichern in öffentliche Adressen übersetzt, wenn die
  Zielnotiz auf einen bereits veröffentlichten Ghost-Artikel zeigt. Sonst wird abgebrochen.

Im Vault entstehen außerdem:

| Pfad                         | Inhalt                                                       |
| ---------------------------- | ------------------------------------------------------------ |
| `.redaktion/ghost/<id>.json` | Importbasis mit originalen Kartendaten und Zeitstempel       |
| `.redaktion/backups/`        | Notizfassung vor jedem Ersetzen                              |
| `.redaktion/conflicts/`      | Ghost-Fassung, wenn die Notiz lokal verändert wurde          |
| `.redaktion/uploads.json`    | Bereits hochgeladene Dateien, um Doppel-Uploads zu vermeiden |

Diese Daten gehören zur Arbeitsweise und enthalten keine Schlüssel. Sie sind nicht für die
Veröffentlichung gedacht.

## Schutz vor Datenverlust

- **Nur Entwürfe.** Veröffentlichte Posts werden weder eingelesen noch überschrieben.
- **Serverstand wird geprüft.** Vor dem Speichern und nach Medien-Uploads vergleicht das
  Plugin Zeitstempel und Inhalt mit der Importbasis. Wurde der Post inzwischen in Ghost
  geändert, wird angehalten.
- **Lokale Änderungen bleiben.** Wurde die Notiz während eines Speichervorgangs geändert,
  wird Ghost nicht überschrieben. Ein erneutes Einlesen bei lokalen Änderungen schreibt
  die neue Ghost-Fassung nach `.redaktion/conflicts/`, statt die Notiz zu ersetzen.
- **Karten verschwinden nicht.** Fehlt eine ursprüngliche Karte, wird abgebrochen, bis sie
  über **Karte entfernen** ausdrücklich entfernt wurde.
- **Fehlgeschlagene Uploads stoppen den Vorgang.** Der Artikel wird nicht ohne die Datei gespeichert.

## Pages und interaktive HTML-Vorlagen

Seiten laufen durch denselben Konverter, aber über die Ressource `pages` und den
Admin-Endpunkt `/pages/`. Eine Seiten-Editor-Adresse wird auch vom allgemeinen
Einlesebefehl erkannt. Beispiel: [`examples/seite-beispiel.md`](examples/seite-beispiel.md).

HTML bleibt vollständig als native HTML-Karte erhalten, einschließlich Skripten, Styles,
`iframe`/`srcdoc`, Downloadfunktionen und unbekannter Felder. Der Quelltext ist im
Kartenformular bearbeitbar.

Eine Seite kann mehrere getrennte HTML-Karten enthalten, etwa eine freie Vorschau und eine
bezahlte Vollversion. Die Zugriffsregeln je Karte (`visibility.web` und `visibility.email`)
bleiben unabhängig von der Sichtbarkeit der Seite erhalten. Bezahlte Inhalte werden nicht in
den freien Teil verschoben.

Neue eigenständige HTML-Dateien können als HTML-Karte eingefügt werden. Ein vollständiges
HTML-Dokument braucht dafür in der Regel einen `iframe`-Wrapper. Einen automatischen
Website-Import oder eine Dateiüberwachung gibt es nicht.

**HTML wird in Obsidian nicht ausgeführt.** Die lokale Vorschau zeigt HTML-Karten nur als
Text. Interaktion, Skripte und die Mitgliedervorschau sind erst in Ghost prüfbar. Ob ein
Gast, ein kostenloses oder ein zahlendes Mitglied eine Karte sieht, zeigt allein die
Rollenvorschau von Ghost für Entwürfe. Diese Vorschau ersetzt keinen Test mit echten
Mitgliederkonten oder einem Zahlungsvorgang.

## CLI-Konverter

`cli.js` enthält dieselbe Umwandlung ohne Obsidian. Es liest ein JSON-Objekt mit `meta`,
`body`, `source` und optional `links` von der Standardeingabe und schreibt den Ghost-Post
als JSON. Die Ausgabe benutzt die Hülle `posts` oder `pages`, je nach Ressource der
Importbasis:

```sh
node cli.js < examples/cli-eingabe.json
node cli.js < examples/cli-seite-eingabe.json
```

`links` ordnet Wikilink-Zielen `{ ghost_slug, ghost_status, title, publication_url }` zu.
Mit `allowDrafts: true` dürfen Ziele auch Entwürfe sein.

## Grenzen

- **Keine Veröffentlichung.** Veröffentlichen und Newsletter-Versand erfolgen in Ghost.
- **Keine Live-Vorschau.** Die Kartendarstellung in Obsidian ist eine grobe Ansicht ohne
  Skripte oder Formulare. HTML-Karten werden nicht ausgeführt. Interaktion und
  Zugangsvorschau zeigt erst der Ghost-Editor.
- **Keine Mitgliederverwaltung.** Das Plugin erhält Zugriffsregeln je Karte, legt aber
  keine Mitglieder oder Mitgliedschaftsstufen an und prüft keine Zahlungen.
- **Deutsche Oberfläche.** Beschriftungen, Meldungen und Formulare sind nur auf Deutsch.
- **Mobile nicht getestet.** Das Plugin nutzt APIs, die Obsidian auch auf Mobilgeräten
  bereitstellt; ein Lauf auf iPhone oder iPad ist bisher nicht nachgewiesen.
- **Ein vault, ein Arbeitsgerät.** Das Plugin geht davon aus, dass ein Entwurf jeweils an
  einem Ort bearbeitet wird. Gleichzeitige Bearbeitung mehrerer Geräte wird erkannt, aber
  nicht automatisch zusammengeführt.
- **Nicht im Community-Verzeichnis.** Updates erfolgen durch erneutes Ausführen von
  `install.py`.

## Entwicklung

```sh
npm install
npm run build      # dist/main.js aus main.js und core.js bündeln
npm test           # Konverter: 11 Tests
npm run test:install
npm run format:check
```

- Keine Laufzeitabhängigkeiten. `esbuild` und `prettier` sind nur Entwicklungswerkzeuge.
- `dist/main.js` wird committet, damit `install.py` ohne Build funktioniert. Nach jeder
  Änderung an `main.js` oder `core.js` neu bauen und mitcommitten; die CI prüft, dass das
  Bundle aktuell ist.
- `core.js` ist der verlustfreie Konverter (Import, Kompilierung, Upload-Vorbereitung) und
  lässt sich ohne Obsidian testen. `main.js` enthält die Plugin-Oberfläche.

## Lizenz

[MIT](LICENSE)
