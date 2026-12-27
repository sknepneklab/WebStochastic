export default {
  id: 'find',
  label: 'Will it ever arrive?',
  scene: {
    system: { space: 'space', beads: 4000 },
    target: { dimensions: 1, radius: 1, distance: 2 },
    method: { speed: 1 },
    view: { graph: 'share' },
  },
  guide: {
    intro: '“A drunk man will find his way home, but a drunk bird may get lost forever.” The mathematician Kakutani is said to have put Pólya’s theorem like this. Let us see.',
    sections: [
      {
        title: 'One, two, three',
        body: ['All walkers start at the cross and look for the green target. Run all three, one after the other. The graph keeps the earlier runs, and its axis for the time is logarithmic.'],
        tries: [
          { label: 'In one dimension', set: { 'target.dimensions': 1 } },
          { label: 'In two dimensions', set: { 'target.dimensions': 2 } },
          { label: 'In three dimensions', set: { 'target.dimensions': 3 } },
        ],
      },
      {
        title: 'What happens',
        list: [
          '<b>In one dimension</b> everyone arrives.',
          '<b>In two dimensions</b> everyone arrives as well, but it takes unbelievably long. After a million units of time, about one in eleven is still on the way.',
          '<b>In three dimensions</b> there is so much room that half of them never come back. The share that arrives is the radius of the target divided by the distance of the start.',
        ],
      },
      {
        title: 'Does a larger target help?',
        body: ['In three dimensions, a target that is twice as large catches twice as many, and not four times as many as its area may suggest. This is why cells can take up food through few small gates.'],
        tries: [{ label: 'Half as large, in 3D', set: { 'target.dimensions': 3, 'target.radius': 0.5 } }, { label: 'As before', set: { 'target.dimensions': 3, 'target.radius': 1 } }],
      },
    ],
    references: ['polya1921', 'redner2001'],
  },
};
