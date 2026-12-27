export default {
  id: 'drag',
  label: 'Drag the trap',
  scene: {
    system: { beads: 10000, low: -4, high: 7, start: 'equilibrium' },
    landscape: { shape: 'flat' },
    drive: { kind: 'trap', from: 0, to: 3, duration: 2, rest: 2 },
    method: { step: 0.004, speed: 2 },
    view: { graph: 'work' },
  },
  guide: {
    intro: 'Laser tweezers hold a bead in water, and you move them. How much work does that take? For one small bead, the answer is different each time.',
    sections: [
      {
        title: 'Work for each bead',
        body: ['The trap moves from 0 to 3. The beads lag behind the dashed line, where they would be if you had all the time in the world. The graph shows the work done on each of them. For a few it is <b>negative</b>: they were lucky, and the water did the work. The second law holds only on average.'],
        tries: [
          { label: 'Fast', set: { 'drive.kind': 'trap', 'drive.duration': 0.5, 'drive.best': false, 'drive.back': false, 'view.graph': 'work' } },
          { label: 'In a time of 2', set: { 'drive.kind': 'trap', 'drive.duration': 2, 'drive.best': false, 'drive.back': false, 'view.graph': 'work' } },
          { label: 'Slowly', set: { 'drive.kind': 'trap', 'drive.duration': 10, 'drive.best': false, 'drive.back': false, 'view.graph': 'work', 'method.speed': 5 } },
        ],
      },
      {
        title: 'The best way',
        body: ['If you have only a time of 2, how should you move? Not evenly. The best way <b>begins and ends with a jump</b>. Every run leaves a point in this graph, and none can be below the dashed line.'],
        tries: [
          { label: 'Even speed', set: { 'drive.kind': 'trap', 'drive.duration': 2, 'drive.best': false, 'drive.back': false, 'view.graph': 'byTime' } },
          { label: 'With least work', set: { 'drive.kind': 'trap', 'drive.duration': 2, 'drive.best': true, 'drive.back': false, 'view.graph': 'byTime' } },
        ],
      },
      {
        title: 'An equation where others have ≥',
        body: ['The second law says that the mean work is at least the change of the free energy, here 0. In 1997 Jarzynski found that the mean of exp(−<i>W</i>/<i>kT</i>) gives the free energy <b>exactly</b>, however fast you are. You find it on the Drive tab. For fast runs it scatters, because it depends on the few lucky beads.', 'If the trap also goes back, both curves cross at Δ<i>F</i>. Crooks found this. Here the trap also gets stiffer, so that Δ<i>F</i> is not 0 but 0.69 <i>kT</i>.'],
        tries: [{ label: 'There and back, and stiffer', set: { 'drive.kind': 'trap', 'drive.to': 1, 'drive.stiff': 4, 'drive.duration': 0.5, 'drive.rest': 4, 'drive.best': false, 'drive.back': true, 'view.graph': 'work', 'method.speed': 2 } },
          { label: 'As before', set: { 'drive.kind': 'trap', 'drive.to': 3, 'drive.stiff': 1, 'drive.duration': 2, 'drive.rest': 2, 'drive.back': false, 'view.graph': 'work' } }],
      },
      {
        title: 'By hand',
        body: ['Take the trap yourself and drag it to the right (tool H). The status bar shows your work and the heat that goes into the water. Can you do it with less than 1 <i>kT</i>?'],
        tries: [{ label: 'Let me do it', set: { 'drive.kind': 'hand', 'view.graph': 'none', 'method.speed': 2, 'system.start': 'equilibrium' }, run: (app) => app.useTool(app.tools.find((t) => t?.id === 'hold')) }],
      },
    ],
    references: ['jarzynski1997', 'crooks1999', 'schmiedl2007', 'seifert2012'],
  },
};
