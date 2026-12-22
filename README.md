# Falsche 9 · Sprint 2

Gegen die CPU, zu zweit an einem Gerät oder über einen privaten Online-Raum. Online über HTTPS öffnen, Startelf vorab anpassen und den Raumcode teilen. Ton per Lautsprechertaste, Vibration unter Regeln. Bei Netzwerkabbruch neue Partie starten. Hauptdatei der Alpha ist apps/web/index.html. Die index.html im Stamm bleibt der Online-Prototyp V0.1.

## Lokal mit Node 24.13 oder neuer

```sh
npm ci
npm run check
npm run dev
```

Für ein Handy im eigenen vertrauenswürdigen WLAN Vite mit npm run dev -- --host starten und die ausgegebene Netzwerkadresse öffnen. Der statische Build liegt in apps/web/dist.

## Mit Agents arbeiten

Die acht Codex-Profile liegen in .codex/agents. Lies [AGENTS.md](AGENTS.md). Beispiel für eine Sitzung

> Nutze game_engineer für einen Test der Kartenverfügbarkeit und anschließend qa für die unabhängige Prüfung. Arbeite vom Branch sprint-2-falsche-9 aus.

npm run agent listet die Rollen. npm run agent -- balancing "Vergleiche die Teamwahl" druckt einen kopierbaren Auftrag. Keine Sitzung läuft im Hintergrund. Bei Rollenänderungen scripts/roles.json und die TOML-Profile synchron halten.

[Regeln](docs/rulebook.md) · [Architektur](docs/architecture.md) · [Backlog](docs/roadmap.md)
