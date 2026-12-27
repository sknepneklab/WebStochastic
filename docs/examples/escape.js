export default {
  id: 'escape',
  label: 'Escape over a barrier',
  scene: {
    system: { place: -1, low: -2, high: 1.6 },
    landscape: { shape: 'double', height: 4 },
    target: { where: 'right', right: 1 },
    method: { speed: 25 },
    view: { graph: 'byNoise' },
  },
  guide: {
    intro: 'Chemical reactions, folding proteins, a switch that flips by itself: something sits in a valley, and noise has to lift it over a barrier. How long does that take?',
    sections: [
      {
        title: 'Mostly nothing happens',
        body: ['Follow the coloured paths. A bead tries again and again. When it finally crosses, it does so quickly. The waiting takes long, not the crossing.'],
      },
      {
        title: 'Noise decides',
        body: ['Every finished run leaves a <b>blue point</b> in the graph. The line is the exact mean time. Try several strengths, and see how your points find the line.'],
        tries: [
          { label: 'D = 1', set: { 'noise.strength': 1, 'method.speed': 25 } },
          { label: 'D = 1.5', set: { 'noise.strength': 1.5, 'method.speed': 12 } },
          { label: 'D = 2.5', set: { 'noise.strength': 2.5, 'method.speed': 6 } },
          { label: 'D = 0.8, with some patience', set: { 'noise.strength': 0.8, 'method.speed': 80 } },
        ],
      },
      {
        title: 'Why so steep?',
        body: ['The time grows roughly as exp(<i>E</i>/<i>D</i>), where <i>E</i> is the height of the barrier. This is the law of Arrhenius, and Kramers found the number in front of it. With <i>D</i> = 1 it takes 17 units of time, and with half of the noise 875.'],
      },
      {
        title: 'No memory',
        body: ['The share that is still waiting falls on a straight line, so it does not matter how long a bead has waited. It is the same with radioactive atoms: they do not get old.'],
        tries: [{ label: 'Still waiting', set: { 'noise.strength': 1.5, 'method.speed': 12, 'view.graph': 'waiting' } }],
      },
    ],
    references: ['kramers1940', 'hanggi1990'],
  },
};
