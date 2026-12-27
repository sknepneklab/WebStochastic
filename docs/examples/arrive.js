export default {
  id: 'arrive',
  label: 'When does it arrive?',
  scene: {
    system: { beads: 4000, low: -1, high: 1.3, place: 0 },
    landscape: { shape: 'flat' },
    target: { where: 'right', right: 1 },
    method: { step: 0.001, speed: 3 },
    view: { graph: 'arrivals' },
  },
  guide: {
    intro: 'A molecule looks for its partner, a price reaches a limit, an animal finds food. The question is always the same: <b>when does it get there for the first time?</b>',
    sections: [
      {
        title: 'The first arrival',
        body: ['Beads start at 0. The green line is the target, and who touches it is out. There is a wall at the left. Press <b>Run</b>.', 'The mean time is 1.5. But the graph shows that this says little: most beads come earlier, and some come very much later.'],
        tries: [{ label: 'Times of arrival', set: { 'system.ends': 'walls', 'system.low': -1, 'method.grows': false, 'method.step': 0.001, 'method.speed': 3, 'method.between': true, 'view.graph': 'arrivals' } }],
      },
      {
        title: 'Who is left?',
        body: ['This graph shows the beads that are still on their way, with a logarithmic axis. After a while it is a straight line. That means: a bead that has waited for long does not get any closer. It has forgotten how long it has been there.'],
        tries: [{ label: 'Still on their way', set: { 'view.graph': 'waiting' }, fresh: false }],
      },
      {
        title: 'Take the wall away',
        body: ['Now beads can get lost at the left. All of them come back at some time, but the <b>mean time is infinite</b>. A few beads that are away for ages decide about it. The share that is left falls only as 1/√<i>t</i>.'],
        tries: [{ label: 'No wall', set: { 'system.ends': 'open', 'system.low': -3, 'method.grows': true, 'method.speed': 1, 'view.graph': 'waiting' } }],
      },
      {
        title: 'A trap for programmers',
        body: ['A computer makes steps. A bead can touch the target <b>between</b> two steps and be back before anyone looks. Here the steps are long, and nobody looks in between. The beads now arrive later than the orange line says. On this page, the probability of such a visit is taken into account, so even long steps give the right time.'],
        tries: [
          { label: 'Do not look between steps', set: { 'system.ends': 'walls', 'system.low': -1, 'method.grows': false, 'method.step': 0.02, 'method.speed': 1, 'method.between': false, 'view.graph': 'waiting' } },
          { label: 'Look between steps', set: { 'system.ends': 'walls', 'system.low': -1, 'method.grows': false, 'method.step': 0.02, 'method.speed': 1, 'method.between': true, 'view.graph': 'waiting' } },
        ],
      },
    ],
    references: ['redner2001', 'gobet2000'],
  },
};
