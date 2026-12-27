export default {
  id: 'shape',
  label: 'Draw a landscape',
  scene: {
    system: { place: -1 },
    landscape: { shape: 'double', height: 3 },
    method: { speed: 5 },
  },
  guide: {
    intro: 'Beads are pushed downhill, and noise kicks them up again. Where are they in the end?',
    sections: [
      {
        title: 'Let it settle',
        body: ['All beads start in the left valley. Press <b>Run</b> and wait. The dashed line is the <b>equilibrium</b>, exp(−<i>U</i>/<i>D</i>). It depends only on the height of the landscape, not on where the beads began.'],
      },
      {
        title: 'Make your own',
        body: ['Take the tool <b>Reshape</b> at the right of the picture (key B). Drag the landscape down, and a new valley fills with beads. Drag it up, and they run away.'],
        tries: [
          { label: 'A deep hole at the right', set: { bumps: [[1.6, 0.3, -10]] }, fresh: false },
          { label: 'Without it', set: { bumps: [] }, fresh: false },
        ],
      },
      {
        title: 'Hot and cold',
        body: ['With strong noise the beads hardly see the landscape. With weak noise they sit at the bottom, and the few that change sides take a long time.'],
        tries: [
          { label: 'Hot: D = 4', set: { 'noise.strength': 4 }, fresh: false },
          { label: 'Cold: D = 0.4', set: { 'noise.strength': 0.4 }, fresh: false },
          { label: 'As before: D = 1', set: { 'noise.strength': 1 }, fresh: false },
        ],
      },
      {
        title: 'Ideas',
        list: ['Can you make a landscape in which the beads are spread evenly?', 'Make one valley deep and narrow, and another one shallow and wide. Which one do they like better? Now change the noise.', 'On the Landscape tab you can type a formula of your own.'],
      },
    ],
    references: ['risken1996'],
  },
};
