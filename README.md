# Falsche 9 · Sprint 4

[Private Beta bereitstellen und testen](docs/closed-beta.md)

Gegen die CPU spielst du den [Spielzug selbst](docs/rulebook.md). Dazu kommt das Kartenspiel zu zweit an einem Gerät oder über einen privaten Online-Raum. Online über HTTPS öffnen, Startelf vorab anpassen und den Raumcode teilen. Ton per Lautsprechertaste, Vibration unter Regeln. Bei kurzer Unterbrechung Tab offen lassen und bis zu 90 Sekunden warten. Hauptdatei der Beta ist apps/web/index.html. Die index.html im Stamm bleibt der Online-Prototyp V0.1.

## Lokal mit Node 24.13 oder neuer

```sh
npm ci
npm run check
npm run dev
```

Für ein Handy im eigenen vertrauenswürdigen WLAN Vite mit npm run dev -- --host starten und die ausgegebene Netzwerkadresse öffnen. Der statische Build liegt in apps/web/dist.

## Mit Agents arbeiten

Die acht Codex-Profile liegen in .codex/agents. Lies [AGENTS.md](AGENTS.md). Beispiel für eine Sitzung

> Nutze game_engineer für einen Test der Kartenverfügbarkeit und anschließend qa für die unabhängige Prüfung. Arbeite vom Branch sprint-3-falsche-9 aus.

npm run agent listet die Rollen. npm run agent -- balancing "Vergleiche die Teamwahl" druckt einen kopierbaren Auftrag. Keine Sitzung läuft im Hintergrund. Bei Rollenänderungen scripts/roles.json und die TOML-Profile synchron halten.

[Regeln](docs/rulebook.md) · [Architektur](docs/architecture.md) · [Backlog](docs/roadmap.md)

## Sprint 3

Zwei kostenlose Startpacks, dazu ein Pack nach jeder abgeschlossenen Partie und eines bei jedem Levelaufstieg. Wischen oder antippen, um ein Pack aufzureißen. Gezogene Karten landen vor Beginn der Animation im Album, sodass ein Reload das Ergebnis erhält. Die Sammlung zeigt den passenden Signaturplatz an. Club und Aufstellung bleiben im Browser gespeichert.

Statische Vorschau mit Geräteprofil, persönlichen Rivalen und privaten PeerJS-Räumen. [Kontoserver](server/README.md) für geräteübergreifende Clubs, Freundesliste und gemeinsame Rangliste nach npm run build mit npm start betreiben. Neuladen beendet die Partie.
