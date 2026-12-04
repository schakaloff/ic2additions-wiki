/* Runs the simulator off the main thread: a fuel cycle takes long enough to freeze the page.
 * Answers with the result and the timeline snapshots for the replay. */
import { simulate, timeline } from './sim.js';

self.onmessage = ({ data: { layout, startHeat } }) => {
  const sim = simulate(layout, startHeat);
  self.postMessage({ sim, snaps: sim.hasFuel ? timeline(layout, startHeat, sim.seconds) : [] });
};
