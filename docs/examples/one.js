export default {
  id: 'one',
  label: 'One bead, a thousand beads',
  scene: {
    system: { beads: 1, low: -6, high: 6, ends: 'open', place: 0 },
    landscape: { shape: 'flat' },
    method: { step: 0.004, speed: 2 },
    view: { graph: 'none' },
  },
  guide: {
    intro: 'A small bead in water is pushed around by molecules. Where will it be in a minute? Nobody can say. And yet there is a law.',
    sections: [
      {
        title: 'One bead',
        body: ['Press <b>Run</b> and watch the path run down. Then look at another bead. Nothing has changed, and still it goes somewhere else.'],
        tries: [
          { label: 'One bead', set: { 'system.beads': 1, 'view.graph': 'none' } },
          { label: 'Another one', set: { 'system.beads': 1, 'view.graph': 'none' }, run: (app) => app.put({ 'system.seed': 1 + Math.floor(1e5 * Math.random()) }) },
        ],
      },
      {
        title: 'Many beads',
        body: ['No bead knows of the others. But together they make a hill, always the same one, that gets lower and wider. The orange line is this hill, calculated without any bead.'],
        tries: [
          { label: 'Ten beads', set: { 'system.beads': 10, 'view.graph': 'none' } },
          { label: 'Five thousand beads', set: { 'system.beads': 5000, 'view.graph': 'spread' } },
        ],
      },
      {
        title: 'How far do they get?',
        body: ['On average they stay where they were, because right and left are equal. The mean <b>square</b> of the distance grows as 2<i>D t</i>. So to get twice as far, a bead needs four times as long. The graph has logarithmic axes, and there this law is a straight line.'],
        tries: [{ label: 'Four times the noise', set: { 'system.beads': 5000, 'noise.strength': 4, 'view.graph': 'spread' } }],
      },
    ],
    references: ['einstein1905', 'risken1996'],
  },
};
