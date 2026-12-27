export default {
  id: 'again',
  label: 'Start again, arrive sooner',
  scene: {
    system: { beads: 2000, low: -3, high: 1.5, ends: 'open', place: 0 },
    landscape: { shape: 'flat' },
    target: { where: 'right', right: 1, reset: 2.5 },
    method: { step: 0.002, speed: 4 },
    view: { graph: 'byReset' },
  },
  guide: {
    intro: 'You have lost your keys and walk around. After a while, should you go back to where you started and try again? It sounds like a waste of time.',
    sections: [
      {
        title: 'Never give up?',
        body: ['Without starting again, some beads walk away to the left for a very long time. The mean time to find the target is <b>infinite</b>.'],
        tries: [{ label: 'Never start again', set: { 'target.reset': 0, 'method.grows': true, 'method.speed': 1, 'view.graph': 'waiting' } }],
      },
      {
        title: 'Give up in time',
        body: ['Now each bead goes back to its start at random moments. You see it as jumps in the paths. The mean time is finite. If this happens too rarely, beads get lost, and if it happens too often, they never get far enough. In between there is a <b>best rate</b>.'],
        tries: [
          { label: 'Rarely: r = 0.3', set: { 'target.reset': 0.3, 'method.grows': false, 'method.speed': 12, 'view.graph': 'byReset' } },
          { label: 'About right: r = 2.5', set: { 'target.reset': 2.5, 'method.grows': false, 'method.speed': 4, 'view.graph': 'byReset' } },
          { label: 'Too often: r = 20', set: { 'target.reset': 20, 'method.grows': false, 'method.speed': 12, 'view.graph': 'byReset' } },
        ],
      },
      {
        title: 'The best rate',
        body: ['Every finished run leaves a point. For a target at distance <i>L</i>, the best rate is 2.54 <i>D</i>/<i>L</i>², and the mean time is then 1.54 <i>L</i>²/<i>D</i>. Animals that look for food, and computer programs that look for solutions, use the same trick.'],
      },
    ],
    references: ['evans2011', 'evans2020'],
  },
};
