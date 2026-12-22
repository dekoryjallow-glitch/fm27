# Balancing · Lohnt sich gutes Spielen?

Stand Regelwerk 0.2.0-a2. Berechnet mit `npm run simulate:strategies` (exakt über den ganzen Spielbaum, keine Stichprobe, dauert ca. 2,5 Minuten).

## Strategien

- **Zufall**: Die heutige CPU. Zufällige Karte, Druck mit Wahrscheinlichkeit Energie / restliche Züge.
- **Faustregel**: Zufällige Karte, Druck nur wenn er umgesetzt wird (offene Chance, letzte Angriffe, gegnerische Chance verteidigen).
- **Profi**: Spieltheoretisches Optimum (Nash-Gleichgewicht pro Zug). Kann vom Gegner nicht ausgenutzt werden.
- **Ausbeuter**: Kennt die Strategie des Gegners und spielt die perfekte Antwort. Obergrenze dessen, was Lesen bringen kann.

## Ergebnis (alle 9 Paarungen, beide Seiten)

| Duell | Sieg | Remis | Niederlage | Tore/Spiel |
|---|---:|---:|---:|---:|
| Zufall gegen Zufall | 27,2 % | 45,5 % | 27,2 % | 2,51 |
| Faustregel gegen Zufall | 28,0 % | 44,1 % | 27,8 % | 3,20 |
| Profi gegen Zufall | 37,4 % | 46,6 % | 16,0 % | 2,48 |
| Ausbeuter gegen Zufall | 52,8 % | 37,9 % | 9,3 % | 2,29 |
| Profi gegen Faustregel | 38,8 % | 44,7 % | 16,5 % | 3,23 |
| Profi gegen Profi | 23,5 % | 52,9 % | 23,5 % | 2,41 |

Heimvorteil bei optimalem Spiel: praktisch null (Wert zwischen −0,008 und +0,006 in allen Paarungen).

## Befunde

1. **Können zählt, aber gedämpft.** Der Profi gewinnt 70 % der entschiedenen Partien gegen Zufall, aber nur 37 % aller Partien. Fast jede zweite endet remis.
2. **Remis sind das Hauptproblem.** Je besser beide spielen, desto mehr Remis: 53 % bei Profi gegen Profi. Gute Spieler neutralisieren sich bei drei Angriffen pro Seite.
3. **Druckpunkte sind kaum eine Entscheidung.** Die Faustregel spielt nicht besser als Zufall, erzeugt nur mehr Tore auf beiden Seiten. Der Vorsprung des Profis entsteht fast ganz über die Kartenwahl.
4. **Die Decke ist niedrig.** Selbst perfektes Ausnutzen der Zufalls-CPU gewinnt nur 53 %. Für Menschen bedeutet das: Ein starker Spieler fühlt sich oft nicht belohnt.
5. **Fair.** Beginnen hat keinen Vorteil, die drei Teams sind ausgeglichen.

## Nächste Experimente

Jeweils mit `npm run simulate:strategies` gegen diese Tabelle messen. Ziel: Profi gegen Zufall mindestens 55 % Siege, Remis unter 30 %, 2 bis 3 Tore.

- Vier statt drei Angriffe pro Seite.
- Offene Chance am Ende als Entscheidung bei Gleichstand (oder Elfmeterduell als letzte verdeckte Wahl).
- Druck mit klarerem Zielkonflikt, etwa Druck in der Abwehr nur gegen eine offene Chance.
- Zermürbung: Jede vergebene Chance senkt die Abwehr für den nächsten Angriff.
