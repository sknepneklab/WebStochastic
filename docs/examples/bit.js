export default {
  id: 'bit',
  label: 'Erase a bit',
  scene: {
    system: { beads: 4000, low: -1.9, high: 1.9, start: 'equilibrium' },
    drive: { kind: 'bit', barrier: 8, force: 5, duration: 20, rest: 1 },
    method: { step: 0.002, speed: 25 },
    view: { graph: 'byTime' },
  },
  guide: {
    intro: 'A bead in the left valley is a 0, and in the right valley a 1. To erase the bit means: afterwards it is 1, whatever it was before. Is that free?',
    sections: [
      {
        title: 'How to forget',
        body: ['Press <b>Run</b>. The barrier goes down, everything is pushed to the right, the barrier comes back, and the push ends. Half of the beads were there already, but the procedure must not know this.'],
      },
      {
        title: 'The price',
        body: ['In 1961 Landauer said that erasing a bit needs at least <i>kT</i> ln 2 = 0.69 <i>kT</i> of work, which becomes heat. It is not a matter of bad engineering: two possibilities become one, and the water has to take what the bit forgets. The dashed line in the graph is this limit. Be patient, and you get closer to it.'],
        tries: [
          { label: 'In a hurry: 5', set: { 'drive.duration': 5, 'method.speed': 10 } },
          { label: '20', set: { 'drive.duration': 20, 'method.speed': 25 } },
          { label: 'Slowly: 80', set: { 'drive.duration': 80, 'method.speed': 80 } },
        ],
      },
      {
        title: 'Is it cheaper?',
        body: ['With hardly any push, the work can be below the limit. But look at the density at the end: many beads are still at the left, so the bit is not erased. You get what you pay for.'],
        tries: [{ label: 'A weak push', set: { 'drive.duration': 20, 'drive.force': 0.5, 'method.speed': 25 } }, { label: 'As before', set: { 'drive.duration': 20, 'drive.force': 5, 'method.speed': 25 } }],
      },
      { title: 'In the laboratory', body: ['In 2012 this was measured with a real bead in water and two laser traps. Your computer uses many thousand times more for each bit.'] },
    ],
    references: ['landauer1961', 'berut2012'],
  },
};
