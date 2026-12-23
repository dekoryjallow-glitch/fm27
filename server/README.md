# Vereinsserver für die private Testliga

Der Node-Prozess liefert den fertigen Build und die Kontoverwaltung unter derselben Adresse. Er ergänzt die PeerJS-Partie um bleibende Profile, eine private Liste favorisierter Freunde und eine öffentliche Top 100. Die statische Vorschau hat keinen eigenen Datenbankdienst.

## Lokal mit Node 24.13 oder neuer

Aus dem Projektstamm ausführen.

```sh
npm ci
npm run build
node server/index.ts
```

Öffne http://localhost:8080. Die lokale Datenbank liegt standardmäßig unter ~/.falsche9/league.sqlite. Zum isolierten Testen dient `node --test tests/server.test.ts`.

## Für mehrere Geräte

Einen Node-Prozess mit dauerhaftem Schreibzugriff auf ein privates Datenverzeichnis hinter einem HTTPS-Proxy betreiben. Der Proxy reicht alle Pfade einschließlich /api an den Prozess weiter. F9_ORIGIN muss exakt dem öffentlichen Ursprung entsprechen. Beispiel für eine eigene Umgebung mit lokalem Proxy und bereits eingerichtetem Volume

```sh
F9_ORIGIN=https://dein-spiel.example F9_DB=/data/f9.sqlite PORT=8080 node server/index.ts
```

HOST ist standardmäßig 127.0.0.1. In einem privaten Container-Netz optional HOST=0.0.0.0 setzen. Kein automatischer Cloud-Upload. Bei Neustart muss dasselbe Volume eingebunden bleiben. SQLite-Datenbank mit Backup-API oder bei gestopptem Server sichern. Keine Datenbank im öffentlichen Webverzeichnis ablegen.

## Schnittstelle

GET /api/me liefert user, friends, club und leaderboard. Alle Schreibvorgänge verwenden POST mit application/json und demselben Ursprung. Die Antworten enthalten den aktualisierten Profilstand. Der Browser erhält nach Anmeldung ein 30 Tage gültiges HttpOnly-Cookie. Der Server speichert für Passwörter pro Konto ein zufälliges Salt und einen scrypt-Wert.

| Pfad | Eingabe |
| --- | --- |
| /api/register und /api/login | username mit 3 bis 20 Zeichen aus A bis Z, a bis z, Ziffern und Unterstrich, password mit 8 bis 128 Zeichen |
| /api/logout | Leeres JSON-Objekt |
| /api/friends | username, optional remove als Boolean |
| /api/club | club als Objekt, ganze Anfrage bis 64 KiB, letzter Schreibzugriff gewinnt |
| /api/result | matchId mit 16 bis 100 Zeichen aus Buchstaben, Ziffern, Bindestrich und Unterstrich, opponent, goals und against jeweils aus eigener Sicht |

Eine Match-ID entspricht genau einem Spiel. Die erste Meldung bleibt pending. Die Gegenmeldung benötigt einen anderen angemeldeten Teilnehmer und exakt gespiegelte Tore. Übereinstimmung ergibt confirmed und zählt auch bei Wiederholungen nur einmal. Pro Sieg gibt es drei Punkte und pro Remis einen Punkt. Der erste Teilnehmer sieht die neue Wertung beim nächsten Abruf.

Die Freundesliste ist einseitig. Gegenseitige Bestätigung dient der privaten Testliga. Mit abgesprochenen Falschmeldungen können Teilnehmer die Rangliste beeinflussen. Die laufende Partie selbst bleibt im Browser. Bei einem Netzabbruch versucht der offene Tab bis zu 90 Sekunden lang die Wiederverbindung. Vor einem öffentlichen Wettbewerb sind serverseitige Zugprüfung, Wiederaufnahme und Moderation separat umzusetzen. Pro IP dürfen höchstens 20 Anmelde- und Registrierversuche pro Minute erfolgen. Hinter einem einzelnen Proxy teilen sich die Teilnehmer dieses Limit.
