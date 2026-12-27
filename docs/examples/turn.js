export default {
  id: 'turn',
  label: 'Two temperatures',
  scene: {
    system: { space: 'plane', beads: 4000, low: -3.5, high: 3.5, start: 'point', place: 0, placeY: 0, width: 0.3 },
    landscape: { shape: 'trap', stiffness: 1, twist: 0.6 },
    noise: { strength: 1, other: 0.1 },
    method: { step: 0.004, speed: 3 },
    view: { arrows: true, graph: 'turning' },
  },
  guide: {
    intro: 'A bead in a plane sits in a valley that lies askew. Along <i>x</i> it is hot, and along <i>y</i> it is cold. Something strange happens: <b>it turns</b>.',
    sections: [
      {
        title: 'The smallest engine',
        body: ['The arrows show where the density flows. In the end the density stays as it is, but the flow goes on, round and round. Heat goes from the hot direction to the cold one, and on its way it turns the bead. One could take work from it.'],
        tries: [
          { label: 'Hot along x', set: { 'noise.strength': 1, 'noise.other': 0.1, 'landscape.twist': 0.6 } },
          { label: 'Hot along y', set: { 'noise.strength': 0.1, 'noise.other': 1, 'landscape.twist': 0.6 } },
        ],
      },
      {
        title: 'Equilibrium',
        body: ['If both temperatures are the same, there is no flow at any place. That is what equilibrium means: not only does nothing change, but nothing flows. The arrows disappear. The same happens if the valley is not askew.'],
        tries: [
          { label: 'The same temperature', set: { 'noise.strength': 0.5, 'noise.other': 0.5, 'landscape.twist': 0.6 } },
          { label: 'A straight valley', set: { 'noise.strength': 1, 'noise.other': 0.1, 'landscape.twist': 0 } },
        ],
      },
      { title: 'Look at a single bead', body: ['The coloured paths look like pure chance. You could watch one for a long time and not notice that it turns. Only the mean says so.'] },
    ],
    references: ['filliger2007', 'seifert2012'],
  },
};
