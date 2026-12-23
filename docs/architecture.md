# Architektur

React und Vite in apps/web. Gemeinsame Typen in packages/game-types, statische Kader und Matrix in game-data. game-engine löst eine Runde ohne Seiteneffekte aus. Der Bot erhält einen separaten Zufallsgenerator. simulations nutzt denselben Regelcode mit Seed 27. Node 24 führt TypeScript direkt für Tests und Simulation aus.

Die eigene Aufstellung und die Einstellungen bleiben lokal im Browser. Das Match bleibt im Speicher. Die statische Vorschau bündelt PeerJS 1.5.4. Die geschützte Beta verwendet den eigenen WebSocket-Dienst /relay. Beide verwenden das gleiche Protokoll mit Sequenznummern und Bestätigungen. Bei Ausfall können offene Tabs bis zu 90 Sekunden lang ausstehende Nachrichten erneut zustellen. Beide Geräte tauschen zunächst Prüfsummen, dann die Züge aus und werten lokal aus. Die Direktverbindung kann je nach Netz scheitern. Nur für Freundschaftsspiele. Neuladen beendet das Spiel. Für Online-Spiele soll ein Server die beiden Aktionen pro Match und Rundennummer getrennt annehmen, genau einmal auswerten und erst danach beide offenlegen. Bei Wiederverbindung nur öffentlichen Stand und eigene Auswahl senden. Konten und bestätigte Ergebnisse liegen in SQLite. Siehe docs/closed-beta.md.

Design: Floodlight Obsidian mit dunklem Stahl, limettenfarbener Auswahl und warmen Warnfarben. Plus und Minus ergänzen Farben. Keine Fremdassets.
