import React from "react";
import { cards, lanes, zones } from "../../../packages/game-data/index.ts";
import type { Slot, Zone } from "../../../packages/game-types/index.ts";

// Step 1 of a turn with build-up: pick a lane on a pitch seen from behind.
// Each lane lists the attack cards that like it: your own when attacking,
// the opponent's remaining ones when defending. Public information only.
type Props = {
  defending: boolean;
  open: Slot[];
  onPick: (zone: Zone) => void;
};
export default function Lanes({ defending, open, onPick }: Props) {
  return (
    <section className="laneStep">
      <h2>{defending ? "Wo kommt der Angriff?" : "Wo greifst du an?"}</h2>
      <p className="lead">
        {defending
          ? "Verdichte die Zone, in der du ihre Karten erwartest."
          : "Wähle die Zone, in der deine Karten stark sind."}
      </p>
      <div className="pitchLanes">
        <i className="goal" aria-hidden="true" />
        {zones.map((name, z) => {
          const fits = open.filter((c) => lanes[c].includes(z));
          return (
            <button
              key={name}
              className={"lane" + (fits.length ? "" : " empty")}
              onClick={() => onPick(z as Zone)}
            >
              <b>{name}</b>
              <small>{defending ? "Dort droht" : "Dort stark"}</small>
              {fits.length ? (
                <ul>
                  {fits.map((c) => (
                    <li key={c}>{cards[0][c][0]}</li>
                  ))}
                </ul>
              ) : (
                <em>keine Karte</em>
              )}
              <span className="go">
                {defending ? "Verdichten" : "Angreifen"}
              </span>
            </button>
          );
        })}
      </div>
      <ul className="laneRule">
        {defending ? (
          <>
            <li className="plus">
              <b>Richtig gelesen</b> Aus ihrem Tor wird nur eine Chance.
            </li>
            <li className="minus">
              <b>Daneben</b> Aus deinem Block wird eine Chance für sie.
            </li>
          </>
        ) : (
          <>
            <li className="plus">
              <b>Zone frei</b> Aus einem Block wird eine Chance.
            </li>
            <li className="minus">
              <b>Zone dicht</b> Aus einem Tor wird nur eine Chance.
            </li>
          </>
        )}
      </ul>
    </section>
  );
}
