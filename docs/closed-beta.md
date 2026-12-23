# F9 auf Hetzner

Ein einzelner Node-Prozess hält die Räume im Speicher. Kein weiterer Vermittlungsdienst auf dem Server. Der Browser muss WebSockets über denselben HTTPS-Ursprung öffnen können. Beim Neustart enden laufende Spiele. Konten bleiben auf dem Volume.

## Bereitstellung

1. Branch sprint-4-closed-beta in ein eigenes Verzeichnis auschecken. Docker Compose v2, freien Port 4189 auf Loopback und einen eigenen DNS-Namen prüfen. Bestehende Dienste und DNS-Einträge beibehalten.
2. In einer privaten .env die Werte F9_ORIGIN (z. B. https://f9.example.org ohne Pfad) und F9_BETA_PASSWORD (lokal mit openssl rand -hex 24 erzeugen) setzen. Datei nur für den Betreiber lesbar machen. Keine Zugangsdaten ins Repo.
3. Mit docker compose up -d --build starten. Das Volume league enthält /data/f9.sqlite. Bei Updates beibehalten und vor Änderungen sichern. Bei Coolify stattdessen Dockerfile verwenden, internen Port 8080, dauerhaftes beschreibbares Volume /data und dieselben Variablen konfigurieren.
4. Subdomain im bestehenden HTTPS-Proxy auf 127.0.0.1:4189 leiten. Authorization und das WebSocket-Upgrade auf /relay durchreichen. Bei Caddy im eigenen Hostblock genügt reverse_proxy 127.0.0.1:4189. Kein öffentlicher Direktzugriff auf den Container.
5. Ohne Zugang müssen / und /api/me HTTP 401 liefern. Im Browser mit f9 und dem separat übermittelten Gruppenpasswort öffnen. Persönliche Spielkonten danach im Profil anlegen. Einladung enthält nur den Raumcode. Für die Rangliste brauchen beide vor der Partie ein eigenes Konto.
6. Zwei Handys in getrennten Netzen testen. Link teilen, sechs Züge, während eines Zuges kurz Flugmodus einschalten und wieder ausschalten, Abpfiff und Revanche prüfen. Keine doppelte Gutschrift. Tab offen lassen. Bei Problemen docker compose logs --tail 50 game prüfen. Zum Stoppen docker compose stop verwenden.

Die öffentliche Vorschau unter preview/ hat keinen Zugangsschutz und keine Verbindung zur privaten Datenbank. Dort läuft PeerJS über den öffentlichen Vermittlungsdienst. Räume zwischen den beiden Varianten sind getrennt. Das Passwort für die private Beta bei Teilnehmerwechsel rotieren. Die App prüft übereinstimmende Ergebnisse beider Clients. Sie ist für freundschaftliche Tests gedacht.

## Tests

npm run check prüft Typen, Tests, Build und Simulation. Für das mobile Prüfskript Python Playwright mit Chromium installieren. Nach npm run build und npm start auf localhost ohne Gruppenpasswort führt python scripts/mobile.py http://localhost:8080/ --live die echte Serververbindung aus. Ohne --live ersetzt das Skript den Transport durch einen lokalen Testkanal. CHROMIUM kann den Browserpfad vorgeben.
