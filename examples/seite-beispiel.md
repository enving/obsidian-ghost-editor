---
id: "page-7b2c3d4e5f60718293a4b5c6"
type: "page"
title: "Beispielseite"
status: "entwurf"
ghost_id: "7b2c3d4e5f60718293a4b5c6"
ghost_slug: "beispielseite"
ghost_status: "draft"
ghost_updated_at: "2026-12-03T11:00:00.000Z"
publication_url: "https://example.org"
ghost_format: 2
ghost_resource: "pages"
slug: "beispielseite"
visibility: "public"
ghost_tags: []
ghost_tiers: []
---
<!-- ghost:0 -->
```ghost-card
{
  "type": "html",
  "version": 1,
  "html": "<section><h2>Kostenlose Vorschau</h2><p>Dieser Teil ist für alle sichtbar.</p></section>"
}
```
<!-- /ghost -->

<!-- ghost:1 -->
```ghost-card
{
  "type": "html",
  "version": 1,
  "html": "<section><h2>Vollversion</h2><p>Dieser Teil ist zahlenden Mitgliedern vorbehalten.</p></section>",
  "visibility": {
    "web": {
      "nonMember": false,
      "memberSegment": "status:-free"
    },
    "email": {
      "memberSegment": "status:-free"
    }
  }
}
```
<!-- /ghost -->
