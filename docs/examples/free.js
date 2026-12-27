export default {
  id: 'free',
  label: 'Free exploration',
  scene: { system: { place: -1 } },
  guide: {
    intro: 'Everything is open: choose a landscape, a kind of noise, and a question.',
    sections: [
      {
        title: 'Places to start from',
        tries: [
          { label: 'Waves on a slope', set: { 'system.space': 'line', 'landscape.shape': 'waves', 'landscape.height': 4, 'landscape.tilt': 1.5, 'system.low': -2, 'system.high': 10, 'system.ends': 'open', 'system.place': 0, 'view.graph': 'mean', 'method.speed': 10 } },
          { label: 'A formula of your own', set: { 'system.space': 'line', 'landscape.shape': 'formula', 'landscape.formula': 'E*(0.2*x^4 - x^2 + 0.3*cos(6*x))', 'landscape.height': 2, 'landscape.tilt': 0, 'system.low': -2.8, 'system.high': 2.8, 'system.ends': 'walls', 'system.place': 0, 'view.graph': 'none' } },
          { label: 'A ring in the plane', set: { 'system.space': 'plane', 'landscape.shape': 'ring', 'landscape.height': 4, 'system.low': -2, 'system.high': 2, 'system.place': -1 } },
          { label: 'Over a pass to a small target', set: { 'system.space': 'plane', 'landscape.shape': 'double', 'landscape.height': 3, 'landscape.stiffness': 2, 'target.where': 'right', 'target.x': 1, 'target.radius': 0.2, 'system.low': -2, 'system.high': 2, 'system.place': -1, 'view.graph': 'waiting', 'method.speed': 5 } },
        ],
      },
      { title: 'Ideas', list: ['Put a target behind a barrier and give the noise a memory. Does it help to get across?', 'How does the mean time change if the target is twice as far away?', 'Is one high barrier worse than two low ones?'] },
    ],
    references: ['risken1996', 'hanggi1990', 'redner2001'],
  },
};
