# Architektur

React und Vite in apps/web. Gemeinsame Typen in packages/game-types, statische Kader und Matrix in game-data. game-engine löst eine Runde ohne Seiteneffekte aus. Der Bot erhält einen separaten Zufallsgenerator. simulations nutzt denselben Regelcode mit Seed 27. Node 24 führt TypeScript direkt für Tests und Simulation aus.

Der UI-Zustand bleibt im Speicher. Neuladen beendet das Spiel. Für Online-Spiele soll ein Server die beiden Aktionen pro Match und Rundennummer getrennt annehmen, genau einmal auswerten und erst danach beide offenlegen. Bei Wiederverbindung nur öffentlichen Stand und eigene Auswahl senden. Gastkonten und Supabase sind noch offen.

Design: Floodlight Obsidian mit dunklem Stahl, limettenfarbener Auswahl und warmen Warnfarben. Plus und Minus ergänzen Farben. Keine Fremdassets.
