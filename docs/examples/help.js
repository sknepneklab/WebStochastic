export default {
  id: 'help',
  label: 'Noise that helps',
  scene: {
    system: { beads: 3000, start: 'equilibrium' },
    landscape: { shape: 'double', height: 4 },
    noise: { strength: 0.6 },
    drive: { kind: 'wave', strength: 1, period: 10 },
    method: { step: 0.0025, speed: 20 },
    view: { graph: 'byWave' },
  },
  guide: {
    intro: 'A weak signal pushes the beads to the right and to the left in turns. It is too weak to bring them over the barrier. Would less noise make the signal clearer? No: <b>more</b> noise does.',
    sections: [
      {
        title: 'Find the best noise',
        body: ['After the second period, each run puts a point into the graph: how far the mean place follows the signal. Let it run for a few seconds with each value.'],
        tries: [
          { label: 'Little noise: D = 0.6', set: { 'noise.strength': 0.6, 'method.step': 0.0025, 'method.speed': 20 } },
          { label: 'D = 1', set: { 'noise.strength': 1, 'method.step': 0.0025, 'method.speed': 20 } },
          { label: 'D = 1.8', set: { 'noise.strength': 1.8, 'method.step': 0.0025, 'method.speed': 20 } },
          { label: 'D = 3', set: { 'noise.strength': 3, 'method.step': 0.0025, 'method.speed': 20 } },
          { label: 'Much noise: D = 7', set: { 'noise.strength': 7, 'method.step': 0.0015, 'method.speed': 30 } },
        ],
      },
      {
        title: 'What happens',
        list: [
          'With <b>little noise</b> the beads stay in their valleys, and the signal cannot move them.',
          'With <b>much noise</b> they jump all the time and do not care about the signal.',
          'In between, they jump about once in every half of a period, just when the signal helps. This is <b>stochastic resonance</b>. It was invented to explain the ice ages.',
        ],
      },
      {
        title: 'See it move',
        body: ['The other graph shows the mean place against time. The dashed line is the push.'],
        tries: [{ label: 'Mean place, at D = 1.8', set: { 'noise.strength': 1.8, 'view.graph': 'mean' } }, { label: 'A slower signal', set: { 'noise.strength': 1.2, 'drive.period': 40, 'view.graph': 'mean', 'method.speed': 40 } }],
      },
    ],
    references: ['gammaitoni1998'],
  },
};
