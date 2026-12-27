export default {
  id: 'sides',
  label: 'Which way out?',
  scene: {
    system: { beads: 3000, low: -1.3, high: 1.3, place: -0.4 },
    landscape: { shape: 'flat', height: 5 },
    target: { where: 'both', left: -1, right: 1 },
    method: { step: 0.001, speed: 2 },
    view: { graph: 'byPlace' },
  },
  guide: {
    intro: 'There is a door at each side. A bead that starts closer to the left one can still leave at the right. How often?',
    sections: [
      {
        title: 'On flat ground',
        body: ['The answer is as simple as it can be: a straight line. If the start is at 30% of the way, 30% of the beads leave at the far door. Someone who plays fair games until they are rich or broke has the same chances.'],
        tries: [
          { label: 'Start at −0.4', set: { 'landscape.shape': 'flat', 'landscape.tilt': 0, 'system.place': -0.4 } },
          { label: 'Start at 0.5', set: { 'landscape.shape': 'flat', 'landscape.tilt': 0, 'system.place': 0.5 } },
        ],
      },
      {
        title: 'With a hill',
        body: ['Now the start decides nearly everything, and only close to the top it is open. The place from where both doors are equally likely is what chemists call the <b>transition state</b>.'],
        tries: [
          { label: 'A little to the left', set: { 'landscape.shape': 'hill', 'landscape.tilt': 0, 'system.place': -0.15 } },
          { label: 'On the top', set: { 'landscape.shape': 'hill', 'landscape.tilt': 0, 'system.place': 0 } },
          { label: 'A little to the right', set: { 'landscape.shape': 'hill', 'landscape.tilt': 0, 'system.place': 0.15 } },
        ],
      },
      {
        title: 'With a push',
        body: ['A weak push to the right, and the casino wins.'],
        tries: [{ label: 'A steady push', set: { 'landscape.shape': 'flat', 'landscape.tilt': 2, 'system.place': -0.4 } }],
      },
      { title: 'Ideas', list: ['Take the tool <b>Start here</b> (key S), click somewhere, and guess the result first.', 'Can you build a landscape in which the start at −0.4 is the fair one?'] },
    ],
    references: ['redner2001'],
  },
};
