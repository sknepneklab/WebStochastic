const box = { 'landscape.shape': 'trap', 'system.low': -4, 'system.high': 4, 'view.graph': 'none' };
const walls = { 'landscape.shape': 'flat', 'system.low': -2, 'system.high': 2, 'view.graph': 'none' };

export default {
  id: 'memory',
  label: 'Noise with a memory',
  scene: {
    system: { beads: 5000, low: -4, high: 4, place: 0, width: 0.2 },
    landscape: { shape: 'trap', stiffness: 1 },
    noise: { kind: 'white', memory: 1 },
    method: { step: 0.004, speed: 4 },
  },
  guide: {
    intro: 'White noise forgets everything at once. Real noise often keeps its direction for a while: wind, a swimming bacterium, a crowd. Does it matter?',
    sections: [
      {
        title: 'In a trap',
        body: ['The beads are in a valley. With white noise they follow the dashed line of the equilibrium. Now give the noise a memory. A free bead would get just as far, but in the trap the beads stay closer to the middle, <b>as if it were colder</b>.'],
        tries: [
          { label: 'White noise', set: { ...box, 'noise.kind': 'white' } },
          { label: 'With a memory of 1', set: { ...box, 'noise.kind': 'coloured', 'noise.memory': 1 } },
        ],
      },
      {
        title: 'Run and tumble',
        body: ['This noise pushes with full strength to the right or to the left, and changes its mind now and then. Some bacteria swim like this. If the memory is long, the beads are at the <b>edges</b> and not at the bottom of the valley. No temperature can do this: it is <b>active</b> matter.'],
        tries: [
          { label: 'Only two values, memory 0.2', set: { ...box, 'noise.kind': 'telegraph', 'noise.memory': 0.2 } },
          { label: 'Only two values, memory 1.5', set: { ...box, 'noise.kind': 'telegraph', 'noise.memory': 1.5 } },
        ],
      },
      {
        title: 'Between two walls',
        body: ['On flat ground, white noise spreads the beads evenly. Beads with a memory run into a wall and stay there until their noise turns around. Walls collect them, although nothing attracts them.'],
        tries: [
          { label: 'White noise', set: { ...walls, 'noise.kind': 'white' } },
          { label: 'With a memory', set: { ...walls, 'noise.kind': 'coloured', 'noise.memory': 1 } },
        ],
      },
      {
        title: 'A heavy bead',
        body: ['Here the noise is white, but the bead is heavy and remembers its <b>speed</b>. At first it flies straight on, so the distance grows with the time and not with its root. Later it spreads as before. In the trap, the equilibrium is the usual one.'],
        tries: [
          { label: 'A heavy bead, free', set: { 'landscape.shape': 'flat', 'system.low': -10, 'system.high': 10, 'noise.kind': 'inertia', 'noise.memory': 1, 'view.graph': 'spread' } },
          { label: 'A heavy bead in the trap', set: { ...box, 'noise.kind': 'inertia', 'noise.memory': 1 } },
        ],
      },
    ],
    references: ['uhlenbeck1930', 'hanggi1995', 'tailleur2008'],
  },
};
