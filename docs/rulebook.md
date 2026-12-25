# Regelstand 0.3.0-a1

## Spielzug · Gegen die CPU (Beta)

Das ist die normale CPU-Partie. Drei Angriffe je Seite, du beginnst. Regeln in `packages/game-engine/move.ts`. Das Kartenspiel darunter gilt weiter online, an einem Handy und auf Wunsch gegen die CPU (Schalter unter Regeln).

- **Angriff:** Vier Spieler deiner Startelf, drei Verteidiger, ein Torwart. Höchstens zwei Zweikämpfe, dann der Schuss. Angreifer und Abwehr wählen verdeckt.
- **Zweikampf:** Pass (sicher) ist nur weg, wenn die Abwehr genau diesen Mann abfängt. Steilpass bringt ihn 9 m näher ans Tor, jedes Abfangen stoppt ihn. Dribbling bringt den Ballführer 8 m näher, nur die Grätsche stoppt es. Eine Grätsche ins Leere nimmt den Verteidiger für diesen Angriff raus. Die CPU grätscht in 40 % der Fälle.
- **Schusslage:** freie Bahn, machbar oder schwer, aus Abstand, Winkel, Deckung und Wertung (Signaturbonus zählt mit).
- **Abschluss:** Ecke wählen, dann das Visier stoppen. Schlechtes Timing und schwere Lage streuen den Schuss. Der Torwart springt in eine Ecke, bei stärkerer CPU öfter in deine.
- **Abwehr:** Du fängst den Mann ab, den du erwartest, oder grätschst, und wählst die Ecke deines Torwarts.
- **Gleichstand:** Elfmeterschießen, es gibt kein Remis.

Über 1000 Bot-Partien (Seed 27, Aktionen zufällig) fallen 0,24 Tore je Angriff, gut ein Drittel geht ins Elfmeterschießen. Ob das für Menschen passt, muss der Test zeigen.

## Kartenspiel

Sechs abwechselnde Angriffe, Heim beginnt. Jede Seite hat vier einmalige Angriffskarten, vier einmalige Abwehrkarten und einen Druckpunkt für das gesamte Match. Beide wählen verdeckt. In der lokalen Übergabe wählt Heim immer zuerst.

| Angriff     | Manndeckung | Doppeln | Tief stehen | Pressing |
| ----------- | ----------: | ------: | ----------: | -------: |
| Falsche 9   |           2 |       1 |           0 |        1 |
| Flügellauf  |           1 |       0 |           2 |        1 |
| Steilpass   |           0 |       1 |           1 |        2 |
| Blitzkonter |           1 |       2 |           1 |        0 |

Nur bei 1 entscheidet ein Abstand ab sechs Wertpunkten das Spielerduell mit +1 bzw. −1. Druck kostet einen Punkt und addiert im Angriff 1 oder zieht in der Abwehr 1 ab. Ab 2 fällt ein Tor. Genau 1 sammelt eine Chance. Zwei Chancen werden zu einem Tor. Ein direktes Tor lässt angesparte Chancen bestehen. Sonst Block.

Nach sechs Zügen gewinnt das Team mit mehr Toren. Bei Gleichstand gewinnt das Team mit mehr Chancen (jeder Angriff mit Wert 1 oder mehr, Tore eingeschlossen). Sind auch die Chancen gleich, endet das Spiel remis. Begründung und Vergleich der Varianten in [balancing.md](balancing.md). Regelwerk 0.2.0-a2 mit drei Druckpunkten und ohne Chancen-Entscheid bleibt als `classicRules` für Vergleiche erhalten.

Online prüfen beide Geräte beim Verbinden, dass sie dasselbe Regelwerk spielen. Die Rangliste wertet Siege nach Chancen als Sieg.

Die Startelf bietet 4-3-3 für Angriff, 3-5-2 für Zentrum und 5-3-2 für Abwehr. Jede Vorlage verteilt die zehn Feldspieler nach Stärke auf priorisierte Taktikplätze. Die Bank bleibt unverändert. Die Formation selbst gibt keinen Zusatzbonus. Aktuell wirken die Werte der zugeordneten Kartenspieler. Tausche vor Anpfiff Feldspieler und Bankspieler durch Ziehen oder zwei Tipps. Nur der Torwart steht fest. Mit Anpfiff werden die Kader eingefroren.

## Sprint 3 · Club

Sieg 75 XP, Remis 50 XP, Niederlage 35 XP. Ein Sieg nach Chancen zählt als Sieg. Im gemeinsamen Spiel zählt die Heimmannschaft. Je 150 XP eine neue Stufe. Jedes Pack hat drei unterschiedliche Karten, mindestens eine Elite oder Ikone sowie bei unvollständiger Sammlung mindestens eine neue Karte. Keine Käufe.

Eine, zwei oder vier Kopien aktivieren Stufen 1 bis 3. Auf dem Signaturplatz bringen Feldspieler +2, +3 oder +4 Wertpunkte im CPU-Modus. Der Torwart bringt pro Stufe fünf Extra-XP für CPU-Partien ohne Gegentor. Keine Kartenboni im Mehrspieler.

Drei abgeschlossene Spiele pro lokalem Kalendertag bringen einmalig 30 XP zusätzlich.

## Beta · Erklärung und Abschluss-Moment

Nach jeder Auflösung erklärt ein Satz die Paarung aus Fußballsicht. Dazu kommt je ein Tipp für Angriff und Abwehr, welche Karte laut Matrix gegriffen hätte. Während der Wahl zeigt das Spiel die noch offenen Karten des Gegners für die aktuelle Rolle. Das sind nur öffentliche Informationen aus dem Spielverlauf.

Abschluss-Moment, nur gegen die CPU, abschaltbar unter Regeln (Standard: an): Steht ein Zug nach Taktik, Duell und Druck auf genau 1, entscheidet ein kurzer Timing-Moment. Im Angriff zielst du, in der Abwehr reagiert dein Torwart. Grün +1, hell 0, daneben oder Zeit abgelaufen −1, gedeckelt auf ±1. Taktisch klare Züge (≥ 2 oder ≤ 0) bleiben unberührt. Eine verzogene Chance zählt auch nicht für den Chancen-Entscheid. Die CPU timt nach Stufe (unter Regeln, Standard Normal): Leicht 10 % perfekt und 50 % daneben, Normal 25 % und 25 %, Stark 45 % und 10 %. Ihr Wert entsteht mit dem Bot-Zufall beim Sperren und bleibt bis zur Auflösung verborgen. Der Schalter steckt im Match (`skillShots`), nicht in `Rules`. Online gibt es den Moment nur, wenn beide ihn eingeschaltet haben (Hallo-Paket `shots`, beide müssen zustimmen). Nach dem Aufdecken der Karten prüfen beide Geräte die Paarung. Bei einer reinen Chance spielen beide ihren Moment, danach werden die Timing-Werte wie Karten erst per Prüfsumme versiegelt und dann aufgedeckt. Der Karten-Hash bleibt unverändert. Ältere Clients senden kein `shots` und spielen ohne Moment. Risiko: Das Timing meldet jedes Gerät selbst, wie bei allen Peer-zu-Peer-Freundschaftsspielen. Im lokalen Zwei-Spieler-Modus gibt es keinen Moment.

Entscheidung: Zuerst galt ±1 für jeden Wert von 0 bis 2. Unter 0.2 gewann dann immer perfektes Timing 97 % der Partien. Beschränkt auf reine Chancen sieht es unter 0.3 (Seed 27, Hafen FC gegen Union 04, CPU-Bots) so aus: immer daneben 5 % Siege, neutral 37 %, realistisch (30 % perfekt, 55 % hell, 15 % daneben) 49 %, immer perfekt 79 %. Im Schnitt 2,6 Abschluss-Momente pro Partie. Leitsatz: Taktik schafft die Chance, Skill verwertet sie.

CPU-Stärke (Seed 27, 20 000 Partien, du realistisch gegen die Stufe, Sieg/Remis/Niederlage): Leicht 61/16/23 %, Normal 47/18/36 %, Stark 34/17/49 %.

## Beta · Drei-Takt-Angriff

Nur gegen die CPU, abschaltbar unter Regeln (Standard: an). Der Schalter steckt im Match (`buildUp`), nicht in `Rules`. Online und im lokalen Zwei-Spieler-Modus weist die Engine Zonen ab.

Ein Angriff hat drei Takte: Aufbau, Entscheidung, Ausführung. Beide Seiten wählen verdeckt und gleichzeitig eine Zone (links, Mitte, rechts) und ihre Karte. Der Angreifer wählt, wo er angreift, der Verteidiger, wo er verdichtet. Aufgedeckt wird erst nach dem Festlegen. Lieblingszonen: Falsche 9 und Steilpass die Mitte, Flügellauf und Blitzkonter links oder rechts.

Matrix, Duell und Druck ergeben wie bisher den taktischen Wert. Läuft die Karte durch eine Lieblingszone, gilt:

- Der Verteidiger verdichtet dort (Falle): Ein Wert ab 2 sinkt um 1. Aus einem klaren Tor wird eine Chance, mit Druck bleibt es ein Tor.
- Die Zone ist frei: Ein Wert bis 0 steigt um 1. Aus einem Block wird eine Chance.
- Eine Chance (genau 1) bleibt unberührt. Außerhalb der Lieblingszone wirkt der Aufbau nicht.

Danach folgt bei genau 1 der Abschluss-Moment. Der Aufbau dreht die Matrix nie: aus 2 wird nie 0, aus 0 nie 2. Leitsatz: Die Matrix gibt die Richtung vor, der Aufbau macht klare Ausgänge knapp, der Skill verwertet die Chance.

Die CPU greift zu zwei Dritteln über die Lieblingszone ihrer Karte an, sonst über eine andere. In der Abwehr verdichtet sie anteilig nach den Lieblingszonen der Angriffskarten, die du noch hast. Sie nutzt nur öffentliche Informationen und den Bot-Zufall.

Entscheidung: Sieben Varianten wurden exakt über den Spielbaum verglichen (Hafen FC gegen Union 04, Abschluss neutral). Varianten mit ±1 in jede Richtung senkten die Zahl der Abschluss-Momente oder die Tore. Die gewählte Variante „Knapp“ hält die Tore (2,50 auf 2,62 bei Zufall gegen Zufall), hebt die Abschluss-Momente von 2,6 auf 3,3 pro Partie und belohnt Lesen stärker (Profi gegen Zufall +31 auf +38 Punkte Siege minus Niederlagen). Ein realistischer Mensch gewinnt gegen die CPU 49,8 statt 48,4 %. Mit Zonen-Bots auf beiden Seiten (Seed 27, 20 000 Partien): 2,56 Tore, 3,6 Momente, 1,1 Aufbau-Wechsel pro Partie. Risiko: Unter perfekt spielenden Gegnern steigt die Remisquote (29 auf 37 %). Deshalb bleibt die Regel vorerst aus dem Mehrspieler. Eine sequenzielle Variante (Zonen vor der Karte aufdecken) wurde geprüft und verworfen, weil sie einen Phasenzustand und zwei Online-Runden bräuchte und die Remisquote auf 48 % hebt.

Oberfläche (Entscheidung nach dem ersten Spieltest): Ein Zug mit Aufbau läuft in zwei Schritten. Schritt 1 zeigt nur das Spielfeld mit den drei Zonen. Jede Zone listet die Angriffskarten, die dort stark sind: im Angriff die eigenen, in der Abwehr die noch offenen des Gegners. Darunter stehen die zwei möglichen Wirkungen in Grün und Rot. Ein Tipp auf die Zone führt zu Schritt 2. Dort stehen auf jeder Karte „schlägt“ und „scheitert an“ beziehungsweise „stoppt“ und „verliert gegen“. Was der Gegner schon gespielt hat, ist durchgestrichen. Angriffskarten zeigen, ob sie zur Zone passen. Die frühere Leiste „hat noch“ entfällt, weil beide Schritte diese Information direkt an der Entscheidung zeigen. Der Abschluss-Moment füllt den ganzen Bildschirm. Er beginnt nach einer kurzen Ansage („Bereit …“), und ein Tipp irgendwo auf die Fläche zählt.

Ergebnisansicht (nach dem zweiten Spieltest): Nach dem Zug stehen nur das Ergebnis, der Fußballsatz zur Paarung, bei Aufbau der Satz zur Zone und eine kurze Zeile wie „Steilpass schlägt Pressing“, ergänzt um den Abschluss („Glanzparade“) oder eine verwandelte zweite Chance. Die Rechnung (Basis, Duell, Druck, Abschluss), die Signatur und die Tipps für Angriff und Abwehr entfallen in der Ansicht. Die Engine liefert sie weiter in `reason` und `explain`.
